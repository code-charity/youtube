const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const manifest = require('../../manifest.json');

const musicSetting = 'disable_music_close_confirmation';
const youtubeSetting = 'confirmation_before_closing';
const musicOrigin = 'https://music.youtube.com/*';
const scriptFile = 'js&css/extension/music.youtube.com/close-confirmation.js';

function loadScript (file, context) {
	const source = fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
	vm.runInNewContext(source, context);
}

function loadMusicScript (settings) {
	const window = { addEventListener: jest.fn() };
	const local = { get: jest.fn() };
	const onChanged = { addListener: jest.fn() };
	const context = { window, chrome: { storage: { local, onChanged } } };
	loadScript(scriptFile, context);
	const [type, listener, capture] = window.addEventListener.mock.calls[0];
	expect(type).toBe('beforeunload');
	expect(capture).toBe(true);
	expect(local.get.mock.calls[0][0]).toBe(musicSetting);
	const readSettings = local.get.mock.calls[0][1];
	const updateSettings = onChanged.addListener.mock.calls[0][0];
	if (settings) {
		readSettings(settings);
	}

	return {
		readSettings,
		updateSettings,
		blocksPageHandler () {
			const event = { stopImmediatePropagation: jest.fn(), preventDefault: jest.fn() };
			listener(event);
			expect(event.preventDefault).not.toHaveBeenCalled();
			expect(event.returnValue).toBeUndefined();
			return event.stopImmediatePropagation.mock.calls.length > 0;
		}
	};
}

test.each([
	[{}, false],
	[{ [youtubeSetting]: false }, false],
	[{ [youtubeSetting]: true }, false],
	[{ [musicSetting]: false }, false],
	[{ [musicSetting]: true, [youtubeSetting]: false }, true],
	[{ [musicSetting]: true, [youtubeSetting]: true }, true]
])('uses the independent Music setting with stored values %j', (settings, expected) => {
	expect(loadMusicScript(settings).blocksPageHandler()).toBe(expected);
});

test('updates an open Music tab when the local Music setting changes or is removed', () => {
	const tab = loadMusicScript({});
	tab.updateSettings({ [musicSetting]: { newValue: true } }, 'sync');
	expect(tab.blocksPageHandler()).toBe(false);
	tab.updateSettings({ [musicSetting]: { newValue: true } }, 'local');
	expect(tab.blocksPageHandler()).toBe(true);
	tab.updateSettings({ [youtubeSetting]: { newValue: false } }, 'local');
	expect(tab.blocksPageHandler()).toBe(true);
	tab.updateSettings({ [musicSetting]: { newValue: false } }, 'local');
	expect(tab.blocksPageHandler()).toBe(false);
	tab.updateSettings({ [musicSetting]: { newValue: true } }, 'local');
	expect(tab.blocksPageHandler()).toBe(true);
	tab.updateSettings({ [musicSetting]: { oldValue: true } }, 'local');
	expect(tab.blocksPageHandler()).toBe(false);
});

test('does not let a pending storage read overwrite a newer setting', () => {
	const tab = loadMusicScript();
	expect(tab.blocksPageHandler()).toBe(false);
	tab.updateSettings({ [musicSetting]: { oldValue: true } }, 'local');
	tab.readSettings({ [musicSetting]: true });
	expect(tab.blocksPageHandler()).toBe(false);
});

test('declares Music access only as an optional origin', () => {
	expect(manifest.optional_host_permissions).toContain(musicOrigin);
	expect(manifest.permissions).toContain('scripting');
	expect(manifest.host_permissions).toEqual(['https://www.youtube.com/*']);
	expect(manifest.content_scripts.flatMap(script => script.matches)).toEqual(['https://www.youtube.com/*']);
	expect(manifest.web_accessible_resources.flatMap(resource => resource.matches)).not.toContain(musicOrigin);
});

test.each([
	['undefined', true, false, true],
	['false', false, false, undefined],
	['false', false, true, undefined],
	['true', undefined, false, false]
])('handles a click with state %s, permission %s and request error %s', (value, granted, error, expected) => {
	const request = jest.fn((_permissions, respond) => respond(granted));
	const section = {};
	const extension = { skeleton: { main: { layers: { section } } } };
	const runtime = error ? { lastError: { message: 'Permission request failed' } } : {};
	loadScript('menu/skeleton-parts/general.js', { extension, chrome: { permissions: { request }, runtime } });

	const toggle = section.general.on.click.section_4[musicSetting];
	const button = { dataset: { value }, flip: jest.fn() };
	expect(toggle.custom).toBe(true);
	toggle.on.click.call(button);
	if (value === 'true') {
		expect(request).not.toHaveBeenCalled();
	} else {
		expect(request).toHaveBeenCalledWith({ origins: [musicOrigin] }, expect.any(Function));
	}
	if (expected === undefined) {
		expect(button.flip).not.toHaveBeenCalled();
	} else {
		expect(button.flip).toHaveBeenCalledWith(expected);
	}
});

