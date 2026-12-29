// Issue #4560: with "Shorts: Force to use the standard player" enabled, opening
// a Short looped forever. YouTube answers /watch?v=... with a redirect back to
// /shorts/... for some signed-in accounts, so redirectShortsToWatch must not
// redirect the same Short again right after YouTube sent it back.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PLAYER_SRC = path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js');
const INIT_SRC = path.join(__dirname, '../../js&css/web-accessible/init.js');

function extractRedirectShortsToWatch() {
	const source = fs.readFileSync(PLAYER_SRC, 'utf8');
	const signature = 'ImprovedTube.redirectShortsToWatch = function () {';
	const start = source.indexOf(signature);

	if (start < 0) {
		throw new Error('redirectShortsToWatch was not found');
	}

	let depth = 0;

	for (let index = source.indexOf('{', start); index < source.length; index++) {
		if (source[index] === '{') depth++;
		if (source[index] === '}' && --depth === 0) {
			return source.slice(start, index + 1);
		}
	}

	throw new Error('redirectShortsToWatch is not balanced');
}

function createContext(now, options = {}) {
	const store = {};
	const replaced = [];
	const location = {
		origin: 'https://www.youtube.com',
		pathname: options.pathname || '/shorts/abcdefghijk',
		search: options.search || '',
		hash: '',
		href: `https://www.youtube.com${options.pathname || '/shorts/abcdefghijk'}${options.search || ''}`,
		replace: (url) => replaced.push(url)
	};
	const context = {
		ImprovedTube: { storage: { redirect_shorts_to_watch: options.enabled !== false } },
		sessionStorage: options.throwingStorage ? {
			getItem: () => { throw new Error('unavailable'); },
			setItem: () => { throw new Error('unavailable'); }
		} : {
			getItem: (key) => (key in store ? store[key] : null),
			setItem: (key, value) => { store[key] = String(value); }
		},
		Date: { now: () => now.value },
		JSON,
		console: { log() {} },
		window: { location, sessionStorage: undefined }
	};
	if (options.noStorage) {
		delete context.sessionStorage;
	}

	vm.createContext(context);
	vm.runInContext(extractRedirectShortsToWatch(), context);

	return { context, replaced, location, store };
}

describe('redirectShortsToWatch', () => {
	test('redirects a Short to the watch page', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now);

		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toEqual(['https://www.youtube.com/watch?v=abcdefghijk']);
	});

	test('does not redirect again when YouTube sends the watch page back to the same Short', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now);

		context.ImprovedTube.redirectShortsToWatch();
		now.value = 2500;
		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toHaveLength(1);
	});

	test('redirects the same Short again at the exact guard boundary (now - lastAt === redirectGuardMs)', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now);

		context.ImprovedTube.redirectShortsToWatch();
		now.value = 11000;
		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toHaveLength(2);
	});

	test('redirects the same Short again once the guard has expired', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now);

		context.ImprovedTube.redirectShortsToWatch();
		now.value = 20000;
		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toHaveLength(2);
	});

	test('redirects a different Short even within the guard window', () => {
		const now = { value: 1000 };
		const { context, replaced, location } = createContext(now);

		context.ImprovedTube.redirectShortsToWatch();
		location.pathname = '/shorts/zzzzzzzzzzz';
		location.href = 'https://www.youtube.com/shorts/zzzzzzzzzzz';
		now.value = 2500;
		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toEqual([
			'https://www.youtube.com/watch?v=abcdefghijk',
			'https://www.youtube.com/watch?v=zzzzzzzzzzz'
		]);
	});

	test('does nothing when the setting is disabled', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now, { enabled: false });

		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toHaveLength(0);
	});

	test('still redirects when sessionStorage is unavailable', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now, { throwingStorage: true });

		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toEqual(['https://www.youtube.com/watch?v=abcdefghijk']);
	});

	test('still redirects when sessionStorage does not exist', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now, { noStorage: true });

		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toEqual(['https://www.youtube.com/watch?v=abcdefghijk']);
	});

	test('keeps other query params without producing a second "?"', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now, { search: '?feature=share&t=3' });

		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toEqual(['https://www.youtube.com/watch?v=abcdefghijk&feature=share&t=3']);
	});

	test('uses only the video id segment of the path', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now, { pathname: '/shorts/abcdefghijk/extra' });

		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toEqual(['https://www.youtube.com/watch?v=abcdefghijk']);
	});

	test('is called on initial load as well as on yt-navigate-finish', () => {
		const initSource = fs.readFileSync(INIT_SRC, 'utf8');
		const initBody = initSource.slice(initSource.indexOf('ImprovedTube.init = function'));

		expect(initBody.indexOf('ImprovedTube.redirectShortsToWatch();'))
			.toBeGreaterThanOrEqual(0);
		expect(initBody.indexOf('ImprovedTube.redirectShortsToWatch();'))
			.toBeLessThan(initBody.indexOf("document.addEventListener('yt-navigate-finish'"));
	});
});
