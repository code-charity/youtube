/**
 * Unit tests for issue #4578: show the time in fullscreen.
 *
 * player_fullscreen_clock adds #it-fullscreen-clock to the player (player.css
 * only shows it while .ytp-fullscreen) and keeps it updated every second.
 * shortcut_toggle_fullscreen_clock hides/shows it without changing the setting.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APPEARANCE_SRC = path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/appearance.js');
const SHORTCUTS_SRC = path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/shortcuts.js');
const FUNCTIONS_SRC = path.join(__dirname, '../../js&css/web-accessible/functions.js');
const PLAYER_CSS = path.join(__dirname, '../../js&css/extension/www.youtube.com/appearance/player/player.css');
const EN_LOCALE = path.join(__dirname, '../../_locales/en/messages.json');

// slice from startMarker up to the comment block that holds endMarker
function extractSlice (source, startMarker, endMarker) {
	const start = source.indexOf(startMarker);
	const end = source.lastIndexOf('/*', source.indexOf(endMarker, start));
	if (start < 0 || end < 0) throw new Error('Could not extract slice from ' + startMarker);
	return source.slice(start, end);
}

function createDom () {
	const byId = {};

	function createNode (tag) {
		const node = {
			tagName: tag.toUpperCase(),
			parent: null,
			textContent: '',
			attributes: {},
			children: [],
			setAttribute (name, value) { this.attributes[name] = value; },
			remove () {
				if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this);
				this.parent = null;
				if (byId[this.id] === this) delete byId[this.id];
			}
		};
		let id = '';
		Object.defineProperty(node, 'id', {
			get: () => id,
			set: (value) => { id = value; }
		});
		return node;
	}

	const player = createNode('div');
	player.id = 'movie_player';
	player.classes = new Set(['html5-video-player']);
	player.classList = { contains: (cls) => player.classes.has(cls) };
	player.appendChild = function (child) {
		child.parent = player;
		player.children.push(child);
		if (child.id) byId[child.id] = child;
		return child;
	};
	player.contains = (node) => player.children.includes(node);

	const document = {
		fullscreenElement: null,
		getElementById: (id) => byId[id] || null,
		createElement: createNode
	};

	return { document, player, byId, createNode };
}

function loadHarness ({ enabled = true } = {}) {
	jest.useFakeTimers();
	jest.setSystemTime(new Date(2026, 11, 20, 14, 5, 30));

	const appearanceSrc = fs.readFileSync(APPEARANCE_SRC, 'utf8');
	const shortcutsSrc = fs.readFileSync(SHORTCUTS_SRC, 'utf8');
	const dom = createDom();

	const ImprovedTube = {
		storage: { player_fullscreen_clock: enabled },
		elements: { player: dom.player }
	};

	const context = vm.createContext({
		ImprovedTube,
		document: dom.document,
		Date,
		setInterval,
		clearInterval
	});

	vm.runInContext(extractSlice(appearanceSrc, 'ImprovedTube.fullscreenClockFormat', 'Comments Sidebar Simple'), context);
	vm.runInContext(extractSlice(shortcutsSrc, 'ImprovedTube.shortcutToggleFullscreenClock', 'REFRESH CATEGORIES'), context);

	// stable output regardless of the machine's locale
	ImprovedTube.fullscreenClockFormat = (date) => String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');

	return { ImprovedTube, ...dom };
}

afterEach(() => {
	jest.useRealTimers();
});

describe('Fullscreen clock (#4578)', () => {
	test('adds a single clock to the player with the current time', () => {
		const { ImprovedTube, player, document } = loadHarness();

		ImprovedTube.playerFullscreenClock();
		ImprovedTube.playerFullscreenClock();

		const clocks = player.children.filter(c => c.id === 'it-fullscreen-clock');
		expect(clocks).toHaveLength(1);
		expect(document.getElementById('it-fullscreen-clock').textContent).toBe('14:05');
	});

	test('updates as time passes', () => {
		const { ImprovedTube, document } = loadHarness();

		ImprovedTube.playerFullscreenClock();
		jest.advanceTimersByTime(60 * 1000);

		expect(document.getElementById('it-fullscreen-clock').textContent).toBe('14:06');
	});

	test('does nothing when the setting is off', () => {
		const { ImprovedTube, player } = loadHarness({ enabled: false });

		ImprovedTube.playerFullscreenClock();
		jest.advanceTimersByTime(5000);

		expect(player.children).toHaveLength(0);
		expect(ImprovedTube.fullscreenClockInterval).toBeFalsy();
	});

	test('turning the setting off removes the clock and stops the timer', () => {
		const { ImprovedTube, document } = loadHarness();

		ImprovedTube.playerFullscreenClock();
		ImprovedTube.storage.player_fullscreen_clock = false;
		ImprovedTube.playerFullscreenClock();

		expect(document.getElementById('it-fullscreen-clock')).toBeNull();
		expect(ImprovedTube.fullscreenClockInterval).toBeNull();
	});

	test('re-attaches the clock when YouTube rebuilds the player', () => {
		const { ImprovedTube, player, document } = loadHarness();

		ImprovedTube.playerFullscreenClock();
		const oldClock = document.getElementById('it-fullscreen-clock');
		player.children = [];
		jest.advanceTimersByTime(1000);

		const newClock = document.getElementById('it-fullscreen-clock');
		expect(newClock).not.toBe(oldClock);
		expect(player.contains(newClock)).toBe(true);
	});

	test('shortcut hides and shows the clock without touching the setting', () => {
		const { ImprovedTube, document } = loadHarness();

		ImprovedTube.playerFullscreenClock();
		ImprovedTube.shortcutToggleFullscreenClock();
		expect(document.getElementById('it-fullscreen-clock')).toBeNull();

		ImprovedTube.shortcutToggleFullscreenClock();
		expect(document.getElementById('it-fullscreen-clock').textContent).toBe('14:05');
		expect(ImprovedTube.storage.player_fullscreen_clock).toBe(true);
	});

	test('shortcut can show the clock even with the setting off', () => {
		const { ImprovedTube, document } = loadHarness({ enabled: false });

		ImprovedTube.shortcutToggleFullscreenClock();

		expect(document.getElementById('it-fullscreen-clock').textContent).toBe('14:05');
	});
});

describe('Fullscreen clock wiring (#4578)', () => {
	test('initPlayer starts the clock when the setting is on', () => {
		const functionsSrc = fs.readFileSync(FUNCTIONS_SRC, 'utf8');
		expect(functionsSrc).toContain('if (ImprovedTube.storage.player_fullscreen_clock === true) { ImprovedTube.playerFullscreenClock(); }');
	});

	test('player.css only shows the clock in fullscreen', () => {
		const css = fs.readFileSync(PLAYER_CSS, 'utf8');
		expect(css).toContain('.html5-video-player:not(.ytp-fullscreen) #it-fullscreen-clock');
	});

	test('menu labels exist in the English locale', () => {
		const messages = JSON.parse(fs.readFileSync(EN_LOCALE, 'utf8'));
		expect(messages.fullscreenClock.message).toBeTruthy();
		expect(messages.toggleFullscreenClock.message).toBeTruthy();
	});
});
