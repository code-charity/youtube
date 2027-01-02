// Test for Issue #4322: autoplay disable fails after user interaction in incognito
// In incognito, YouTube starts with autoplay enabled. Once the user clicks the
// page (for example, to press play on the first video), `user_interacted` stays
// true. When the video ends, YouTube may start the next video without an SPA
// navigation resetting `user_interacted`, so the autoplay-disable hook lets it
// play. Ending a video must reset `user_interacted` so the next automatic play
// is paused, while an explicit user action can still start playback.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FUNCTIONS_SRC = path.join(__dirname, '../../js&css/web-accessible/functions.js');

function loadPlayer (options = {}) {
	const {
		storage = {},
		href = 'https://www.youtube.com/watch?v=first',
		videoUrl = href,
		userInteracted = true,
	} = options;

	const windowListeners = {};
	const window = {
		addEventListener: jest.fn((type, listener) => {
			(windowListeners[type] ||= []).push(listener);
		}),
	};
	const location = { href };

	const improvedTube = {
		storage: {
			player_autoplay_disable: true,
			playlist_autoplay: false,
			channel_trailer_autoplay: false,
			...storage,
		},
		elements: {},
		regex: { channel: /\/@/ },
		user_interacted: userInteracted,
		video_url: videoUrl,
		messages: { send: jest.fn() },
		playlistUpNextAutoplay: jest.fn(),
		playerLoudnessNormalization: jest.fn(),
		playerCinemaModeEnable: jest.fn(),
		playerAutofullscreen: jest.fn(),
	};

	class FakeMediaElement {
		constructor () {
			this.listeners = {};
			this.paused = true;
			this.originalPlayCalls = 0;
			this.player = {
				pauseVideo: jest.fn(() => {
					this.paused = true;
				}),
				classList: { contains: () => false },
			};
		}

		addEventListener (type, listener) {
			(this.listeners[type] ||= []).push(listener);
		}

		removeEventListener (type, listener) {
			this.listeners[type] = (this.listeners[type] || []).filter((item) => item !== listener);
		}

		play () {
			this.originalPlayCalls++;
			this.paused = false;
			return Promise.resolve('original-play');
		}

		pause () {
			this.paused = true;
		}

		closest (selector) {
			if (selector.includes('inline-preview')) {
				return null;
			}
			return this.player;
		}
	}

	const document = {
		documentElement: { dataset: {} },
		addEventListener: jest.fn(),
		dispatchEvent: jest.fn(),
	};

	const sandbox = {
		ImprovedTube: improvedTube,
		window,
		location,
		document,
		HTMLMediaElement: FakeMediaElement,
		CustomEvent: class {
			constructor (type) {
				this.type = type;
			}
		},
		console,
		setTimeout,
		clearTimeout,
		Promise,
		Date,
		Math,
		JSON,
	};

	vm.createContext(sandbox);
	vm.runInContext(fs.readFileSync(FUNCTIONS_SRC, 'utf8'), sandbox);

	improvedTube.playerOnPlay();
	improvedTube.onmousedown();

	return {
		improvedTube,
		FakeMediaElement,
		triggerMousedown () {
			for (const listener of windowListeners.mousedown || []) {
				listener();
			}
		},
	};
}

describe('Issue #4322 — autoplay disable after user interaction', () => {
	test('blocks autoplay of the next video after the current video ends', async () => {
		const { improvedTube, FakeMediaElement } = loadPlayer({
			userInteracted: true,
			videoUrl: 'https://www.youtube.com/watch?v=first',
			href: 'https://www.youtube.com/watch?v=first',
		});

		const firstVideo = new FakeMediaElement();
		firstVideo.play();
		expect(firstVideo.originalPlayCalls).toBe(1);
		expect(firstVideo.player.pauseVideo).not.toHaveBeenCalled();

		improvedTube.playerOnEnded();
		expect(improvedTube.user_interacted).toBe(false);

		const nextVideo = new FakeMediaElement();
		const result = await nextVideo.play();
		expect(nextVideo.player.pauseVideo).toHaveBeenCalledTimes(1);
		expect(nextVideo.originalPlayCalls).toBe(0);
		expect(result).toBeUndefined();
	});

	test('still allows manual playback after a video ends', async () => {
		const { improvedTube, FakeMediaElement, triggerMousedown } = loadPlayer({
			userInteracted: true,
		});

		improvedTube.playerOnEnded();
		expect(improvedTube.user_interacted).toBe(false);

		triggerMousedown();
		expect(improvedTube.user_interacted).toBe(true);

		const video = new FakeMediaElement();
		await video.play();
		expect(video.player.pauseVideo).not.toHaveBeenCalled();
		expect(video.originalPlayCalls).toBe(1);
	});

	test('does not block autoplay when the setting is disabled', async () => {
		const { improvedTube, FakeMediaElement } = loadPlayer({
			userInteracted: true,
			storage: { player_autoplay_disable: false, playlist_autoplay: true, channel_trailer_autoplay: true },
		});

		improvedTube.playerOnEnded();

		const video = new FakeMediaElement();
		await video.play();
		expect(video.player.pauseVideo).not.toHaveBeenCalled();
		expect(video.originalPlayCalls).toBe(1);
	});

	test('does not reset user_interacted when an ad ends', () => {
		const { improvedTube, FakeMediaElement } = loadPlayer({
			userInteracted: true,
		});

		const video = new FakeMediaElement();
		video.player.classList.contains = (cls) => cls === 'ad-showing';

		improvedTube.playerOnEnded({ target: video });
		expect(improvedTube.user_interacted).toBe(true);
	});
});
