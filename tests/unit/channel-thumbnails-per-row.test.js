// Test for Issue #4610: a separate "Thumbnails per Row" for channel pages

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '../..');
const PER_ROW = '--ytd-rich-grid-items-per-row';

function extractFeature () {
	const source = fs.readFileSync(path.join(ROOT, 'js&css/extension/www.youtube.com/general/general.js'), 'utf8');
	const start = source.indexOf('extension.features.changeThumbnailsPerRow = function');
	const end = source.indexOf('/*---', start);

	if (start < 0 || end < 0) {
		throw new Error('Could not extract changeThumbnailsPerRow');
	}

	return source.slice(start, end);
}

function fakeGrid (subtype, youtubeValue) {
	const style = { [PER_ROW]: youtubeValue };
	const attributes = new Set();

	return {
		attributes,
		perRow: () => style[PER_ROW],
		style: {
			setProperty: (name, value) => { style[name] = value; },
			getPropertyValue: (name) => style[name] || ''
		},
		toggleAttribute: (name, force) => force ? attributes.add(name) : attributes.delete(name),
		closest: (selector) => selector === `ytd-browse[page-subtype="${subtype}"]` ? {} : null,
		querySelector: () => null
	};
}

function setup (settings, href = 'https://www.youtube.com/') {
	// both pages stay in the DOM while navigating
	const home = fakeGrid('home', '3');
	const channel = fakeGrid('channels', '4');
	const observers = [];
	const sandbox = {
		location: { href },
		document: { body: {}, querySelectorAll: () => [channel, home] },
		MutationObserver: class {
			constructor (callback) { this.callback = callback; this.targets = new Set(); observers.push(this); }
			observe (target) { this.targets.add(target); }
		},
		extension: { features: {}, storage: { get: (key) => settings[key] } }
	};

	vm.createContext(sandbox);
	vm.runInContext(extractFeature(), sandbox);
	sandbox.extension.features.changeThumbnailsPerRow();

	return { home, channel, observers, features: sandbox.extension.features, settings };
}

describe('Thumbnails per row on channels (#4610)', () => {
	test.each([
		// general, channel setting, expected home, expected channel
		['6', '5', '6', '5'],
		['6', undefined, '6', '6'],
		['6', 'general', '6', '6'],
		['6', 'default', '6', '4'],
		['default', '5', '3', '5'],
		[undefined, '5', '3', '5'],
		[undefined, undefined, '3', '4']
	])('general %s + channel %s => home %s, channel %s', (general, channelSetting, expectedHome, expectedChannel) => {
		const { home, channel } = setup({
			change_thumbnails_per_row: general,
			channel_thumbnails_per_row: channelSetting
		});

		expect(home.perRow()).toBe(expectedHome);
		expect(channel.perRow()).toBe(expectedChannel);
		expect(home.attributes.has('it-thumbnails-per-row')).toBe(expectedHome !== '3');
		expect(channel.attributes.has('it-thumbnails-per-row')).toBe(expectedChannel !== '4');
	});

	test('a channel grid kept in the DOM keeps its own value on the subscriptions page', () => {
		const { home, channel } = setup({
			change_thumbnails_per_row: '6',
			channel_thumbnails_per_row: '5'
		}, 'https://www.youtube.com/feed/subscriptions');

		expect(home.perRow()).toBe('6');
		expect(channel.perRow()).toBe('5');
	});

	test('changing the setting applies live and reuses one observer', () => {
		const { home, channel, observers, features, settings } = setup({
			change_thumbnails_per_row: '6',
			channel_thumbnails_per_row: '5'
		});

		settings.channel_thumbnails_per_row = '2';
		features.channelThumbnailsPerRow('2');
		expect(channel.perRow()).toBe('2');

		observers.forEach((observer) => observer.callback());
		expect(observers).toHaveLength(1);
		expect(home.perRow()).toBe('6');
		expect(channel.perRow()).toBe('2');
	});

	test('restores the columns when YouTube resets the style of a grid', () => {
		const { channel, observers } = setup({ channel_thumbnails_per_row: '5' });

		expect(observers[0].targets.has(channel)).toBe(true);

		channel.style.setProperty(PER_ROW, '2');
		observers[0].callback();
		expect(channel.perRow()).toBe('5');
	});

	test('the channel menu offers the setting and follows General unless changed', () => {
		const sandbox = { extension: { skeleton: { main: { layers: { section: {} } } } } };

		vm.createContext(sandbox);
		vm.runInContext(fs.readFileSync(path.join(ROOT, 'menu/skeleton-parts/channel.js'), 'utf8'), sandbox);

		const setting = sandbox.extension.skeleton.main.layers.section.channel.on.click.channel_thumbnails_per_row;
		const messages = JSON.parse(fs.readFileSync(path.join(ROOT, '_locales/en/messages.json'), 'utf8'));

		expect(setting.options[0].value).toBe('general');
		expect(setting.options.map((option) => option.value)).toEqual(expect.arrayContaining(['default', '1', '5', '6', '12']));
		expect(messages[setting.text]).toBeDefined();
		expect(messages[setting.options[0].text]).toBeDefined();
	});
});
