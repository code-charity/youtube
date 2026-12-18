const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadSubtitleAndDubbingActions (context) {
	const source = fs.readFileSync(
		path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js'),
		'utf8'
	);
	const start = source.indexOf('ImprovedTube.playerSubtitles = function');
	const end = source.indexOf('ImprovedTube.upNextAutoplay = function', start);
	const dubStart = source.indexOf('ImprovedTube.getAudioTrackInfo = function (track) {');
	const dubEnd = source.indexOf('ImprovedTube.jumpToKeyScene = function () {', dubStart);

	if (start < 0 || end < 0 || dubStart < 0 || dubEnd < 0) {
		throw new Error('Player subtitle/dubbing source was not found');
	}

	vm.createContext(context);
	vm.runInContext(source.slice(start, end), context);
	vm.runInContext(source.slice(dubStart, dubEnd), context);
}

function createContext ({
	subtitlesOn = false,
	tracklist = [],
	ytSettings = null,
	audioTracks = [],
	videoTitle = 'Normal Video'
} = {}) {
	let currentSubtitlesOn = subtitlesOn;
	let currentTracklist = tracklist;
	let currentYtSettings = ytSettings;
	let currentAudioTracks = audioTracks;
	let selectedAudioTrack = audioTracks[0] || null;
	let updatedSettings = null;
	let toggleCalls = 0;
	let toggleOnCalls = 0;
	const pendingRetries = [];

	const player = {
		getOption: (module, option) => (module === 'captions' && option === 'tracklist' ? currentTracklist : undefined),
		isSubtitlesOn: () => currentSubtitlesOn,
		toggleSubtitles: () => {
			toggleCalls++;
			currentSubtitlesOn = !currentSubtitlesOn;
		},
		toggleSubtitlesOn: () => {
			toggleOnCalls++;
			if (currentTracklist.length) {
				currentSubtitlesOn = true;
			}
		},
		getSubtitlesUserSettings: () => currentYtSettings,
		updateSubtitlesUserSettings: settings => {
			updatedSettings = {...settings};
		},
		getAvailableAudioTracks: () => currentAudioTracks,
		getAudioTrack: () => selectedAudioTrack,
		setAudioTrack: track => {
			selectedAudioTrack = track;
		},
		querySelector: () => null
	};

	const context = {
		Array,
		console,
		clearInterval: () => {},
		clearTimeout: () => {},
		document: {querySelector: () => null, querySelectorAll: () => []},
		ImprovedTube: {
			elements: {player},
			storage: {
				player_subtitles: 'disabled',
				subtitles_disable_lyrics: false,
				player_default_dubbed_language: 'disabled'
			},
			videoTitle: () => videoTitle
		},
		location: {href: 'https://www.youtube.com/watch?v=test-video'},
		MutationObserver: class {
			observe () {}
			disconnect () {}
		},
		Set,
		setInterval: () => 1,
		setTimeout: callback => {
			pendingRetries.push(callback);
			return 1;
		}
	};

	loadSubtitleAndDubbingActions(context);

	return {
		context,
		player,
		pendingRetries,
		setSubtitlesOn: value => { currentSubtitlesOn = value; },
		setTracklist: value => { currentTracklist = value; },
		setYtSettings: value => { currentYtSettings = value; },
		setAudioTracks: value => { currentAudioTracks = value; },
		setVideoTitle: value => { videoTitle = value; },
		getSubtitlesOn: () => currentSubtitlesOn,
		getToggleCalls: () => toggleCalls,
		getToggleOnCalls: () => toggleOnCalls,
		getUpdatedSettings: () => updatedSettings,
		getSelectedAudioTrack: () => selectedAudioTrack
	};
}

