const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadSubtitlesLanguage(context) {
	const source = fs.readFileSync(
		path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js'),
		'utf8'
	);
	const start = source.indexOf('ImprovedTube.retryPlayerAction = function');
	const end = source.indexOf('ImprovedTube.subtitlesUserSettings = function', start);

	if (start < 0 || end < 0) {
		throw new Error('Subtitles language source was not found');
	}

	vm.createContext(context);
	vm.runInContext(source.slice(start, end), context);
}

function createContext(tracklist, translationLanguages = []) {
	let subtitlesOn = false;
	const selectedTracks = [];
	const pendingRetries = [];
	const player = {
		tracklist,
		translationLanguages,
		getOption: (module, option) => module === 'captions' ? player[option] : undefined,
		setOption: (module, option, value) => {
			selectedTracks.push(value);
			// YouTube turns subtitles on whenever a caption track is set.
			subtitlesOn = true;
		},
		isSubtitlesOn: () => subtitlesOn,
		toggleSubtitles: () => {
			subtitlesOn = !subtitlesOn;
		}
	};
	const context = {
		ImprovedTube: {
			elements: {player},
			storage: {subtitles_language: 'en', auto_generate: false}
		},
		location: {href: 'https://www.youtube.com/watch?v=test-video'},
		setTimeout: callback => {
			pendingRetries.push(callback);
			return 1;
		}
	};

	loadSubtitlesLanguage(context);
	return {context, player, selectedTracks, pendingRetries, subtitlesOn: () => subtitlesOn};
}

const english = {languageCode: 'en', vss_id: '.en'};
const french = {languageCode: 'fr', vss_id: '.fr'};

describe('subtitles language', () => {
	const frenchAsr = {languageCode: 'fr', vss_id: 'a.fr'};
	const target = {languageCode: 'en', languageName: 'English'};

	test('translates French auto-generated captions while preserving the off state', () => {
		const {context, selectedTracks, subtitlesOn} = createContext([frenchAsr], [target]);
		context.ImprovedTube.storage = {subtitles_language: 'default', subtitles_translation_language: 'en', auto_generate: true};

		context.ImprovedTube.subtitlesLanguage();

		expect(selectedTracks).toEqual([{...frenchAsr, translationLanguage: target}]);
		expect(frenchAsr).not.toHaveProperty('translationLanguage');
		expect(subtitlesOn()).toBe(false);
	});

	test.each([
		['alone', [english], 'default'],
		['after French', [french, english], undefined],
		['with a regional code', [french, {languageCode: 'en-GB', vss_id: '.en-GB'}], 'de']
	])('selects the native English track %s without translation', (_, tracks, preference) => {
		const {context, selectedTracks} = createContext(tracks, [target]);
		context.ImprovedTube.storage = {subtitles_language: preference, subtitles_translation_language: 'en'};

		context.ImprovedTube.subtitlesLanguage();

		expect(selectedTracks).toEqual([tracks[tracks.length - 1]]);
	});

	test('selects the preferred track before translating', () => {
		const {context, selectedTracks} = createContext([english, french], [target]);
		context.ImprovedTube.storage = {subtitles_language: 'fr', subtitles_translation_language: 'en'};

		context.ImprovedTube.subtitlesLanguage();

		expect(selectedTracks).toEqual([french]);
	});

	test.each([
		['the target is unavailable', 'de', true],
		['translation is off', 'off', true],
		['auto-generated tracks are disabled', 'en', false]
	])('skips translation when %s', (_, language, autoGenerate) => {
		const {context, selectedTracks} = createContext([frenchAsr], [target]);
		context.ImprovedTube.storage = {subtitles_language: 'default', subtitles_translation_language: language, auto_generate: autoGenerate};

		context.ImprovedTube.subtitlesLanguage();

		expect(selectedTracks).toEqual([]);
	});

	test('retries until the caption tracklist loads after SPA navigation (#4407)', () => {
		const {context, player, selectedTracks, pendingRetries, subtitlesOn} = createContext([]);

		context.ImprovedTube.subtitlesLanguage();
		expect(selectedTracks).toEqual([]);
		expect(pendingRetries).toHaveLength(1);

		player.tracklist = [french, english];
		pendingRetries.shift()();

		expect(selectedTracks).toEqual([english]);
		// Subtitles were off before, so selecting the track must not leave them on.
		expect(subtitlesOn()).toBe(false);
		expect(pendingRetries).toHaveLength(0);
	});

	test('stops without retrying when no track matches the language', () => {
		const {context, selectedTracks, pendingRetries} = createContext([french]);

		context.ImprovedTube.subtitlesLanguage();

		expect(selectedTracks).toEqual([]);
		expect(pendingRetries).toHaveLength(0);
	});

	test('does not retry for a previous video after navigating away', () => {
		const {context, player, selectedTracks, pendingRetries} = createContext([]);

		context.ImprovedTube.subtitlesLanguage();
		context.location.href = 'https://www.youtube.com/watch?v=next-video';
		player.tracklist = [english];
		pendingRetries.shift()();

		expect(selectedTracks).toEqual([]);
		expect(pendingRetries).toHaveLength(0);
	});

	test('gives up after a bounded number of attempts', () => {
		const {context, pendingRetries} = createContext([]);
		let attempts = 1;

		context.ImprovedTube.subtitlesLanguage();
		while (pendingRetries.length) {
			pendingRetries.shift()();
			attempts++;
		}

		expect(attempts).toBe(6);
	});
});
