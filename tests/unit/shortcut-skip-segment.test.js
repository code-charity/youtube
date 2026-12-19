// Test for Issue #4570: keyboard shortcut to skip a sponsor / intro segment
// instead of clicking Smart Speed's "Skip Sponsor" / "Skip Intro" buttons.
//
// shortcutSkipSegment() reads the SponsorBlock segments Smart Speed already
// loaded (ImprovedTube.smartSpeed.session.sponsorSegments) and seeks past the
// segment under the playhead, with the same categories and margins as the buttons.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SHORTCUTS_SRC = path.join(
	__dirname,
	'../../js&css/web-accessible/www.youtube.com/shortcuts.js'
);

const SEGMENTS = [
	{ category: 'intro', segment: [0, 12] },
	{ category: 'sponsor', segment: [60, 90] },
	{ category: 'selfpromo', segment: [75, 95] },
	{ category: 'outro', segment: [500, 540] }
];

function load ({ currentTime, segments = SEGMENTS, smartSpeed = true }) {
	const video = { currentTime };
	const improvedTube = {
		storage: {},
		smartSpeed: smartSpeed ? { session: { sponsorSegments: segments }, _getVideo: () => video } : undefined
	};
	const sandbox = {
		ImprovedTube: improvedTube,
		window: new EventTarget(),
		document: { querySelector: () => video },
		console
	};
	vm.createContext(sandbox);
	vm.runInContext(fs.readFileSync(SHORTCUTS_SRC, 'utf8'), sandbox);
	return { improvedTube, video };
}

describe('Issue #4570: skip sponsor / intro shortcut', () => {
	test('skips to the end of the intro under the playhead', () => {
		const { improvedTube, video } = load({ currentTime: 3 });
		improvedTube.shortcutSkipSegment();
		expect(video.currentTime).toBe(12);
	});

	test('skips past back-to-back sponsor + selfpromo segments in one press', () => {
		const { improvedTube, video } = load({ currentTime: 70 });
		improvedTube.shortcutSkipSegment();
		expect(video.currentTime).toBe(95);
	});

	test('also works a little before a segment starts, like the buttons', () => {
		const { improvedTube, video } = load({ currentTime: 59.7 });
		improvedTube.shortcutSkipSegment();
		expect(video.currentTime).toBe(95);
	});

	test('does nothing outside a skippable segment', () => {
		const { improvedTube, video } = load({ currentTime: 30 });
		improvedTube.shortcutSkipSegment();
		expect(video.currentTime).toBe(30);
	});

	test('does nothing in the last half second of a segment', () => {
		const { improvedTube, video } = load({ currentTime: 11.8 });
		improvedTube.shortcutSkipSegment();
		expect(video.currentTime).toBe(11.8);
	});

	test('leaves outros alone, like the buttons', () => {
		const { improvedTube, video } = load({ currentTime: 510 });
		improvedTube.shortcutSkipSegment();
		expect(video.currentTime).toBe(510);
	});

	test('does nothing when Smart Speed has not loaded any segments', () => {
		const { improvedTube, video } = load({ currentTime: 3, smartSpeed: false });
		expect(() => improvedTube.shortcutSkipSegment()).not.toThrow();
		expect(video.currentTime).toBe(3);
	});
});
