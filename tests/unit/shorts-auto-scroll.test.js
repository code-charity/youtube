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

const shortsAutoScroll = extractFunction(
	'js&css/web-accessible/www.youtube.com/player.js',
	'ImprovedTube.shortsAutoScroll = function () {'
);

function createVideo (observers) {
	const listeners = {};
	let loop = true;

	return {
		dataset: {},
		listeners,
		get loop () {
			return loop;
		},
		set loop (value) {
			loop = Boolean(value);
			// a change of the loop property is reflected in the loop attribute
			observers.filter(observer => observer.target === this && !observer.disconnected).forEach(observer => observer.callback([{ type: 'attributes', attributeName: 'loop' }]));
		},
		addEventListener (type, handler) {
			(listeners[type] = listeners[type] || []).push(handler);
		},
		removeEventListener (type, handler) {
			listeners[type] = (listeners[type] || []).filter(listener => listener !== handler);
		},
		dispatch (type) {
			(listeners[type] || []).slice().forEach(listener => listener.call(this, { type }));
		}
	};
}

function setup ({ pathname = '/shorts/abcdefghijk', storage = { shorts_auto_scroll: true }, withVideo = true, nextButton = '#navigation-button-down button' } = {}) {
	const observers = [];
	const intervals = [];
	const video = createVideo(observers);
	const next = { click: jest.fn() };
	const document = {
		querySelector (selector) {
			if (selector === '#shorts-player video') return withVideo ? video : null;
			if (selector === nextButton) return next;
			return null;
		},
		querySelectorAll (selector) {
			if (selector === 'video[data-it-shorts-scroll-attached]') {
				return withVideo && video.dataset.itShortsScrollAttached ? [video] : [];
			}
			return [];
		}
	};

	class MutationObserver {
		constructor (callback) {
			this.callback = callback;
			this.disconnected = false;
			observers.push(this);
		}

		observe (target, options) {
			this.target = target;
			this.options = options;
		}

		disconnect () {
			this.disconnected = true;
		}
	}

	const context = {
		ImprovedTube: { storage },
		document,
		location: { pathname },
		MutationObserver,
		setInterval (callback) {
			intervals.push({ callback, cleared: false });
			return intervals.length;
		},
		clearInterval (id) {
			if (intervals[id - 1]) intervals[id - 1].cleared = true;
		}
	};

	vm.createContext(context);
	vm.runInContext(shortsAutoScroll, context);

	return {
		IT: context.ImprovedTube,
		context,
		video,
		next,
		observers,
		intervals,
		tick () {
			intervals.filter(interval => !interval.cleared).forEach(interval => interval.callback());
		}
	};
}

describe('shortsAutoScroll', () => {
	test('takes the video of #shorts-player, switches off loop and goes to the next Short when it ends', () => {
		const page = setup();

		page.IT.shortsAutoScroll();
		page.tick();

		expect(page.video.dataset.itShortsScrollAttached).toBe('true');
		expect(page.video.loop).toBe(false);
		expect(page.video.listeners.ended).toHaveLength(1);

		page.video.dispatch('ended');

		expect(page.next.click).toHaveBeenCalledTimes(1);
	});

	test('keeps loop off when YouTube sets it again for the next Short', () => {
		const page = setup();

		page.IT.shortsAutoScroll();
		page.tick();
		page.video.loop = true;

		expect(page.observers[0].options).toEqual({ attributes: true, attributeFilter: ['loop'] });
		expect(page.video.loop).toBe(false);
	});

	test('attaches only once, as YouTube reuses the video element', () => {
		const page = setup();

		page.IT.shortsAutoScroll();
		page.IT.shortsAutoScroll();
		page.tick();
		page.tick();

		expect(page.intervals).toHaveLength(1);
		expect(page.observers).toHaveLength(1);
		expect(page.video.listeners.ended).toHaveLength(1);
	});

	test('falls back to the "Next video" button', () => {
		const page = setup({ nextButton: 'button[aria-label="Next video"]' });

		page.IT.shortsAutoScroll();
		page.tick();
		page.video.dispatch('ended');

		expect(page.next.click).toHaveBeenCalledTimes(1);
	});

	test('does nothing outside of Shorts or without a Shorts player', () => {
		const watch = setup({ pathname: '/watch' });
		watch.IT.shortsAutoScroll();
		watch.tick();

		expect(watch.video.loop).toBe(true);
		expect(watch.video.dataset.itShortsScrollAttached).toBeUndefined();

		const noPlayer = setup({ withVideo: false });
		noPlayer.IT.shortsAutoScroll();

		expect(() => noPlayer.tick()).not.toThrow();
		expect(noPlayer.observers).toHaveLength(0);
	});

	test('does not scroll when a Short ends after leaving the Shorts page', () => {
		const page = setup();

		page.IT.shortsAutoScroll();
		page.tick();
		page.context.location.pathname = '/watch';
		page.video.dispatch('ended');

		expect(page.next.click).not.toHaveBeenCalled();
	});

	test('turning the setting off removes listener and observer and gives looping back to YouTube', () => {
		const page = setup();

		page.IT.shortsAutoScroll();
		page.tick();
		page.IT.storage.shorts_auto_scroll = false;
		page.IT.shortsAutoScroll();

		expect(page.intervals[0].cleared).toBe(true);
		expect(page.IT.shortsAutoScrollInterval).toBeNull();
		expect(page.observers[0].disconnected).toBe(true);
		expect(page.video.listeners.ended).toHaveLength(0);
		expect(page.video.dataset.itShortsScrollAttached).toBeUndefined();
		expect(page.video.loop).toBe(true);

		page.video.dispatch('ended');
		expect(page.next.click).not.toHaveBeenCalled();
	});

	test('turning the setting off keeps loop off while "Prevent Shorts autoloop" is on', () => {
		const page = setup({ storage: { shorts_auto_scroll: true, prevent_shorts_autoloop: true } });

		page.IT.shortsAutoScroll();
		page.tick();
		page.IT.storage.shorts_auto_scroll = false;
		page.IT.shortsAutoScroll();

		expect(page.video.loop).toBe(false);
	});
});
