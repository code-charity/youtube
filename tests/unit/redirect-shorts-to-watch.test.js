const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PLAYER_SRC = path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js');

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

function createContext(now) {
	const store = {};
	const replaced = [];
	const context = {
		ImprovedTube: { storage: { redirect_shorts_to_watch: true } },
		sessionStorage: {
			getItem: (key) => (key in store ? store[key] : null),
			setItem: (key, value) => { store[key] = String(value); }
		},
		Date: { now: () => now.value },
		JSON,
		console: { log() {} },
		window: {
			location: {
				origin: 'https://www.youtube.com',
				pathname: '/shorts/abcdefghijk',
				search: '',
				href: 'https://www.youtube.com/shorts/abcdefghijk',
				replace: (url) => replaced.push(url)
			}
		}
	};

	vm.createContext(context);
	vm.runInContext(extractRedirectShortsToWatch(), context);

	return { context, replaced };
}

describe('redirectShortsToWatch', () => {
	test('redirects a Short to the watch page', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now);

		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toEqual(['https://www.youtube.com/watch?v=abcdefghijk']);
	});

	test('does not redirect again when YouTube sends the watch page back to the Short', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now);

		context.ImprovedTube.redirectShortsToWatch();
		now.value = 2500;
		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toHaveLength(1);
	});

	test('redirects the same Short again once the guard has expired', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now);

		context.ImprovedTube.redirectShortsToWatch();
		now.value = 20000;
		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toHaveLength(2);
	});

	test('redirects a different Short inside the guard window', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now);

		context.ImprovedTube.redirectShortsToWatch();
		now.value = 2500;
		context.window.location.pathname = '/shorts/bcdefghijkl';
		context.window.location.href = 'https://www.youtube.com/shorts/bcdefghijkl';
		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toEqual([
			'https://www.youtube.com/watch?v=abcdefghijk',
			'https://www.youtube.com/watch?v=bcdefghijkl'
		]);
	});

	test('still redirects when sessionStorage cannot be written', () => {
		const now = { value: 1000 };
		const { context, replaced } = createContext(now);

		context.sessionStorage.setItem = () => { throw new Error('QuotaExceededError'); };
		context.ImprovedTube.redirectShortsToWatch();

		expect(replaced).toEqual(['https://www.youtube.com/watch?v=abcdefghijk']);
	});
});
