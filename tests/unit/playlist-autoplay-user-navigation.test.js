// Test for Issue #3718: with "Playlist > Autoplay" switched off, a video the user
// picks from the playlist stays paused when YouTube shows an ad before it.
//
// Root cause: a click sets ImprovedTube.user_interacted, but initPlayer() reset it
// to false on every SPA navigation. Without an ad the video starts before that
// reset; with an ad it starts afterwards, so the autoplay check in playerOnPlay()
// takes the user's own choice for autoplay and pauses it.
//
// Fix under test: a 'yt-navigate-start' that directly follows a click or key press
// marks the navigation as started by the user, and initPlayer() keeps
// user_interacted for it. A navigation with no recent interaction (the playlist
// advancing by itself) still resets the flag, so autoplay stays blocked.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FUNCTIONS_SRC = path.join(__dirname, '../../js&css/web-accessible/functions.js');

const FIRST_VIDEO = 'https://www.youtube.com/watch?v=first&list=PL1&index=1';
const SECOND_VIDEO = 'https://www.youtube.com/watch?v=second&list=PL1&index=2';
const THIRD_VIDEO = 'https://www.youtube.com/watch?v=third&list=PL1&index=3';

// Load the real functions.js into a sandbox with minimal window/document stand-ins
// (Node's built-in EventTarget) and a clock the test controls.
function loadFunctions() {
	let now = 1000000;
	const state = {
		// the defaults core.js gives these fields
		video_url: '',
		user_interacted: false,
		navigation_by_user: false,
		last_user_interaction: 0,
		elements: { player: { dataset: {} } },
		storage: {}
	};
	// initPlayer() calls many feature functions that live in other files;
	// every member that is not defined here or by functions.js is a no-op.
	const improvedTube = new Proxy(state, {
		get: (target, key) => (key in target ? target[key] : () => {})
	});
	const win = new EventTarget();
	const doc = new EventTarget();
	const location = { href: FIRST_VIDEO };

	const sandbox = {
		ImprovedTube: improvedTube,
		window: win,
		document: doc,
		location,
		console,
		setTimeout: () => 0,
		Date: { now: () => now }
	};
	vm.createContext(sandbox);
	vm.runInContext(fs.readFileSync(FUNCTIONS_SRC, 'utf8'), sandbox);

	// Only the navigation bookkeeping is under test. The other feature functions
	// functions.js defines need a real page, so they become no-ops as well.
	const underTest = ['initPlayer', 'onkeydown', 'onmousedown', 'onnavigatestart'];
	for (const key of Object.keys(state)) {
		if (typeof state[key] === 'function' && !underTest.includes(key)) state[key] = () => {};
	}

	improvedTube.onkeydown();
	improvedTube.onmousedown();
	improvedTube.onnavigatestart();
	improvedTube.initPlayer(); // the first video of the page load

	return {
		improvedTube,
		click: () => win.dispatchEvent(new Event('mousedown')),
		pressKey: () => win.dispatchEvent(new Event('keydown')),
		wait: (ms) => { now += ms; },
		// only the first half of a navigation: the page data has not loaded yet
		startNavigation: () => doc.dispatchEvent(new Event('yt-navigate-start')),
		// YouTube's SPA navigation: 'yt-navigate-start' at once, the URL change and
		// initPlayer() (run on 'yt-navigate-finish') only after the page data loaded.
		navigateTo: (url, loadTime = 3000) => {
			doc.dispatchEvent(new Event('yt-navigate-start'));
			now += loadTime;
			location.href = url;
			improvedTube.initPlayer();
		}
	};
}

describe('Issue #3718: a video the user picks is not treated as autoplay', () => {
	test('a page load without interaction leaves user_interacted false', () => {
		const { improvedTube } = loadFunctions();
		expect(improvedTube.user_interacted).toBe(false);
	});

	test('a click that starts the navigation keeps user_interacted for the new video', () => {
		const { improvedTube, click, navigateTo } = loadFunctions();
		click();
		navigateTo(SECOND_VIDEO);
		expect(improvedTube.video_url).toBe(SECOND_VIDEO);
		expect(improvedTube.user_interacted).toBe(true);
	});

	test('a key press that starts the navigation keeps user_interacted for the new video', () => {
		const { improvedTube, pressKey, navigateTo } = loadFunctions();
		pressKey();
		navigateTo(SECOND_VIDEO);
		expect(improvedTube.user_interacted).toBe(true);
	});

	test('a navigation without interaction (the playlist advancing) resets user_interacted', () => {
		const { improvedTube, navigateTo } = loadFunctions();
		navigateTo(SECOND_VIDEO);
		expect(improvedTube.video_url).toBe(SECOND_VIDEO);
		expect(improvedTube.user_interacted).toBe(false);
	});

	test('a click long before the navigation does not count as starting it', () => {
		const { improvedTube, click, wait, navigateTo } = loadFunctions();
		click(); // e.g. the user pressed play, then watched the video to its end
		expect(improvedTube.user_interacted).toBe(true);
		wait(60000);
		navigateTo(SECOND_VIDEO);
		expect(improvedTube.user_interacted).toBe(false);
	});

	test('a click does not carry over to a later navigation that starts by itself', () => {
		const { improvedTube, click, wait, navigateTo } = loadFunctions();
		click();
		navigateTo(SECOND_VIDEO);
		expect(improvedTube.user_interacted).toBe(true);
		wait(60000);
		navigateTo(THIRD_VIDEO);
		expect(improvedTube.video_url).toBe(THIRD_VIDEO);
		expect(improvedTube.user_interacted).toBe(false);
	});

	test('a navigation that starts by itself drops user_interacted before the next video can play', () => {
		const { improvedTube, click, wait, navigateTo, startNavigation } = loadFunctions();
		click();
		navigateTo(SECOND_VIDEO);
		expect(improvedTube.user_interacted).toBe(true);
		wait(60000); // the picked video plays to its end
		// The playlist advances. The next video calls play() while the page is still
		// loading, before initPlayer() runs, so the flag must already be false here.
		startNavigation();
		expect(improvedTube.user_interacted).toBe(false);
	});

	test('a navigation the user starts keeps user_interacted while the page loads', () => {
		const { improvedTube, click, startNavigation } = loadFunctions();
		click();
		startNavigation();
		expect(improvedTube.user_interacted).toBe(true);
	});
});
