/**
 * Tests for the color picker in the menu (issue #4556)
 *
 * A single click on the palette, without dragging, must pick the color under
 * the cursor. The gray defaults of the custom theme (saturation 0) only change
 * through the palette, so without this the picker saved the old color again.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadSatus () {
	const sandbox = { window: new EventTarget(), console };

	vm.createContext(sandbox);
	vm.runInContext(fs.readFileSync(path.join(__dirname, '../../menu/satus.js'), 'utf8') + '\nthis.satus = satus;', sandbox);

	return sandbox;
}

function createElement () {
	return { style: {}, children: [] };
}

/** Renders a color picker with the given stored value and opens its modal. */
function openColorPicker (satus, storedValue) {
	const component = {
		storage: { value: storedValue },
		createChildElement: createElement,
		addEventListener: function (type, listener) {
			this.clickListener = listener;
		}
	};
	let modal;

	satus.render = function (skeleton) {
		modal = skeleton;
	};
	satus.components.colorPicker(component, {});
	component.clickListener.call(component);

	modal.parentElement = component;
	modal.rendered = { close: jest.fn() };
	modal.palette.parentSkeleton = modal;
	modal.actions.parentSkeleton = modal;
	modal.actions.ok.parentSkeleton = modal.actions;

	return { component, modal };
}

function createPalette (modal) {
	const swatch = createElement();

	return {
		skeleton: modal.palette,
		children: [createElement()],
		nextSibling: { children: [swatch] },
		getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }),
		swatch
	};
}

function mouseEvent (clientX, clientY) {
	return { button: 0, clientX, clientY, preventDefault: jest.fn() };
}

describe('Color picker palette', () => {
	test('a click without dragging picks the color under the cursor', () => {
		const { satus } = loadSatus();
		const { component, modal } = openColorPicker(satus, [200, 200, 200]);
		const palette = createPalette(modal);

		// Top right corner of the palette: full saturation and value at hue 0
		modal.palette.on.mousedown.call(palette, mouseEvent(200, 0));
		modal.actions.ok.on.click.call({ skeleton: modal.actions.ok });

		expect(component.storage.value).toEqual([255, 0, 0]);
		expect(palette.children[0].style.left).toBe('100%');
		expect(palette.children[0].style.top).toBe('0%');
	});

	test('a right click on the palette does not change the color', () => {
		const { satus } = loadSatus();
		const { component, modal } = openColorPicker(satus, [200, 200, 200]);
		const palette = createPalette(modal);

		modal.palette.on.mousedown.call(palette, { ...mouseEvent(200, 0), button: 2 });
		modal.actions.ok.on.click.call({ skeleton: modal.actions.ok });

		expect(component.storage.value).toEqual([200, 200, 200]);
	});
});
