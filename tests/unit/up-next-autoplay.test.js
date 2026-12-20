// Up next autoplay must converge: YouTube ignores autonav clicks for a few seconds after load (#4573)

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PLAYER_SRC = path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js');
const FUNCTIONS_SRC = path.join(__dirname, '../../js&css/web-accessible/functions.js');

// 1 initial attempt + 20 retries, 500 ms apart
const MAX_CLICKS = 21;
const RETRY_MS = 500;

function extractBlock (file, startMarker, endMarker) {
	const source = fs.readFileSync(file, 'utf8');
	const start = source.indexOf(startMarker);
	const end = source.indexOf(endMarker, start);

	if (start < 0 || end < 0) {
		throw new Error('Could not extract ' + startMarker);
	}

	return source.slice(start, end);
}

function createToggle (checked, ignoredClicks) {
	const toggle = {
		clicks: 0,
		checked: checked,
		getAttribute: jest.fn((name) => (name === 'aria-checked' ? String(toggle.checked) : null)),
		click: jest.fn(() => {
			toggle.clicks++;

			if (toggle.clicks > ignoredClicks) {
				toggle.checked = !toggle.checked;
			}
		})
	};

	return toggle;
}

function createSandbox (option, toggle) {
	const sandbox = {
		ImprovedTube: { storage: { up_next_autoplay: option } },
		document: {
			querySelector: jest.fn(() => toggle),
			addEventListener: jest.fn((type, listener) => {
				sandbox.clickListener = listener;
			})
		},
		setTimeout: setTimeout,
		clearTimeout: clearTimeout
	};

	vm.createContext(sandbox);
	vm.runInContext(extractBlock(FUNCTIONS_SRC, 'ImprovedTube.isset = ', 'ImprovedTube.showStatus'), sandbox);
	vm.runInContext(extractBlock(PLAYER_SRC, 'ImprovedTube.upNextAutoplay = ', '/*---'), sandbox);

	return sandbox;
}