describe('playerSubtitles SPA navigation handling (#4455)', () => {
	test('disables subtitles when YouTube turns them on after yt-navigate-finish', () => {
		const env = createContext({subtitlesOn: false, tracklist: []});

		env.context.ImprovedTube.playerSubtitles();
		expect(env.getSubtitlesOn()).toBe(false);
		expect(env.getToggleCalls()).toBe(0);
		expect(env.pendingRetries).toHaveLength(1);

		// Simulate YouTube loading captions and activating subtitles asynchronously.
		env.setTracklist([{languageCode: 'en', vss_id: '.en'}]);
		env.setSubtitlesOn(true);
		env.pendingRetries.shift()();

		expect(env.getSubtitlesOn()).toBe(false);
		expect(env.getToggleCalls()).toBe(1);
		expect(env.pendingRetries).toHaveLength(0);
	});

	test('retries enabling subtitles until caption tracklist loads on SPA navigation', () => {
		const env = createContext({subtitlesOn: false, tracklist: []});
		env.context.ImprovedTube.storage.player_subtitles = 'enabled';

		env.context.ImprovedTube.playerSubtitles();
		expect(env.getSubtitlesOn()).toBe(false);
		expect(env.pendingRetries).toHaveLength(1);

		env.setTracklist([{languageCode: 'en', vss_id: '.en'}]);
		env.pendingRetries.shift()();

		expect(env.getSubtitlesOn()).toBe(true);
		expect(env.getToggleOnCalls()).toBe(2);
		expect(env.pendingRetries).toHaveLength(0);
	});

	test('supports boolean true for player_subtitles', () => {
		const env = createContext({
			subtitlesOn: false,
			tracklist: [{languageCode: 'en', vss_id: '.en'}]
		});
		env.context.ImprovedTube.storage.player_subtitles = true;

		env.context.ImprovedTube.playerSubtitles();

		expect(env.getSubtitlesOn()).toBe(true);
		expect(env.pendingRetries).toHaveLength(0);
	});

	test('does nothing and schedules no retries when player_subtitles is auto or unset', () => {
		const env = createContext({subtitlesOn: true});
		env.context.ImprovedTube.storage.player_subtitles = 'auto';

		env.context.ImprovedTube.playerSubtitles();

		expect(env.getSubtitlesOn()).toBe(true);
		expect(env.getToggleCalls()).toBe(0);
		expect(env.pendingRetries).toHaveLength(0);
	});

	test('cancels pending retries when navigating to another video', () => {
		const env = createContext({subtitlesOn: false, tracklist: []});

		env.context.ImprovedTube.playerSubtitles();
		expect(env.pendingRetries).toHaveLength(1);

		env.context.location.href = 'https://www.youtube.com/watch?v=next-video';
		env.setTracklist([{languageCode: 'en', vss_id: '.en'}]);
		env.setSubtitlesOn(true);
		env.pendingRetries.shift()();

		expect(env.getSubtitlesOn()).toBe(true);
		expect(env.getToggleCalls()).toBe(0);
		expect(env.pendingRetries).toHaveLength(0);
	});

	test('stops after bounded retry attempts when captions never activate', () => {
		const env = createContext({subtitlesOn: false, tracklist: []});
		let attempts = 1;

		env.context.ImprovedTube.playerSubtitles();
		while (env.pendingRetries.length) {
			env.pendingRetries.shift()();
			attempts++;
		}

		expect(attempts).toBe(6);
	});
});

describe('sibling SPA player actions', () => {
	test('subtitlesDisableLyrics retries until title and subtitles state settle', () => {
		const env = createContext({subtitlesOn: false, videoTitle: ''});
		env.context.ImprovedTube.storage.subtitles_disable_lyrics = true;

		env.context.ImprovedTube.subtitlesDisableLyrics();
		expect(env.pendingRetries).toHaveLength(1);

		env.setVideoTitle('Track Name (Lyrics)');
		env.setSubtitlesOn(true);
		env.pendingRetries.shift()();

		expect(env.getSubtitlesOn()).toBe(false);
		expect(env.getToggleCalls()).toBe(1);
		expect(env.pendingRetries).toHaveLength(0);
	});

	test('subtitlesUserSettings retries when getSubtitlesUserSettings initially returns null', () => {
		const env = createContext({ytSettings: null});
		env.context.ImprovedTube.storage.subtitles_font_color = '#ff0';

		env.context.ImprovedTube.subtitlesUserSettings();
		expect(env.getUpdatedSettings()).toBeNull();
		expect(env.pendingRetries).toHaveLength(1);

		env.setYtSettings({color: '#fff'});
		env.pendingRetries.shift()();

		expect(env.getUpdatedSettings()).toEqual({color: '#ff0'});
		expect(env.pendingRetries).toHaveLength(0);
	});

	test('selectDubbedLanguage retries until audio tracks load and aborts on navigation', () => {
		const en = {id: 'en', isAutoDubbed: false, getLanguageInfo: () => ({id: 'en', languageCode: 'en', name: 'English', isDefault: true})};
		const es = {id: 'es', isAutoDubbed: false, getLanguageInfo: () => ({id: 'es', languageCode: 'es', name: 'Spanish', isDefault: false})};
		const env = createContext({audioTracks: []});
		env.context.ImprovedTube.storage.player_default_dubbed_language = 'es';

		env.context.ImprovedTube.selectDubbedLanguage();
		expect(env.pendingRetries).toHaveLength(1);

		env.setAudioTracks([en, es]);
		env.pendingRetries.shift()();
		expect(env.getSelectedAudioTrack()).toBe(es);
		expect(env.pendingRetries).toHaveLength(0);

		const envNav = createContext({audioTracks: []});
		envNav.context.ImprovedTube.storage.player_default_dubbed_language = 'es';
		envNav.context.ImprovedTube.selectDubbedLanguage();
		envNav.context.location.href = 'https://www.youtube.com/watch?v=other';
		envNav.setAudioTracks([en, es]);
		envNav.pendingRetries.shift()();
		expect(envNav.getSelectedAudioTrack()).toBeNull();
		expect(envNav.pendingRetries).toHaveLength(0);
	});
});
