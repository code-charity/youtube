// Test for Issue #4553: no icon for "YouTube header (left)" and "Below the player"

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SOURCES = [
	'../../js&css/web-accessible/functions.js',
	'../../js&css/web-accessible/www.youtube.com/settings.js'
].map(file => fs.readFileSync(path.join(__dirname, file), 'utf8'));
const INIT_SOURCE = fs.readFileSync(path.join(__dirname, '../../js&css/web-accessible/init.js'), 'utf8')
	.match(/^ImprovedTube\.init = function \(\) \{[\s\S]*?^\};/m)[0];

function createElement (nodeName, matches = {}) {
	const classes = new Set();

	return {
		nodeName: nodeName.toUpperCase(),
		id: '',
		style: {},
		children: [],
		parentNode: null,
		classList: {
			add: name => classes.add(name),
			remove: name => classes.delete(name),
			contains: name => classes.has(name)
		},
		addEventListener () {},
		querySelector: selector => matches[selector] || null,
		appendChild (child) {
			child.remove?.();
			child.parentNode = this;
			this.children.push(child);
		},
		remove () {
			if (this.parentNode) {
				this.parentNode.children = this.parentNode.children.filter(child => child !== this);
				this.parentNode = null;
			}
		}
	};
}

function setup (storage) {
	const page = {};
	const ImprovedTube = {
		storage,
		elements: {
			masthead: {start: createElement('div'), end: createElement('div')},
			app_drawer: {start: createElement('div')}
		}
	};
	const context = {
		ImprovedTube,
		document: {
			body: createElement('body'),
			documentElement: {dataset: {pageType: 'video'}},
			createElement,
			addEventListener () {},
			querySelector: selector => page[selector] || null
		},
		localStorage: {getItem: () => null, setItem () {}},
		console,
		setTimeout
	};

	context.window = context;
	context.window.addEventListener = () => {};
	vm.createContext(context);
	SOURCES.forEach(source => vm.runInContext(source, context));
	ImprovedTube.improvedtubeYoutubeButtonsUnderPlayer = () => {};

	return {ImprovedTube, page};
}

// YouTube keeps the old renderer in the page, but hidden. The visible title is in ytd-watch-metadata.
function legacyTitle () {
	const title = createElement('h1');
	const renderer = createElement('ytd-video-primary-info-renderer', {
		'.title.ytd-video-primary-info-renderer': title
	});

	return {title, renderer};
}

function currentTitle (page) {
	const title = createElement('div');
	const renderer = createElement('ytd-watch-metadata', {'#title': title});

	page['ytd-watch-metadata #title'] = title;

	return {title, renderer};
}

describe('ImprovedTube icon position (#4553)', () => {
	describe('YouTube header (left)', () => {
		test('is placed in the header while the header position was never changed', () => {
			const {ImprovedTube} = setup({improvedtube_youtube_icon: 'header_left'});

			ImprovedTube.improvedtubeYoutubeIcon();

			expect(ImprovedTube.elements.masthead.start.children).toHaveLength(1);
			expect(ImprovedTube.elements.app_drawer.start.children).toHaveLength(0);
		});

		test('is still placed in the drawer when the header is hidden', () => {
			const {ImprovedTube} = setup({improvedtube_youtube_icon: 'header_left', header_position: 'hidden'});

			ImprovedTube.improvedtubeYoutubeIcon();

			expect(ImprovedTube.elements.masthead.start.children).toHaveLength(0);
			expect(ImprovedTube.elements.app_drawer.start.children).toHaveLength(1);
		});
	});

	// 'load' can fire before YouTube has rendered its header, which left the lookups empty for good
	test.each([
		['header_left', 'start'],
		['header_right', 'end']
	])('%s is placed once the header is rendered, if it was missing at first', (option, side) => {
		const {ImprovedTube, page} = setup({improvedtube_youtube_icon: option});
		const container = createElement('div');

		ImprovedTube.elements.masthead = {start: null, end: null, logo: null};
		ImprovedTube.improvedtubeYoutubeIcon();
		page['ytd-masthead #' + side] = container;
		ImprovedTube.improvedtubeYoutubeIcon();

		expect(container.children).toHaveLength(1);
	});

	// init() runs when the settings arrive. That can be after 'load', when nothing else places the icon.
	test.each([
		['complete', 1],
		['loading', 0] // there may be no <body> yet, 'load' places the icon then
	])('settings arriving while the page is "%s" place the icon %i time(s)', (readyState, times) => {
		const noop = () => {};
		const improvedtubeYoutubeIcon = jest.fn();
		const ImprovedTube = new Proxy({storage: {}, elements: {}, improvedtubeYoutubeIcon}, {
			get: (target, key) => key in target ? target[key] : noop
		});

		vm.runInNewContext(INIT_SOURCE + '\nImprovedTube.init();', {
			ImprovedTube,
			window: {addEventListener: noop},
			document: {readyState}
		});

		expect(improvedtubeYoutubeIcon).toHaveBeenCalledTimes(times);
	});

	describe('Below the player', () => {
		test('is placed at the visible title', () => {
			const {ImprovedTube, page} = setup({improvedtube_youtube_icon: 'below_player'});
			const current = currentTitle(page);

			ImprovedTube.ytElementsHandler(current.renderer);

			expect(current.title.children).toHaveLength(1);
		});

		test('stays at the visible title when the hidden legacy renderer is added later', () => {
			const {ImprovedTube, page} = setup({improvedtube_youtube_icon: 'below_player'});
			const current = currentTitle(page);
			const legacy = legacyTitle();

			ImprovedTube.ytElementsHandler(current.renderer);
			ImprovedTube.ytElementsHandler(legacy.renderer);

			expect(current.title.children).toHaveLength(1);
			expect(legacy.title.children).toHaveLength(0);
		});

		test('falls back to the legacy title when there is no other', () => {
			const {ImprovedTube} = setup({improvedtube_youtube_icon: 'below_player'});
			const legacy = legacyTitle();

			ImprovedTube.ytElementsHandler(legacy.renderer);

			expect(legacy.title.children).toHaveLength(1);
		});
	});
});
