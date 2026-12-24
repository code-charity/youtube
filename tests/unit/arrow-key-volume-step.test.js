/**
 * Unit tests for issue #4441:
 * Arrow keys (↑/↓) ignore user-configured shortcuts_volume_step
 *
 * Root cause: YouTube's native player intercepts ArrowUp/ArrowDown and
 * hardcodes a 5% volume step, overriding the value set in ImprovedTube's
 * "Volume Step" slider (shortcuts_volume_step). Custom key bindings (e.g. A/Z)
 * work correctly because ImprovedTube intercepts those; the gap was that
 * unbound bare ArrowUp/ArrowDown were not intercepted at all.
 *
 * Fix: After shortcutsHandler(event) runs (so configured shortcuts keep
 * priority), intercept unhandled bare ArrowUp/ArrowDown only on regular video
 * pages with an active player (leaving Shorts Up/Down navigation intact) and
 * call shortcutIncreaseVolume(), which applies shortcuts_volume_step (clamped
 * to 0-100) and syncs storage.
 */

'use strict';

const vm = require('vm');
const fs = require('fs');
const path = require('path');

const SHORTCUTS_SRC = path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/shortcuts.js');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makePlayer (initialVolume = 50) {
	let vol = initialVolume;
	return {
		getVolume: jest.fn(() => vol),
		setVolume: jest.fn((v) => { vol = v; }),
		isMuted: jest.fn(() => false),
		getPlaybackRate: jest.fn(() => 1),
	};
}

/**
 * Load shortcuts.js into a fresh sandbox using the real shortcutIncreaseVolume
 * implementation from shortcuts.js.
 */
function loadShortcuts ({
	initialVolume = 50,
	volumeStep = 5,
	pageType = 'video',
	attachPlayer = true,
	shortsPlayer = null,
	extraShortcuts = {},
} = {}) {
	const player = makePlayer(initialVolume);

	const video = { paused: true, play: jest.fn(), pause: jest.fn() };

	const improvedTube = {
		user_interacted: false,
		storage: {
			shortcuts_volume_step: volumeStep,
			...extraShortcuts,
		},
		elements: {
			player: attachPlayer ? player : null,
			shorts_player: shortsPlayer,
			video,
		},
		input: {
			pressed: { keys: new Set(), wheel: 0, alt: false, ctrl: false, shift: false },
			listening: {},
			listeners: {},
			cancelled: new Set(),
			ignoreElements: ['INPUT', 'TEXTAREA', 'SELECT'],
			modifierKeys: ['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight',
				'ShiftLeft', 'ShiftRight', 'MetaLeft', 'MetaRight'],
			recoveryListenersBound: false,
		},
		playbackSpeed: function () { return 1; },
		showStatus: jest.fn(),
	};

	const doc = {
		activeElement: null,
		addEventListener: jest.fn(),
		hidden: false,
		documentElement: { dataset: { pageType } },
	};
	const win = new EventTarget();

	const sandbox = {
		ImprovedTube: improvedTube,
		window: win,
		document: doc,
		localStorage: {},
		sessionStorage: {},
		console,
	};

	vm.createContext(sandbox);
	vm.runInContext(fs.readFileSync(SHORTCUTS_SRC, 'utf8'), sandbox);

	jest.spyOn(sandbox.ImprovedTube, 'shortcutIncreaseVolume');
	jest.spyOn(sandbox.ImprovedTube, 'shortcutPlayPause');

	sandbox.ImprovedTube.shortcutsInit();

	const keydown = sandbox.ImprovedTube.shortcutsListeners.keydown;
	const keyup = sandbox.ImprovedTube.shortcutsListeners.keyup;

	return { improvedTube: sandbox.ImprovedTube, player, keydown, keyup };
}

