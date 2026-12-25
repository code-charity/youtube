// Test for Issue #4593: Remaining duration missing when playing videos from a queue

const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(
	path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/appearance.js'),
	'utf8'
);
const start = source.indexOf('ImprovedTube.formatSecond = function');
const end = source.indexOf('/*---', start);

// Once a queue has opened the miniplayer, #movie_player holds two duration elements:
// first the one in .ytp-miniplayer-ui, then the one in the regular control bar.
function setup(containers) {
	const inserted = [];
	const durations = containers.map((container) => ({
		closest: (selector) => (selector === '.' + container ? {} : null),
		insertAdjacentElement: (position, element) => inserted.push({ container, position, element })
	}));
	const document = {
		querySelector: (selector) => {
			if (selector === '.ytp-time-duration') return durations[0] || null;
			if (selector === '.ytp-time-remaining-duration') return inserted[0]?.element || null;
			return null;
		},
		querySelectorAll: (selector) => (selector === '.ytp-time-duration' ? durations : []),
		createElement: () => ({})
	};
	const player = { currentTime: 10, getCurrentTime: () => player.currentTime, getDuration: () => 52 };
	const ImprovedTube = { storage: {}, elements: { player, video: { playbackRate: 1 } } };

	new Function('ImprovedTube', 'document', source.slice(start, end))(ImprovedTube, document);
	return { ImprovedTube, inserted, player };
}

describe('Remaining duration in a queue (#4593)', () => {
	test('uses the control bar when the miniplayer comes first in the DOM', () => {
		const { ImprovedTube, inserted } = setup(['ytp-miniplayer-ui', 'ytp-left-controls']);
		ImprovedTube.playerRemainingDuration();

		expect(inserted).toHaveLength(1);
		expect(inserted[0].container).toBe('ytp-left-controls');
		expect(inserted[0].position).toBe('afterend');
		expect(inserted[0].element.textContent).toBe('  (-00:42)');
	});

	test('respects the playback speed setting in a queue', () => {
		const { ImprovedTube, inserted } = setup(['ytp-miniplayer-ui', 'ytp-left-controls']);
		ImprovedTube.storage.duration_with_speed = true;
		ImprovedTube.elements.video.playbackRate = 2;
		ImprovedTube.playerRemainingDuration();

		expect(inserted[0].container).toBe('ytp-left-controls');
		expect(inserted[0].element.textContent).toBe('  (-00:21)');
	});

	test('still works without a miniplayer and updates the same element', () => {
		const { ImprovedTube, inserted, player } = setup(['ytp-left-controls']);
		ImprovedTube.playerRemainingDuration();
		player.currentTime = 20;
		ImprovedTube.playerRemainingDuration();

		expect(inserted).toHaveLength(1);
		expect(inserted[0].element.textContent).toBe('  (-00:32)');
	});

	test('does nothing when only the miniplayer has a duration', () => {
		const { ImprovedTube, inserted } = setup(['ytp-miniplayer-ui']);
		ImprovedTube.playerRemainingDuration();

		expect(inserted).toHaveLength(0);
	});
});
