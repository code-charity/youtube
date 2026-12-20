// Tests for Disable Thumbnail Playback (#3639 sidebar, #4573 new home grid markup)

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const GENERAL_SRC = path.join(__dirname, '../../js&css/extension/www.youtube.com/general/general.js');

function extractFeature () {
	const source = fs.readFileSync(GENERAL_SRC, 'utf8');
	const start = source.indexOf('extension.features.disableThumbnailPlayback = function');
	const end = source.indexOf('/*---', start);

	if (start < 0 || end < 0) {
		throw new Error('Could not extract disableThumbnailPlayback');
	}

	return source.slice(start, end);
}

// Tiny matcher for the compound selectors used by the feature: tag, #id and .class in any combination.
function matchesCompound (desc, compound) {
	var parts = compound.trim().match(/^([a-z][a-z0-9-]*)?((?:[#.][\w-]+)*)$/i);

	if (!parts) {
		throw new Error('Unsupported selector: ' + compound);
	}

	if (parts[1] && parts[1].toLowerCase() !== desc.tag) {
		return false;
	}

	return (parts[2].match(/[#.][\w-]+/g) || []).every(function (token) {
		return token[0] === '#' ? desc.id === token.slice(1) : (desc.classes || []).indexOf(token.slice(1)) !== -1;
	});
}

function fakeElement (desc) {
	return {
		matches: function (selectorList) {
			return selectorList.split(',').some(function (compound) {
				return matchesCompound(desc, compound);
			});
		}
	};
}

function createSandbox (storageValue) {
	class FakeEvent {
		constructor (descs) {
			// window has no matches() at the end of a real composedPath
			this.path = descs.map(fakeElement).concat([{}]);
			this.stopImmediatePropagation = jest.fn();
		}

		composedPath () {
			return this.path;
		}
	}

	const sandbox = {
		Event: FakeEvent,
		window: { addEventListener: jest.fn(), removeEventListener: jest.fn() },
		extension: {
			features: {},
			storage: { get: jest.fn(() => storageValue) }
		}
	};

	vm.createContext(sandbox);
	vm.runInContext(extractFeature(), sandbox);

	return sandbox;
}

function dispatch (sandbox, descs) {
	const event = new sandbox.Event(descs);

	sandbox.extension.features.disableThumbnailPlayback(event);

	return event;
}

describe('Disable Thumbnail Playback', () => {
	test('stops hover on a home grid item, variant A (#content inside ytd-rich-item-renderer)', () => {
		const sandbox = createSandbox(true);
		const event = dispatch(sandbox, [
			{ tag: 'a', id: 'thumbnail', classes: [] },
			{ tag: 'yt-lockup-view-model', classes: [] },
			{ tag: 'div', id: 'content', classes: ['ytd-rich-item-renderer'] },
			{ tag: 'ytd-rich-item-renderer', classes: [] },
			{ tag: 'div', id: 'contents', classes: ['ytd-rich-grid-renderer'] }
		]);

		expect(event.stopImmediatePropagation).toHaveBeenCalledTimes(1);
	});

	test('stops hover on a home grid item, variant B (no #content, #4573)', () => {
		const sandbox = createSandbox(true);
		const event = dispatch(sandbox, [
			{ tag: 'a', classes: ['ytLockupViewModelContentImage'] },
			{ tag: 'yt-lockup-view-model', classes: ['ytdRichItemRendererLockup'] },
			{ tag: 'ytd-rich-item-renderer', classes: ['ytdRichItemRendererHost'] },
			{ tag: 'div', id: 'contents', classes: ['ytd-rich-grid-renderer'] }
		]);

		expect(event.stopImmediatePropagation).toHaveBeenCalledTimes(1);
	});

	test('stops hover on a search result item (#contents in ytd-item-section-renderer)', () => {
		const sandbox = createSandbox(true);
		const event = dispatch(sandbox, [
			{ tag: 'a', id: 'thumbnail', classes: [] },
			{ tag: 'ytd-video-renderer', classes: [] },
			{ tag: 'div', id: 'contents', classes: ['ytd-item-section-renderer'] }
		]);

		expect(event.stopImmediatePropagation).toHaveBeenCalledTimes(1);
	});

	test('stops hover on a sidebar compact video (#3639)', () => {
		const sandbox = createSandbox(true);
		const event = dispatch(sandbox, [
			{ tag: 'a', id: 'thumbnail', classes: [] },
			{ tag: 'div', id: 'dismissible', classes: ['ytd-compact-video-renderer'] },
			{ tag: 'ytd-compact-video-renderer', classes: [] }
		]);

		expect(event.stopImmediatePropagation).toHaveBeenCalledTimes(1);
	});

	test('does not stop hover on unrelated elements', () => {
		const sandbox = createSandbox(true);
		const event = dispatch(sandbox, [
			{ tag: 'button', id: 'guide-button', classes: [] },
			{ tag: 'div', id: 'container', classes: ['ytd-masthead'] },
			{ tag: 'ytd-masthead', id: 'masthead', classes: [] }
		]);

		expect(event.stopImmediatePropagation).not.toHaveBeenCalled();
	});

	test('adds the mouseenter listener when the setting is true', () => {
		const sandbox = createSandbox(true);

		sandbox.extension.features.disableThumbnailPlayback();

		expect(sandbox.extension.storage.get).toHaveBeenCalledWith('disable_thumbnail_playback');
		expect(sandbox.window.addEventListener).toHaveBeenCalledWith('mouseenter', sandbox.extension.features.disableThumbnailPlayback, true);
		expect(sandbox.window.removeEventListener).not.toHaveBeenCalled();
	});

	test.each([false, undefined])('removes the mouseenter listener when the setting is %s', (value) => {
		const sandbox = createSandbox(value);

		sandbox.extension.features.disableThumbnailPlayback();

		expect(sandbox.window.removeEventListener).toHaveBeenCalledWith('mouseenter', sandbox.extension.features.disableThumbnailPlayback, true);
		expect(sandbox.window.addEventListener).not.toHaveBeenCalled();
	});
});
