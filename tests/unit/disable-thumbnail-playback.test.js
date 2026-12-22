// Test for Issue #3639: Disable video playback on hover not working on sidebar

const fs = require('fs');
const path = require('path');
const vm = require('vm');

describe('Disable Thumbnail Playback (#3639)', () => {
	let generalContent;
	let generalCssContent;

	beforeAll(() => {
		const filePath = path.join(__dirname, '../../js&css/extension/www.youtube.com/general/general.js');
		const cssPath = path.join(__dirname, '../../js&css/extension/www.youtube.com/general/general.css');
		generalContent = fs.readFileSync(filePath, 'utf8');
		generalCssContent = fs.readFileSync(cssPath, 'utf8');
	});

	test('should match home page grid items', () => {
		expect(generalContent).toContain('#content.ytd-rich-item-renderer');
	});

	test('should match search results items', () => {
		expect(generalContent).toContain('#contents.ytd-item-section-renderer');
	});

	test('should match sidebar compact video items', () => {
		expect(generalContent).toContain('#dismissible.ytd-compact-video-renderer');
	});

	test('should use stopImmediatePropagation to block hover playback', () => {
		expect(generalContent).toContain('event.stopImmediatePropagation()');
	});

	test('should match modern YouTube video card and thumbnail selectors', () => {
		expect(generalContent).toContain('yt-lockup-view-model');
		expect(generalContent).toContain('yt-thumbnail-view-model');
		expect(generalContent).toContain('ytd-grid-video-renderer');
		expect(generalContent).toContain('ytd-video-renderer');
		expect(generalContent).toContain('ytd-playlist-video-renderer');
	});

	test('should listen for pointer hover and media playback events', () => {
		expect(generalContent).toContain("'pointerenter'");
		expect(generalContent).toContain("'pointerover'");
		expect(generalContent).toContain("'play'");
		expect(generalContent).toContain("'playing'");
	});

	test('should hide inline preview containers in CSS when enabled', () => {
		expect(generalCssContent).toContain("html[it-disable-thumbnail-playback='true'] ytd-video-preview");
		expect(generalCssContent).toContain("html[it-disable-thumbnail-playback='true'] #inline-preview-player");
		expect(generalCssContent).toContain('pointer-events: none !important;');
	});
});