/** Create a minimal synthetic keyboard event. */
function syntheticKeydown ({
	keyCode,
	code = '',
	altKey = false,
	ctrlKey = false,
	shiftKey = false,
	metaKey = false,
	defaultPrevented = false,
} = {}) {
	let _prevented = defaultPrevented;
	return {
		keyCode,
		code,
		altKey,
		ctrlKey,
		shiftKey,
		metaKey,
		target: { isContentEditable: false },
		get defaultPrevented () { return _prevented; },
		preventDefault: jest.fn(function () { _prevented = true; }),
		stopPropagation: jest.fn(),
	};
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Issue #4441 — arrow key volume step override', () => {

	test('ArrowUp increases player volume by default step (5)', () => {
		const { improvedTube, player, keydown } = loadShortcuts({ initialVolume: 50, volumeStep: 5 });
		keydown(syntheticKeydown({ keyCode: 38, code: 'ArrowUp' }));
		expect(improvedTube.shortcutIncreaseVolume).toHaveBeenCalledWith(false);
		expect(player.setVolume).toHaveBeenCalledWith(55);
	});

	test('ArrowDown decreases player volume by default step (5)', () => {
		const { improvedTube, player, keydown } = loadShortcuts({ initialVolume: 50, volumeStep: 5 });
		keydown(syntheticKeydown({ keyCode: 40, code: 'ArrowDown' }));
		expect(improvedTube.shortcutIncreaseVolume).toHaveBeenCalledWith(true);
		expect(player.setVolume).toHaveBeenCalledWith(45);
	});

	test('shortcuts_volume_step of 1 applies step 1 rather than 5', () => {
		const upCase = loadShortcuts({ initialVolume: 50, volumeStep: 1 });
		upCase.keydown(syntheticKeydown({ keyCode: 38, code: 'ArrowUp' }));
		expect(upCase.player.setVolume).toHaveBeenCalledWith(51);

		const downCase = loadShortcuts({ initialVolume: 50, volumeStep: 1 });
		downCase.keydown(syntheticKeydown({ keyCode: 40, code: 'ArrowDown' }));
		expect(downCase.player.setVolume).toHaveBeenCalledWith(49);
	});

	test('clamps volume to [0, 100]', () => {
		const highCase = loadShortcuts({ initialVolume: 98, volumeStep: 5 });
		highCase.keydown(syntheticKeydown({ keyCode: 38, code: 'ArrowUp' }));
		expect(highCase.player.setVolume).toHaveBeenCalledWith(100);

		const lowCase = loadShortcuts({ initialVolume: 2, volumeStep: 5 });
		lowCase.keydown(syntheticKeydown({ keyCode: 40, code: 'ArrowDown' }));
		expect(lowCase.player.setVolume).toHaveBeenCalledWith(0);
	});

	test('ArrowUp event is preventDefault-ed and stopPropagation-ed on video page', () => {
		const { keydown } = loadShortcuts({ volumeStep: 5 });
		const ev = syntheticKeydown({ keyCode: 38, code: 'ArrowUp' });
		keydown(ev);
		expect(ev.preventDefault).toHaveBeenCalled();
		expect(ev.stopPropagation).toHaveBeenCalled();
	});

	test('does NOT intercept ArrowUp/ArrowDown on shorts pages (preserves Shorts video navigation)', () => {
		const shortsPlayer = makePlayer(50);
		const { improvedTube, keydown } = loadShortcuts({
			volumeStep: 1,
			pageType: 'shorts',
			attachPlayer: false,
			shortsPlayer,
		});
		const upEv = syntheticKeydown({ keyCode: 38, code: 'ArrowUp' });
		const downEv = syntheticKeydown({ keyCode: 40, code: 'ArrowDown' });
		keydown(upEv);
		keydown(downEv);
		expect(improvedTube.shortcutIncreaseVolume).not.toHaveBeenCalled();
		expect(shortsPlayer.setVolume).not.toHaveBeenCalled();
		expect(upEv.preventDefault).not.toHaveBeenCalled();
		expect(upEv.stopPropagation).not.toHaveBeenCalled();
		expect(downEv.preventDefault).not.toHaveBeenCalled();
		expect(downEv.stopPropagation).not.toHaveBeenCalled();
	});

	test.each(['home', 'channel', 'playlist', 'search'])('does NOT intercept ArrowUp/ArrowDown on %s page (preserves page scrolling)', (pageType) => {
		const { improvedTube, player, keydown } = loadShortcuts({ volumeStep: 1, pageType });
		const ev = syntheticKeydown({ keyCode: 40, code: 'ArrowDown' });
		keydown(ev);
		expect(improvedTube.shortcutIncreaseVolume).not.toHaveBeenCalled();
		expect(player.setVolume).not.toHaveBeenCalled();
		expect(ev.preventDefault).not.toHaveBeenCalled();
		expect(ev.stopPropagation).not.toHaveBeenCalled();
	});

	test('does NOT intercept when no active player is mounted on video page', () => {
		const { improvedTube, player, keydown } = loadShortcuts({ volumeStep: 1, attachPlayer: false });
		const ev = syntheticKeydown({ keyCode: 38, code: 'ArrowUp' });
		keydown(ev);
		expect(improvedTube.shortcutIncreaseVolume).not.toHaveBeenCalled();
		expect(player.setVolume).not.toHaveBeenCalled();
		expect(ev.preventDefault).not.toHaveBeenCalled();
		expect(ev.stopPropagation).not.toHaveBeenCalled();
	});

	test('Shift+ArrowUp, Ctrl+ArrowUp, and Alt+ArrowDown are NOT intercepted', () => {
		const { improvedTube, player, keydown, keyup } = loadShortcuts({ volumeStep: 5 });

		keydown(syntheticKeydown({ keyCode: 38, code: 'ArrowUp', shiftKey: true }));
		keyup(syntheticKeydown({ keyCode: 38, code: 'ArrowUp' }));
		keydown(syntheticKeydown({ keyCode: 38, code: 'ArrowUp', ctrlKey: true }));
		keyup(syntheticKeydown({ keyCode: 38, code: 'ArrowUp' }));
		keydown(syntheticKeydown({ keyCode: 40, code: 'ArrowDown', altKey: true }));
		keyup(syntheticKeydown({ keyCode: 40, code: 'ArrowDown' }));

		expect(improvedTube.shortcutIncreaseVolume).not.toHaveBeenCalled();
		expect(player.setVolume).not.toHaveBeenCalled();
	});

	test('Non-arrow key (Space = 32) is NOT intercepted', () => {
		const { improvedTube, player, keydown } = loadShortcuts({ volumeStep: 5 });
		keydown(syntheticKeydown({ keyCode: 32, code: 'Space' }));
		expect(improvedTube.shortcutIncreaseVolume).not.toHaveBeenCalled();
		expect(player.setVolume).not.toHaveBeenCalled();
	});

	test('when a configured shortcut is bound to ArrowUp, shortcutsHandler prevents default and skips volume override', () => {
		const { improvedTube, player, keydown } = loadShortcuts({
			volumeStep: 1,
			extraShortcuts: {
				shortcut_play_pause: { keys: { '38': true } },
			},
		});
		const ev = syntheticKeydown({ keyCode: 38, code: 'ArrowUp' });
		keydown(ev);

		expect(improvedTube.shortcutPlayPause).toHaveBeenCalledTimes(1);
		expect(ev.preventDefault).toHaveBeenCalledTimes(1);
		expect(ev.defaultPrevented).toBe(true);
		expect(improvedTube.shortcutIncreaseVolume).not.toHaveBeenCalled();
		expect(player.setVolume).not.toHaveBeenCalled();
	});

	test('multiple ArrowUp keydowns apply the configured step cumulatively', () => {
		const { improvedTube, player, keydown, keyup } = loadShortcuts({ initialVolume: 50, volumeStep: 1 });
		keydown(syntheticKeydown({ keyCode: 38, code: 'ArrowUp' }));
		keyup(syntheticKeydown({ keyCode: 38, code: 'ArrowUp' }));
		keydown(syntheticKeydown({ keyCode: 38, code: 'ArrowUp' }));
		keyup(syntheticKeydown({ keyCode: 38, code: 'ArrowUp' }));

		expect(improvedTube.shortcutIncreaseVolume).toHaveBeenCalledTimes(2);
		expect(player.getVolume()).toBe(52);
	});
});
