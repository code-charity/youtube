const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadPlayerSource(context) {
	const source = fs.readFileSync(
		path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js'),
		'utf8'
	);
	const start = source.indexOf('ImprovedTube.getAudioTrackInfo = function (track) {');
	const end = source.indexOf('ImprovedTube.jumpToKeyScene = function () {', start);
	const retryStart = source.indexOf('ImprovedTube.retryPlayerAction = function');
	const retryEnd = source.indexOf('ImprovedTube.subtitlesLanguage = function', retryStart);

	if (start < 0 || end < 0 || retryStart < 0 || retryEnd < 0) {
		throw new Error('Player audio source was not found');
	}

	vm.createContext(context);
	vm.runInContext(source.slice(retryStart, retryEnd), context);
	vm.runInContext(source.slice(start, end), context);
}

function audioTrack({id, languageCode, name, displayName, isAutoDubbed = false, isDefault = false, isOriginal = false, captionTracks = []}) {
	return {
		id,
		isAutoDubbed,
		isDefault,
		isOriginal,
		name,
		displayName,
		captionTracks,
		getLanguageInfo() {
			return {id, languageCode, name, displayName, isDefault, isOriginal, captionTracks};
		}
	};
}

function createPlayerContext(tracks, initialSelectedIndex = 0, storageOverrides = {}) {
	let selectedTrack = tracks[initialSelectedIndex] || null;
	let setAudioTrackCalls = 0;
	const videoListeners = {};
	const video = {
		addEventListener: (type, listener) => {
			videoListeners[type] = listener;
		},
		removeEventListener: (type, listener) => {
			if (videoListeners[type] === listener) delete videoListeners[type];
		}
	};

	const player = {
		getAudioTrack: () => selectedTrack,
		getAvailableAudioTracks: () => tracks,
		querySelector: selector => selector === 'video' ? video : null,
		setAudioTrack: track => {
			setAudioTrackCalls++;
			selectedTrack = track;
		}
	};

	const context = {
		Array,
		Boolean,
		console,
		clearInterval: () => {},
		clearTimeout: () => {},
		setInterval: () => 1,
		setTimeout: fn => {
			fn();
			return 1;
		},
		document: {
			documentElement: {dataset: {pageType: 'video'}},
			querySelector: selector => selector === '#movie_player' ? player : null,
			querySelectorAll: () => [],
			addEventListener: () => {}
		},
		ImprovedTube: {
			elements: {player, video},
			storage: Object.assign({
				keep_original_audio_track: true,
				disable_auto_dubbing: false,
				player_default_dubbed_language: 'disabled',
				preferred_dubbing_language: ''
			}, storageOverrides),
			manualAudioTrackOverride: false
		},
		location: {href: 'https://www.youtube.com/watch?v=test-video-123'}
	};

	loadPlayerSource(context);

	return {
		context,
		player,
		video,
		videoListeners,
		selectedTrack: () => selectedTrack,
		setAudioTrackCalls: () => setAudioTrackCalls
	};
}

