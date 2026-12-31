// Issue #4601: the "Subscribe" shortcut clicked the wrapper element, which ignores
// clicks, instead of the <button> inside it.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/shortcuts.js'), 'utf8');
const CONTAINER = 'ytd-watch-flexy[role="main"] ytd-watch-metadata #subscribe-button';
const BELL = '[subscribed] #notification-preference-button button';

function pressShortcut(buttons) {
	const container = buttons && { click: jest.fn(), querySelector: selector => buttons[selector] || null };
	const ImprovedTube = {
		elements: {},
		input: {
			listening: { shortcutSubscribe: { keys: new Set([81]), wheel: 0, alt: false, ctrl: false, shift: false } },
			pressed: { keys: new Set([81]), wheel: 0, alt: false, ctrl: false, shift: false },
			cancelled: new Set()
		}
	};
	const document = { querySelector: selector => (selector === CONTAINER && container) || null };
	vm.runInNewContext(source, { ImprovedTube, document, window: {}, console });
	ImprovedTube.shortcutsHandler({ preventDefault() {}, stopPropagation() {} });
	return container;
}

describe('Subscribe shortcut (#4601)', () => {
	test('clicks the inner button, not its wrapper', () => {
		const subscribe = { click: jest.fn() };
		const container = pressShortcut({ button: subscribe });
		expect(subscribe.click).toHaveBeenCalledTimes(1);
		expect(container.click).not.toHaveBeenCalled();
	});

	test('never clicks the invisible unsubscribe button when already subscribed', () => {
		const unsubscribe = { click: jest.fn() };
		const bell = { click: jest.fn() };
		pressShortcut({ button: unsubscribe, [BELL]: bell });
		expect(bell.click).toHaveBeenCalledTimes(1);
		expect(unsubscribe.click).not.toHaveBeenCalled();
	});

	test('does nothing when no video page is shown', () => {
		expect(() => pressShortcut(null)).not.toThrow();
	});
});
