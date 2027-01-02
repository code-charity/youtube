const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const general = read('js&css/extension/www.youtube.com/general/general.js');
const hiddenClass = 'it-feed-video-age-hidden';

function video (textContent, ariaLabel, hasWatchLink = true) {
	const classes = new Set(['another-feature']);
	return {
		classes,
		metadata: { textContent, getAttribute: () => ariaLabel },
		querySelector: () => hasWatchLink,
		querySelectorAll () {
			return this.metadata ? [this.metadata] : [];
		},
		classList: {
			remove: name => classes.delete(name),
			toggle: (name, force) => force ? classes.add(name) : classes.delete(name)
		},
		matches: () => true,
		nodeType: 1,
		closest () { return this; }
	};
}

function setup (cards, cutoff, pathname = '/') {
	const observers = [];
	const document = {
		documentElement: {},
		querySelectorAll: selector => selector === '.' + hiddenClass
			? cards.filter(card => card.classes.has(hiddenClass))
			: cards
	};
	const context = {
		document,
		location: { pathname },
		Node: { ELEMENT_NODE: 1 },
		extension: { features: {}, storage: { get: key => key === 'feed_video_max_age' ? cutoff : false } },
		MutationObserver: class {
			constructor (callback) {
				this.deliver = callback;
				this.observe = jest.fn();
				this.disconnect = jest.fn();
				observers.push(this);
			}
		}
	};
	vm.runInNewContext(general, context);
	const apply = context.extension.features.feedVideoMaxAge;
	return {
		apply,
		observers,
		change (value) {
			cutoff = value;
			apply();
		},
		navigate (route) {
			context.location.pathname = route;
			apply();
		}
	};
}

test.each([
	['7', '1 week ago', '6 days ago', '8d ago'],
	['30', '1 month ago', '4 weeks ago', '5 weeks ago'],
	['180', '6mo ago', '5 months ago', 'Streamed 7 months ago'],
	['365', '1y ago', '11 months ago', 'Premiered 2 years ago']
])('hides videos at or above the %s-day cutoff', (cutoff, boundary, younger, older) => {
	const cards = [video(boundary), video(younger), video(older), video('3h ago')];
	setup(cards, cutoff).apply();
	expect(cards.map(card => card.classes.has(hiddenClass))).toEqual([true, false, true, false]);
});

test.each([undefined, 'all', 'invalid'])('keeps the filter inactive for %s', cutoff => {
	const old = video('3 years ago');
	const { apply, observers } = setup([old], cutoff);
	apply();
	expect(old.classes.has(hiddenClass)).toBe(false);
	expect(observers).toHaveLength(0);
});

test('uses accessible age labels and leaves upcoming, unrecognized and non-video items visible', () => {
	const missing = video('');
	missing.metadata = null;
	const cards = [
		video('2y ago', '2 years ago'),
		video('2 years ago', null, false),
		video('Premieres in 2 days'),
		video('vor 2 Jahren'),
		missing
	];
	setup(cards, '365', '/feed/subscriptions').apply();
	expect(cards.map(card => card.classes.has(hiddenClass))).toEqual([true, false, false, false, false]);
});

test('filters appended and reused cards and restores them when the setting or route changes', () => {
	const existing = video('2 months ago');
	const cards = [existing];
	const { apply, observers, change, navigate } = setup(cards, '30');
	apply();
	expect(existing.classes.has(hiddenClass)).toBe(true);

	const added = video('2 years ago');
	cards.push(added);
	observers[0].deliver([{
		target: { nodeType: 1, closest: () => null },
		addedNodes: [{
			nodeType: 1,
			matches: () => false,
			querySelectorAll: () => [added]
		}]
	}]);
	expect(added.classes.has(hiddenClass)).toBe(true);

	existing.metadata.textContent = '2 days ago';
	observers[0].deliver([{ target: { nodeType: 3, parentElement: existing }, addedNodes: [] }]);
	expect(existing.classes.has(hiddenClass)).toBe(false);

	existing.metadata.textContent = '2 months ago';
	observers[0].deliver([{ target: existing, addedNodes: [] }]);
	expect(existing.classes.has(hiddenClass)).toBe(true);

	const watchLink = existing.querySelector;
	existing.querySelector = () => null;
	observers[0].deliver([{ target: existing, addedNodes: [] }]);
	expect(existing.classes.has(hiddenClass)).toBe(false);
	existing.querySelector = watchLink;
	observers[0].deliver([{ target: existing, addedNodes: [] }]);
	expect(existing.classes.has(hiddenClass)).toBe(true);

	change('365');
	expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
	expect(existing.classes.has(hiddenClass)).toBe(false);
	expect(added.classes.has(hiddenClass)).toBe(true);

	navigate('/watch');
	expect(added.classes.has(hiddenClass)).toBe(false);
	navigate('/');
	expect(added.classes.has(hiddenClass)).toBe(true);
	change('all');
	expect([...added.classes]).toEqual(['another-feature']);
});