describe('Keep Original Audio Track', () => {
	test('auto-selects the original audio track when multiple tracks exist and keep_original_audio_track is enabled', () => {
		const original = audioTrack({id: 'en.orig', languageCode: 'en', name: 'English (original)', isDefault: true});
		const dubbedGerman = audioTrack({id: 'de.dub', languageCode: 'de', name: 'German'});
		const dubbedSpanish = audioTrack({id: 'es.dub', languageCode: 'es', name: 'Spanish'});

		// YouTube initially selected German dub
		const {context, selectedTrack, setAudioTrackCalls} = createPlayerContext([dubbedGerman, original, dubbedSpanish], 0);

		context.ImprovedTube.keepOriginalAudioTrack();

		expect(selectedTrack()).toBe(original);
		expect(setAudioTrackCalls()).toBe(1);
	});

	test('identifies original audio track by isOriginal flag', () => {
		const track1 = audioTrack({id: 'es', languageCode: 'es', name: 'Spanish'});
		const track2 = audioTrack({id: 'ja', languageCode: 'ja', name: 'Japanese', isOriginal: true});
		const track3 = audioTrack({id: 'fr', languageCode: 'fr', name: 'French'});

		const {context, selectedTrack} = createPlayerContext([track1, track2, track3], 0);

		context.ImprovedTube.keepOriginalAudioTrack();

		expect(selectedTrack()).toBe(track2);
	});

	test('identifies original audio track by localized original name in different languages', () => {
		const englishOriginal = audioTrack({id: 'en', languageCode: 'en', name: 'English - Original'});
		const spanishDub = audioTrack({id: 'es', languageCode: 'es', name: 'Español'});
		const {context: ctxEn, selectedTrack: selEn} = createPlayerContext([spanishDub, englishOriginal], 0);
		ctxEn.ImprovedTube.keepOriginalAudioTrack();
		expect(selEn()).toBe(englishOriginal);

		const russianOriginal = audioTrack({id: 'ru', languageCode: 'ru', name: 'Русский (оригинал)'});
		const englishDub = audioTrack({id: 'en', languageCode: 'en', name: 'English'});
		const {context: ctxRu, selectedTrack: selRu} = createPlayerContext([englishDub, russianOriginal], 0);
		ctxRu.ImprovedTube.keepOriginalAudioTrack();
		expect(selRu()).toBe(russianOriginal);
	});

	test('identifies original audio track by ASR caption tracks', () => {
		const originalWithAsr = audioTrack({
			id: 'en',
			languageCode: 'en',
			name: 'English',
			captionTracks: [{kind: 'asr', languageCode: 'en'}]
		});
		const dubbedFrench = audioTrack({id: 'fr', languageCode: 'fr', name: 'French'});

		const {context, selectedTrack} = createPlayerContext([dubbedFrench, originalWithAsr], 0);

		context.ImprovedTube.keepOriginalAudioTrack();

		expect(selectedTrack()).toBe(originalWithAsr);
	});

	test('identifies original audio track by isDefault metadata', () => {
		const originalDefault = audioTrack({id: 'ko', languageCode: 'ko', name: 'Korean', isDefault: true});
		const dubbedEnglish = audioTrack({id: 'en', languageCode: 'en', name: 'English'});

		const {context, selectedTrack} = createPlayerContext([dubbedEnglish, originalDefault], 0);

		context.ImprovedTube.keepOriginalAudioTrack();

		expect(selectedTrack()).toBe(originalDefault);
	});

	test('never selects an auto-dubbed track as original if non-auto tracks exist', () => {
		const autoDubbed = audioTrack({id: 'es.auto', languageCode: 'es', name: 'Spanish', isAutoDubbed: true, isDefault: true});
		const humanOriginal = audioTrack({id: 'en', languageCode: 'en', name: 'English'});

		const {context, selectedTrack} = createPlayerContext([autoDubbed, humanOriginal], 0);

		context.ImprovedTube.keepOriginalAudioTrack();

		expect(selectedTrack()).toBe(humanOriginal);
	});

	test('does not re-select audio track if already on original track', () => {
		const original = audioTrack({id: 'en', languageCode: 'en', name: 'English', isDefault: true});
		const dubbed = audioTrack({id: 'de', languageCode: 'de', name: 'German'});

		const {context, setAudioTrackCalls} = createPlayerContext([original, dubbed], 0);

		context.ImprovedTube.keepOriginalAudioTrack();

		expect(setAudioTrackCalls()).toBe(0);
	});

	test('does not switch audio track when keep_original_audio_track is false', () => {
		const original = audioTrack({id: 'en', languageCode: 'en', name: 'English (original)', isDefault: true});
		const dubbedGerman = audioTrack({id: 'de', languageCode: 'de', name: 'German'});

		const {context, selectedTrack, setAudioTrackCalls} = createPlayerContext(
			[dubbedGerman, original],
			0,
			{keep_original_audio_track: false}
		);

		context.ImprovedTube.keepOriginalAudioTrack();

		expect(selectedTrack()).toBe(dubbedGerman);
		expect(setAudioTrackCalls()).toBe(0);
	});

	test('respects manualAudioTrackOverride and does not overwrite user choice', () => {
		const original = audioTrack({id: 'en', languageCode: 'en', name: 'English (original)', isDefault: true});
		const dubbedSpanish = audioTrack({id: 'es', languageCode: 'es', name: 'Spanish'});

		const {context, selectedTrack, setAudioTrackCalls} = createPlayerContext([dubbedSpanish, original], 0);

		// User manually picked Spanish dub during this video
		context.ImprovedTube.manualAudioTrackOverride = true;

		context.ImprovedTube.keepOriginalAudioTrack();

		// Should remain on the user's manual choice
		expect(selectedTrack()).toBe(dubbedSpanish);
		expect(setAudioTrackCalls()).toBe(0);
	});

	test('re-applies original track on new video after manual override is reset', () => {
		const original1 = audioTrack({id: 'en.1', languageCode: 'en', name: 'English (original)', isDefault: true});
		const dubbed1 = audioTrack({id: 'es.1', languageCode: 'es', name: 'Spanish'});

		const {context, selectedTrack} = createPlayerContext([dubbed1, original1], 0);

		// Manual override active on first video
		context.ImprovedTube.manualAudioTrackOverride = true;
		context.ImprovedTube.keepOriginalAudioTrack();
		expect(selectedTrack()).toBe(dubbed1);

		// New video loaded (SPA navigation or playlist advance)
		context.ImprovedTube.manualAudioTrackOverride = false;
		context.ImprovedTube.keepOriginalAudioTrack();
		expect(selectedTrack()).toBe(original1);
	});

	test('handles Shorts player correctly', () => {
		const original = audioTrack({id: 'en', languageCode: 'en', name: 'English (original)', isDefault: true});
		const dubbed = audioTrack({id: 'fr', languageCode: 'fr', name: 'French'});

		let selectedTrack = dubbed;
		let setCalls = 0;
		const shortsPlayer = {
			getAudioTrack: () => selectedTrack,
			getAvailableAudioTracks: () => [dubbed, original],
			querySelector: () => null,
			setAudioTrack: track => {
				setCalls++;
				selectedTrack = track;
			}
		};

		const context = {
			Array,
			Boolean,
			console,
			clearInterval: () => {},
			clearTimeout: () => {},
			setInterval: () => 1,
			setTimeout: fn => {
				fn();
				return 1;
			},
			document: {
				documentElement: {dataset: {pageType: 'shorts'}},
				querySelector: selector => selector === '#shorts-player' ? shortsPlayer : null,
				querySelectorAll: () => [],
				addEventListener: () => {}
			},
			ImprovedTube: {
				elements: {shorts_player: shortsPlayer},
				storage: {keep_original_audio_track: true},
				manualAudioTrackOverride: false
			},
			location: {href: 'https://www.youtube.com/shorts/test-short'}
		};

		loadPlayerSource(context);
		context.ImprovedTube.keepOriginalAudioTrack();

		expect(selectedTrack).toBe(original);
		expect(setCalls).toBe(1);
	});

	test('handles retryPlayerAction when tracks are not ready immediately', () => {
		const original = audioTrack({id: 'en', languageCode: 'en', name: 'English (original)', isDefault: true});
		const dubbed = audioTrack({id: 'de', languageCode: 'de', name: 'German'});

		let currentTracks = [];
		let selectedTrack = null;
		let setCalls = 0;

		const player = {
			getAudioTrack: () => selectedTrack,
			getAvailableAudioTracks: () => currentTracks,
			querySelector: () => null,
			setAudioTrack: track => {
				setCalls++;
				selectedTrack = track;
			}
		};

		const context = {
			Array,
			Boolean,
			console,
			clearInterval: () => {},
			clearTimeout: () => {},
			setInterval: () => 1,
			setTimeout: fn => {
				fn();
				return 1;
			},
			document: {
				documentElement: {dataset: {pageType: 'video'}},
				querySelector: () => player,
				querySelectorAll: () => [],
				addEventListener: () => {}
			},
			ImprovedTube: {
				elements: {player},
				storage: {keep_original_audio_track: true},
				manualAudioTrackOverride: false
			},
			location: {href: 'https://www.youtube.com/watch?v=delay-test'}
		};

		loadPlayerSource(context);

		context.ImprovedTube.retryPlayerAction = action => {
			// Initially fails because tracks are not ready
			const firstResult = action();
			expect(firstResult).toBe(false);

			// Tracks become available later
			currentTracks = [dubbed, original];
			selectedTrack = dubbed;
			const secondResult = action();
			expect(secondResult).toBe(true);
		};

		context.ImprovedTube.keepOriginalAudioTrack();

		expect(selectedTrack).toBe(original);
		expect(setCalls).toBe(1);
	});
});
