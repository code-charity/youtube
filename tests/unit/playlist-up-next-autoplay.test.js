// Test for Issue #4447: turning off "Up next autoplay" must also stop a queue or playlist on its first video

const fs = require('fs');
const path = require('path');
const vm = require('vm');

function extractFunction (file, signature) {
	const source = fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
	const start = source.indexOf(signature);
	const openingBrace = source.indexOf('{', start);
	let depth = 0;

	if (start < 0 || openingBrace < 0) {
		throw new Error(signature + ' was not found');
	}

	for (let index = openingBrace; index < source.length; index++) {
		if (source[index] === '{') depth++;
		if (source[index] === '}' && --depth === 0) {
			return source.slice(start, index + 2);
		}
	}

	throw new Error(signature + ' is not balanced');
}

const upNextAutoplay = extractFunction(
	'js&css/web-accessible/www.youtube.com/playlist.js',
	'ImprovedTube.playlistUpNextAutoplay = function () {'
);

function setup ({ setting = false, href = 'https://www.youtube.com/watch?v=abc&list=TLPQ123', playlistData } = {}) {
	const ImprovedTube = {
		storage: { playlist_up_next_autoplay: setting },
		elements: { ytd_watch: { playlistData } },
		getParam: (query, name) => new URL(query).searchParams.get(name)
	};

	vm.runInNewContext(upNextAutoplay, { ImprovedTube, location: { href } });

	return ImprovedTube;
}

describe('playlistUpNextAutoplay (#4447)', () => {
	test('stops a two-video queue from moving on after the first video', () => {
		const playlistData = { currentIndex: 0, localCurrentIndex: 0, totalVideos: 2 };
		setup({ playlistData }).playlistUpNextAutoplay();

		expect(playlistData.currentIndex).toBe(2);
	});

	test('still stops a playlist in the middle', () => {
		const playlistData = { currentIndex: 3, localCurrentIndex: 3, totalVideos: 10 };
		setup({ href: 'https://www.youtube.com/watch?v=abc&list=PL123', playlistData }).playlistUpNextAutoplay();

		expect(playlistData.currentIndex).toBe(10);
	});

	test('leaves the playlist alone while Up next autoplay is on', () => {
		const playlistData = { currentIndex: 0, localCurrentIndex: 0, totalVideos: 2 };
		setup({ setting: true, playlistData }).playlistUpNextAutoplay();

		expect(playlistData.currentIndex).toBe(0);
	});

	test('does nothing on a video that is not in a playlist', () => {
		const playlistData = { currentIndex: 0, localCurrentIndex: 0, totalVideos: 2 };
		setup({ href: 'https://www.youtube.com/watch?v=abc', playlistData }).playlistUpNextAutoplay();

		expect(playlistData.currentIndex).toBe(0);
	});

	test('does nothing while YouTube has not loaded the playlist yet', () => {
		const empty = { currentIndex: undefined, totalVideos: 0 };
		setup({ playlistData: empty }).playlistUpNextAutoplay();
		expect(empty.currentIndex).toBeUndefined();

		expect(() => setup({ playlistData: undefined }).playlistUpNextAutoplay()).not.toThrow();
	});
});
