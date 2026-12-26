/**
 * Regression tests for issue #1851: "The autoplay feature (not up next) on a
 * new tab isn't working."
 *
 * Root cause: on a fresh load (right click -> "Open link in new tab") the
 * #movie_player element exists before YouTube attaches its player API
 * (setPlaybackRate, playVideo, ...). Both per-video init triggers — init() on
 * storage-loaded and the yt-navigate-finish listener — gated videoPageUpdate()
 * + initPlayer() on `elements.player.setPlaybackRate` already being present, with
 * no retry. In a (background) new tab both triggers fire inside that gap, so the
 * video's setup (Rotate / Fit-to-window buttons, quality, playback state) was
 * skipped until the next SPA navigation (visit the channel and return).
 *
 * Adjacent bugs in the same init path, fixed alongside:
 *  - playerRewindAndForwardButtons / playerIncreaseDecreaseSpeedButtons called
 *    .classList.remove() on createPlayerButton()'s result, which is undefined
 *    while the control bars are not mounted yet -> TypeError aborted the rest of
 *    the player init.
 *  - playerQuality() resolved the target quality against an empty/undefined
 *    getAvailableQualityLevels() list (fresh player), producing undefined or
 *    throwing.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FUNCTIONS_SRC = path.join(__dirname, '../../js&css/web-accessible/functions.js');
const PLAYER_SRC = path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js');
const INIT_SRC = path.join(__dirname, '../../js&css/web-accessible/init.js');

function extractSlice (source, startMarker, endMarker) {
	const start = source.indexOf(startMarker);
	const end = endMarker ? source.indexOf(endMarker, start) : source.length;
	if (start < 0 || end < 0) {
		throw new Error(`Could not extract slice from ${startMarker}`);
	}
	return source.slice(start, end);
}

// Minimal SVG/DOM node good enough for the player-button builders.
function svgNode () {
	return {
		style: {},
		textContent: '',
		setAttribute () {},
		appendChild () {},
		classList: { remove () {} }
	};
}

describe('initPlayerWhenReady (issue #1851 new-tab init race)', () => {
	let functionsSrc;

	beforeAll(() => {
		functionsSrc = fs.readFileSync(FUNCTIONS_SRC, 'utf8');
	});

	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	function loadHarness (player) {
		const sandbox = {
			location: { href: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' },
			setTimeout,
			clearTimeout,
			console,
			ImprovedTube: {
				elements: { player },
				videoPageUpdate: jest.fn(),
				initPlayer: jest.fn()
			}
		};
		vm.createContext(sandbox);
		vm.runInContext(
			extractSlice(functionsSrc, 'ImprovedTube.initPlayerWhenReady = function', '\nvar timeUpdateInterval'),
			sandbox
		);
		return sandbox;
	}

	test('runs videoPageUpdate + initPlayer immediately when the player API is ready', () => {
		const sandbox = loadHarness({ setPlaybackRate () {} });

		sandbox.ImprovedTube.initPlayerWhenReady();

		expect(sandbox.ImprovedTube.videoPageUpdate).toHaveBeenCalledTimes(1);
		expect(sandbox.ImprovedTube.initPlayer).toHaveBeenCalledTimes(1);
		expect(jest.getTimerCount()).toBe(0);
	});

	test('waits for the API to attach to an existing player, then runs once', () => {
		const player = {}; // element present, API not attached yet
		const sandbox = loadHarness(player);

		sandbox.ImprovedTube.initPlayerWhenReady();
		expect(sandbox.ImprovedTube.videoPageUpdate).not.toHaveBeenCalled();

		jest.advanceTimersByTime(250);
		expect(sandbox.ImprovedTube.videoPageUpdate).not.toHaveBeenCalled();

		player.setPlaybackRate = function () {}; // YouTube finishes bootstrapping
		jest.advanceTimersByTime(250);

		expect(sandbox.ImprovedTube.videoPageUpdate).toHaveBeenCalledTimes(1);
		expect(sandbox.ImprovedTube.initPlayer).toHaveBeenCalledTimes(1);
	});

	test('waits for the player element itself to appear, then runs once', () => {
		const sandbox = loadHarness(undefined);

		sandbox.ImprovedTube.initPlayerWhenReady();
		jest.advanceTimersByTime(500);
		expect(sandbox.ImprovedTube.videoPageUpdate).not.toHaveBeenCalled();

		sandbox.ImprovedTube.elements.player = { setPlaybackRate () {} };
		jest.advanceTimersByTime(250);

		expect(sandbox.ImprovedTube.videoPageUpdate).toHaveBeenCalledTimes(1);
		expect(sandbox.ImprovedTube.initPlayer).toHaveBeenCalledTimes(1);
	});

	test('stops retrying after a bounded window when the player never becomes ready', () => {
		const sandbox = loadHarness(undefined);

		sandbox.ImprovedTube.initPlayerWhenReady();
		jest.advanceTimersByTime(250 * 60);

		expect(sandbox.ImprovedTube.videoPageUpdate).not.toHaveBeenCalled();
		expect(jest.getTimerCount()).toBe(0);
	});

	test('a newer navigation cancels the pending wait (no stale init)', () => {
		const sandbox = loadHarness({}); // not ready

		sandbox.ImprovedTube.initPlayerWhenReady();
		sandbox.location.href = 'https://www.youtube.com/watch?v=bbbbbbbbbbb';

		sandbox.ImprovedTube.elements.player.setPlaybackRate = function () {};
		jest.advanceTimersByTime(250 * 10);

		expect(sandbox.ImprovedTube.videoPageUpdate).not.toHaveBeenCalled();
		expect(jest.getTimerCount()).toBe(0);
	});
});

describe('init.js wires the ready-wait into both player init triggers', () => {
	test('both triggers call initPlayerWhenReady instead of the inline setPlaybackRate gate', () => {
		const initSrc = fs.readFileSync(INIT_SRC, 'utf8');
		const functionsSrc = fs.readFileSync(FUNCTIONS_SRC, 'utf8');

		expect(functionsSrc).toContain('ImprovedTube.initPlayerWhenReady = function');

		const calls = initSrc.match(/ImprovedTube\.initPlayerWhenReady\(\)/g) || [];
		expect(calls.length).toBeGreaterThanOrEqual(2);

		// The old inline gate that silently skipped init is gone.
		expect(initSrc).not.toContain('ImprovedTube.elements.player.setPlaybackRate');
	});
});

describe('player button builders tolerate unmounted control bars (adjacent #1851)', () => {
	let playerSrc;

	beforeAll(() => {
		playerSrc = fs.readFileSync(PLAYER_SRC, 'utf8');
	});

	function loadButtonHarness (createPlayerButton) {
		const sandbox = {
			document: { createElementNS: () => svgNode() },
			console,
			ImprovedTube: {
				storage: {},
				elements: { player: {} },
				createPlayerButton
			}
		};
		vm.createContext(sandbox);
		return sandbox;
	}

	test('playerRewindAndForwardButtons does not throw when createPlayerButton returns undefined', () => {
		const sandbox = loadButtonHarness(jest.fn(() => undefined));
		vm.runInContext(
			extractSlice(playerSrc, 'ImprovedTube.playerRewindAndForwardButtons = function', 'ImprovedTube.playerIncreaseDecreaseSpeedButtons = function'),
			sandbox
		);
		sandbox.ImprovedTube.storage.player_rewind_and_forward_buttons = true;

		expect(() => sandbox.ImprovedTube.playerRewindAndForwardButtons()).not.toThrow();
		expect(sandbox.ImprovedTube.createPlayerButton).toHaveBeenCalledTimes(2);
	});

	test('playerIncreaseDecreaseSpeedButtons does not throw when createPlayerButton returns undefined', () => {
		const sandbox = loadButtonHarness(jest.fn(() => undefined));
		vm.runInContext(
			extractSlice(playerSrc, 'ImprovedTube.playerIncreaseDecreaseSpeedButtons = function', 'ImprovedTube.getAudioTrackInfo = function'),
			sandbox
		);
		sandbox.ImprovedTube.storage.player_increase_decrease_speed_buttons = true;

		expect(() => sandbox.ImprovedTube.playerIncreaseDecreaseSpeedButtons()).not.toThrow();
		expect(sandbox.ImprovedTube.createPlayerButton).toHaveBeenCalledTimes(3);
	});

	test('still strips the it-player-button class when the button is created (happy path)', () => {
		const remove = jest.fn();
		const sandbox = loadButtonHarness(jest.fn(() => ({ classList: { remove } })));
		vm.runInContext(
			extractSlice(playerSrc, 'ImprovedTube.playerRewindAndForwardButtons = function', 'ImprovedTube.playerIncreaseDecreaseSpeedButtons = function'),
			sandbox
		);
		sandbox.ImprovedTube.storage.player_rewind_and_forward_buttons = true;

		sandbox.ImprovedTube.playerRewindAndForwardButtons();

		expect(remove).toHaveBeenCalledWith('it-player-button');
		expect(remove).toHaveBeenCalledTimes(2);
	});
});

describe('playerQuality skips a fresh player with no quality levels (adjacent #1851)', () => {
	let playerSrc;

	beforeAll(() => {
		playerSrc = fs.readFileSync(PLAYER_SRC, 'utf8');
	});

	function loadQualityHarness (levels) {
		const player = {
			getAvailableQualityLevels: jest.fn(() => levels),
			setPlaybackQualityRange: jest.fn(),
			setPlaybackQuality: jest.fn(),
			dataset: {}
		};
		const sandbox = {
			location: { href: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', search: '' },
			document: { querySelector: () => null },
			URLSearchParams,
			console,
			ImprovedTube: {
				storage: { player_quality: 'hd1440' },
				elements: { player }
			}
		};
		vm.createContext(sandbox);
		vm.runInContext(
			extractSlice(playerSrc, 'ImprovedTube.playerQuality = function', 'ImprovedTube.playerQualityWithoutFocus = function'),
			sandbox
		);
		return { sandbox, player };
	}

	test('does not apply a quality when the level list is empty', () => {
		const { sandbox, player } = loadQualityHarness([]);

		expect(() => sandbox.ImprovedTube.playerQuality()).not.toThrow();
		expect(player.setPlaybackQualityRange).not.toHaveBeenCalled();
		expect(player.setPlaybackQuality).not.toHaveBeenCalled();
		expect(player.dataset.defaultQuality).toBeUndefined();
	});

	test('does not throw when getAvailableQualityLevels returns undefined', () => {
		const { sandbox, player } = loadQualityHarness(undefined);

		expect(() => sandbox.ImprovedTube.playerQuality()).not.toThrow();
		expect(player.setPlaybackQualityRange).not.toHaveBeenCalled();
	});

	test('still applies the requested quality once levels are available (happy path)', () => {
		const { sandbox, player } = loadQualityHarness(['hd720', 'hd1440', 'hd2160']);

		sandbox.ImprovedTube.playerQuality();

		expect(player.setPlaybackQualityRange).toHaveBeenCalledWith('hd1440');
		expect(player.setPlaybackQuality).toHaveBeenCalledWith('hd1440');
		expect(player.dataset.defaultQuality).toBe('hd1440');
	});
});