describe('ImprovedTube.upNextAutoplay', () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	test('does nothing when the state already matches', () => {
		const toggle = createToggle(false, 0);
		const { ImprovedTube } = createSandbox(false, toggle);

		ImprovedTube.upNextAutoplay();

		expect(toggle.click).not.toHaveBeenCalled();
		expect(jest.getTimerCount()).toBe(0);
	});

	test('clicks once and stops when the toggle responds immediately', () => {
		const toggle = createToggle(true, 0);
		const { ImprovedTube } = createSandbox(false, toggle);

		ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(60000);

		expect(toggle.clicks).toBe(1);
		expect(toggle.checked).toBe(false);
		expect(jest.getTimerCount()).toBe(0);
	});

	test('keeps retrying while YouTube ignores clicks, then stops once the state matches', () => {
		const toggle = createToggle(true, 3);
		const { ImprovedTube } = createSandbox(false, toggle);

		ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(60000);

		expect(toggle.clicks).toBe(4);
		expect(toggle.checked).toBe(false);
		expect(jest.getTimerCount()).toBe(0);
	});

	test('does not fight the user who toggles back after convergence', () => {
		const toggle = createToggle(true, 1);
		const { ImprovedTube } = createSandbox(false, toggle);

		ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(5000);
		toggle.checked = true;
		jest.advanceTimersByTime(60000);

		expect(toggle.clicks).toBe(2);
		expect(toggle.checked).toBe(true);
	});

	test('also enables autoplay when the option is true and the toggle is off', () => {
		const toggle = createToggle(false, 1);
		const { ImprovedTube } = createSandbox(true, toggle);

		ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(60000);

		expect(toggle.clicks).toBe(2);
		expect(toggle.checked).toBe(true);
	});

	test('waits for the toggle to appear, then clicks it once', () => {
		const toggle = createToggle(true, 0);
		const { ImprovedTube, document } = createSandbox(false, toggle);

		document.querySelector.mockReturnValue(null);
		ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(RETRY_MS * 3);

		expect(toggle.click).not.toHaveBeenCalled();
		expect(jest.getTimerCount()).toBe(1);

		document.querySelector.mockReturnValue(toggle);
		jest.advanceTimersByTime(60000);

		expect(toggle.clicks).toBe(1);
		expect(toggle.checked).toBe(false);
		expect(jest.getTimerCount()).toBe(0);
	});

	test('re-queries the toggle on every attempt (YouTube may re-render it)', () => {
		const first = createToggle(true, 99);
		const second = createToggle(true, 0);
		const { ImprovedTube, document } = createSandbox(false, first);

		ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(RETRY_MS);
		document.querySelector.mockReturnValue(second);
		jest.advanceTimersByTime(60000);

		expect(first.clicks).toBe(2);
		expect(second.clicks).toBe(1);
		expect(second.checked).toBe(false);
	});

	test('gives up after the attempt limit when clicks never take effect', () => {
		const toggle = createToggle(true, Infinity);
		const { ImprovedTube } = createSandbox(false, toggle);

		ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(60000);

		expect(toggle.clicks).toBe(MAX_CLICKS);
		expect(jest.getTimerCount()).toBe(0);
	});

	test('a new call cancels the pending retry loop, so there is never a double click', () => {
		const toggle = createToggle(true, Infinity);
		const { ImprovedTube } = createSandbox(false, toggle);

		ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(RETRY_MS);
		expect(toggle.clicks).toBe(2);

		ImprovedTube.upNextAutoplay();
		expect(toggle.clicks).toBe(3);
		expect(jest.getTimerCount()).toBe(1);

		jest.advanceTimersByTime(RETRY_MS * 4);
		expect(toggle.clicks).toBe(7);
	});

	test('a new call after the setting is unset cancels the loop and does nothing', () => {
		const toggle = createToggle(true, Infinity);
		const { ImprovedTube } = createSandbox(false, toggle);

		ImprovedTube.upNextAutoplay();
		ImprovedTube.storage.up_next_autoplay = undefined;
		ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(60000);

		expect(toggle.clicks).toBe(1);
		expect(jest.getTimerCount()).toBe(0);
	});

	// a real click inside the switch, as seen by the capture listener before YouTube flips it
	function userClick (sandbox, toggle, isTrusted) {
		sandbox.clickListener({
			isTrusted: isTrusted !== false,
			target: { closest: (selector) => (selector.includes('.ytp-autonav-toggle') ? {} : null) }
		});
		toggle.checked = !toggle.checked;
	}

	test('registers a single click listener however often it runs', () => {
		const toggle = createToggle(true, Infinity);
		const sandbox = createSandbox(false, toggle);

		sandbox.ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(RETRY_MS * 3);
		sandbox.ImprovedTube.upNextAutoplay();

		expect(sandbox.document.addEventListener).toHaveBeenCalledTimes(1);
		expect(sandbox.document.addEventListener).toHaveBeenCalledWith('click', expect.any(Function), true);
	});

	test('a user click right after the switch matched is respected, not flipped back', () => {
		const toggle = createToggle(true, 1);
		const sandbox = createSandbox(false, toggle);

		sandbox.ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(RETRY_MS);
		expect(toggle.checked).toBe(false);
		expect(jest.getTimerCount()).toBe(1);

		userClick(sandbox, toggle);
		jest.advanceTimersByTime(60000);

		expect(toggle.clicks).toBe(2);
		expect(toggle.checked).toBe(true);
	});

	test('a user click toward the setting while it is still wrong keeps the retry going', () => {
		const toggle = createToggle(true, Infinity);
		const sandbox = createSandbox(false, toggle);

		sandbox.ImprovedTube.upNextAutoplay();
		sandbox.clickListener({ isTrusted: true, target: { closest: () => ({}) } });
		jest.advanceTimersByTime(RETRY_MS * 2);

		expect(toggle.clicks).toBe(3);
		expect(jest.getTimerCount()).toBe(1);
	});

	test('ignores untrusted clicks and clicks outside the switch', () => {
		const toggle = createToggle(true, 1);
		const sandbox = createSandbox(false, toggle);

		sandbox.ImprovedTube.upNextAutoplay();
		jest.advanceTimersByTime(RETRY_MS);
		expect(toggle.checked).toBe(false);

		sandbox.clickListener({ isTrusted: true, target: { closest: () => null } });
		userClick(sandbox, toggle, false);
		jest.advanceTimersByTime(60000);

		expect(toggle.checked).toBe(false);
		expect(toggle.clicks).toBe(3);
	});

	test.each([undefined, null, 'null'])('does nothing when the option is %p', (option) => {
		const toggle = createToggle(true, 0);
		const { ImprovedTube } = createSandbox(option, toggle);

		ImprovedTube.upNextAutoplay();

		expect(toggle.click).not.toHaveBeenCalled();
		expect(jest.getTimerCount()).toBe(0);
	});
});