describe('Disable Thumbnail Playback behavior', () => {
	function createHarness () {
		const storage = {
			disable_thumbnail_playback: false,
			hide_watch_later: false,
			remove_list_param_from_links: false
		};
		const windowListeners = [];
		const documentListeners = [];
		const observers = [];

		class FakeEvent {
			constructor (type, target, pathList) {
				this.type = type;
				this.target = target || null;
				this._path = pathList || [];
				this.stopImmediatePropagation = jest.fn();
			}

			composedPath () {
				return this._path;
			}
		}

		function createListenerApi (store) {
			return {
				addEventListener: jest.fn((type, fn, capture) => {
					store.push({ type, fn, capture });
				}),
				removeEventListener: jest.fn((type, fn, capture) => {
					for (let i = store.length - 1; i >= 0; i--) {
						if (store[i].type === type && store[i].fn === fn && store[i].capture === capture) {
							store.splice(i, 1);
						}
					}
				})
			};
		}

		const windowApi = createListenerApi(windowListeners);
		const documentApi = createListenerApi(documentListeners);
		const previewVideos = [];

		const sandbox = {
			Event: FakeEvent,
			extension: {
				features: {},
				storage: {
					get: jest.fn((key) => storage[key])
				}
			},
			window: windowApi,
			document: {
				documentElement: {},
				addEventListener: documentApi.addEventListener,
				removeEventListener: documentApi.removeEventListener,
				querySelectorAll: jest.fn((selector) => (selector === 'video' ? previewVideos : []))
			},
			MutationObserver: jest.fn().mockImplementation((callback) => {
				const instance = {
					callback,
					observe: jest.fn(),
					disconnect: jest.fn()
				};
				observers.push(instance);
				return instance;
			}),
			setTimeout,
			clearTimeout,
			console
		};

		const filePath = path.join(__dirname, '../../js&css/extension/www.youtube.com/general/general.js');
		const code = fs.readFileSync(filePath, 'utf8');
		vm.runInNewContext(code, sandbox, { filename: filePath });

		return {
			storage,
			FakeEvent,
			windowApi,
			documentApi,
			windowListeners,
			documentListeners,
			observers,
			previewVideos,
			handler: sandbox.extension.features.disableThumbnailPlayback
		};
	}

	function createMockVideo (closestMatches) {
		const matched = new Set(closestMatches);
		return {
			nodeName: 'VIDEO',
			muted: false,
			pause: jest.fn(),
			closest: jest.fn((selector) => {
				const parts = selector.split(',').map((s) => s.trim());
				return parts.some((part) => matched.has(part)) ? {} : null;
			})
		};
	}

	test('registers hover and playback listeners without intercepting mouseover', () => {
		const harness = createHarness();
		harness.storage.disable_thumbnail_playback = true;

		harness.handler();

		expect(harness.windowListeners.map((l) => l.type)).toEqual(['mouseenter', 'pointerenter', 'pointerover']);
		expect(harness.windowListeners.every((l) => l.capture === true)).toBe(true);
		expect(harness.windowListeners.some((l) => l.type === 'mouseover')).toBe(false);
		expect(harness.documentListeners.map((l) => l.type)).toEqual(['play', 'playing']);
		expect(harness.documentListeners.every((l) => l.capture === true)).toBe(true);
		expect(harness.observers).toHaveLength(1);
		expect(harness.observers[0].observe).toHaveBeenCalled();
	});

	test('stops propagation for hover events matching modern and legacy video cards', () => {
		const harness = createHarness();
		const targetSelectors = [
			'yt-lockup-view-model',
			'yt-thumbnail-view-model',
			'#dismissible.ytd-compact-video-renderer'
		];
		const hoverEvents = ['mouseenter', 'pointerenter', 'pointerover'];

		for (const eventType of hoverEvents) {
			for (const matchedSelector of targetSelectors) {
				const elem = {
					matches: jest.fn((selector) => selector.split(',').map((s) => s.trim()).includes(matchedSelector))
				};
				const event = new harness.FakeEvent(eventType, elem, [elem]);

				harness.handler(event);

				expect(event.stopImmediatePropagation).toHaveBeenCalledTimes(1);
			}
		}
	});

	test('does not stop propagation for hover events on unrelated elements', () => {
		const harness = createHarness();
		const unrelated = {
			matches: jest.fn(() => false)
		};
		const event = new harness.FakeEvent('pointerenter', unrelated, [unrelated]);

		harness.handler(event);

		expect(event.stopImmediatePropagation).not.toHaveBeenCalled();
	});

	test('mutes, pauses, and stops propagation for play and playing events in preview containers', () => {
		const harness = createHarness();
		const previewContainers = ['ytd-video-preview', '#inline-preview-player'];

		for (const eventType of ['play', 'playing']) {
			for (const container of previewContainers) {
				const video = createMockVideo([container]);
				const event = new harness.FakeEvent(eventType, video, [video]);

				harness.handler(event);

				expect(video.muted).toBe(true);
				expect(video.pause).toHaveBeenCalledTimes(1);
				expect(event.stopImmediatePropagation).toHaveBeenCalledTimes(1);
			}
		}
	});

	test('never mutes, pauses, or stops propagation for main or shorts player videos', () => {
		const harness = createHarness();
		const safeVideos = [
			createMockVideo(['#movie_player']),
			createMockVideo(['#shorts-player']),
			createMockVideo(['ytd-video-preview', '#movie_player']),
			createMockVideo(['#inline-preview-player', '#shorts-player'])
		];

		for (const video of safeVideos) {
			const event = new harness.FakeEvent('play', video, [video]);

			harness.handler(event);

			expect(video.muted).toBe(false);
			expect(video.pause).not.toHaveBeenCalled();
			expect(event.stopImmediatePropagation).not.toHaveBeenCalled();
		}
	});

	test('removes all listeners and disconnects observer when disabled', () => {
		const harness = createHarness();
		harness.storage.disable_thumbnail_playback = true;
		harness.handler();

		const observer = harness.observers[0];
		harness.storage.disable_thumbnail_playback = false;
		harness.handler();

		expect(harness.windowListeners).toHaveLength(0);
		expect(harness.documentListeners).toHaveLength(0);
		expect(observer.disconnect).toHaveBeenCalledTimes(1);
		expect(harness.handler.observer).toBeNull();
	});
});
