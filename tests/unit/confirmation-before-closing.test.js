const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(
	path.join(__dirname, '../../js&css/extension/www.youtube.com/general/general.js'),
	'utf8'
);

describe('Confirmation before closing', () => {
	function setup (enabled = true) {
		const extension = {
			features: {},
			storage: {get: key => key === 'confirmation_before_closing' && enabled}
		};
		const window = {};
		const document = {querySelector: jest.fn()};
		vm.runInNewContext(source, {extension, window, document});
		extension.features.confirmationBeforeClosing();
		return {close: window.onbeforeunload, query: document.querySelector};
	}

	test('ignores an ended preview when the main video is paused', () => {
		const {close, query} = setup();
		query.mockImplementation(selector => selector === '#movie_player video'
			? {ended: false, paused: true} : {ended: true});
		expect(close()).toEqual(expect.any(String));
	});

	test('skips the prompt at the end and restores it for the next video', () => {
		const {close, query} = setup();
		let main = {ended: true};
		query.mockImplementation(selector => selector === '#movie_player video' ? main : {ended: false});
		expect(close()).toBeUndefined();
		main = {ended: false};
		expect(close()).toEqual(expect.any(String));
	});

	test('keeps the prompt when the player is missing', () => {
		const {close, query} = setup();
		query.mockReturnValue(null);
		expect(close()).toEqual(expect.any(String));
	});

	test('does not look up a video when confirmation is disabled', () => {
		const {close, query} = setup(false);
		expect(close()).toBeUndefined();
		expect(query).not.toHaveBeenCalled();
	});
});