function loadBackground (value, granted, scheme = 'chrome-extension') {
	const event = () => ({ addListener: jest.fn() });
	const chrome = {
		runtime: { getURL: () => `${scheme}://test/`, onInstalled: event(), onStartup: event(), onMessage: event(), setUninstallURL: jest.fn() },
		i18n: { getUILanguage: () => 'en' },
		contextMenus: { onClicked: event() },
		storage: {
			local: {
				get: jest.fn((keys, callback) => {
					if (!callback && typeof keys !== 'function') return Promise.resolve({ [musicSetting]: value });
				}),
				set: jest.fn()
			},
			onChanged: event()
		},
		permissions: { contains: jest.fn().mockResolvedValue(granted), onAdded: event(), onRemoved: event() },
		scripting: {
			getRegisteredContentScripts: jest.fn().mockResolvedValue([]),
			registerContentScripts: jest.fn()
		},
		tabs: { onActivated: event() },
		windows: { onFocusChanged: event() }
	};
	loadScript('background.js', { chrome, fetch: () => new Promise(() => {}), console });
	const emit = (signal, ...args) => Promise.all(signal.addListener.mock.calls.map(([listener]) => listener(...args)));
	return {
		chrome,
		start: () => emit(chrome.runtime.onStartup),
		install: () => emit(chrome.runtime.onInstalled, { reason: 'update' }),
		change: (changes, area) => emit(chrome.storage.onChanged, changes, area),
		grant: origins => emit(chrome.permissions.onAdded, { origins }),
		revoke: origins => emit(chrome.permissions.onRemoved, { origins })
	};
}

test.each([undefined, false])('skips registration at startup and update when the preference is %s', async value => {
	const { chrome, start, install } = loadBackground(value, false);
	await start();
	await install();
	expect(chrome.permissions.contains).not.toHaveBeenCalled();
	expect(chrome.scripting.registerContentScripts).not.toHaveBeenCalled();
});

test('registers one top-frame document-start script across concurrent updates', async () => {
	const { chrome, start, install, change } = loadBackground(true, true);
	chrome.scripting.getRegisteredContentScripts.mockResolvedValueOnce([]).mockResolvedValue([{ id: 'music-close-confirmation' }]);

	await change({ [musicSetting]: { newValue: true } }, 'sync');
	await change({ [youtubeSetting]: { newValue: true } }, 'local');
	expect(chrome.scripting.getRegisteredContentScripts).not.toHaveBeenCalled();

	await Promise.all([change({ [musicSetting]: { newValue: true } }, 'local'), start(), install()]);
	expect(chrome.permissions.contains).toHaveBeenCalledWith({ origins: [musicOrigin] });
	expect(chrome.scripting.getRegisteredContentScripts).toHaveBeenCalledWith({ ids: ['music-close-confirmation'] });
	expect(chrome.scripting.registerContentScripts).toHaveBeenCalledTimes(1);
	expect(chrome.scripting.registerContentScripts).toHaveBeenCalledWith([{
		id: 'music-close-confirmation', matches: [musicOrigin], js: [scriptFile], runAt: 'document_start', allFrames: false
	}]);
});

test.each(['start', 'install'])('registers a stored opt-in with access granted on %s', async event => {
	const background = loadBackground(true, true);
	await background[event]();
	expect(background.chrome.scripting.registerContentScripts).toHaveBeenCalledTimes(1);
});

test('saves a Music grant even when the popup closes before the request callback', async () => {
	const { chrome, grant } = loadBackground(false, true, 'moz-extension');
	await grant(['https://returnyoutubedislikeapi.com/*']);
	expect(chrome.storage.local.set).not.toHaveBeenCalled();

	await grant([musicOrigin]);
	expect(chrome.storage.local.set).toHaveBeenCalledWith({ [musicSetting]: true });
});

test('leaves the Music grant to the popup callback in Chromium', async () => {
	const { chrome, grant } = loadBackground(false, true);
	await grant([musicOrigin]);
	expect(chrome.storage.local.set).not.toHaveBeenCalled();
});

test('turns off the stored preference when Music access is revoked or missing', async () => {
	const { chrome, start, revoke } = loadBackground(true, false);
	await revoke(['https://returnyoutubedislikeapi.com/*']);
	expect(chrome.storage.local.set).not.toHaveBeenCalled();
	await revoke([musicOrigin]);
	await start();
	expect(chrome.storage.local.set).toHaveBeenCalledTimes(2);
	expect(chrome.storage.local.set).toHaveBeenCalledWith({ [musicSetting]: false });
	expect(chrome.scripting.registerContentScripts).not.toHaveBeenCalled();
});
