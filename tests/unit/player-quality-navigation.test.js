/**
 * Unit tests for player quality preference on SPA navigation (issue #3644)
 *
 * Bug: with a preferred quality set, the first video respects it, but after
 * clicking another video (SPA navigation, no page reload) YouTube resets
 * playback quality to "auto" and the extension never reapplies the setting.
 *
 * playerQuality() stamps player.dataset.defaultQuality when it runs. On
 * navigation, initPlayer() can call it before YouTube has finished loading
 * the new video; YouTube then resets the actual quality to auto. Later
 * re-apply opportunities (timeupdate / duration change) were skipped by the
 * dataset guard because the stamped value still matched the desired quality,
 * even though the player's actual quality no longer did.
 *
 * These tests extract the real playerQuality() from player.js and run it
 * against a mocked player/storage.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadPlayerQuality() {
	const source = fs.readFileSync(
		path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js'),
		'utf8'
	);
	const start = source.indexOf('ImprovedTube.playerQuality = function');
	const endMarker = source.indexOf('ImprovedTube.playerQualityWithoutFocus', start);
	if (start === -1 || endMarker === -1) {
		throw new Error('playerQuality() not found in player.js');
	}
	// slice up to the end of the function assignment ("};") before the next block
	let fnText = source.slice(start, endMarker);
	fnText = fnText.slice(0, fnText.lastIndexOf('};') + 2);
	fnText = fnText.replace(
		'ImprovedTube.playerQuality =',
		'globalThis.playerQuality ='
	);

	const context = {
		console,
		URLSearchParams,
		location: {search: ''},
		document: {querySelector: () => null},
	};
	context.globalThis = context;
	vm.createContext(context);
	vm.runInContext(fnText, context);
	return context.playerQuality;
}

function createPlayer({actualQuality = 'auto', withGetPlaybackQuality = true} = {}) {
	const calls = [];
	const player = {
		dataset: {},
		calls,
		actualQuality,
		getAvailableQualityLevels: () => ['tiny', 'small', 'medium', 'large', 'hd720', 'hd1080'],
		setPlaybackQualityRange: (q) => calls.push(['range', q]),
		setPlaybackQuality: (q) => {
			calls.push(['quality', q]);
			player.actualQuality = q;
		},
	};
	if (withGetPlaybackQuality) {
		player.getPlaybackQuality = () => player.actualQuality;
	}
	return player;
}

function createContext(player) {
	return {
		storage: {player_quality: 'hd720', player_quality_playlist: undefined},
		elements: {player},
	};
}

describe('playerQuality() after SPA navigation (#3644)', () => {
	const playerQuality = loadPlayerQuality();

	test('applies the preferred quality on first run', () => {
		const player = createPlayer();
		playerQuality.call(createContext(player), 'hd720');
		expect(player.calls).toContainEqual(['quality', 'hd720']);
		expect(player.dataset.defaultQuality).toBe('hd720');
	});

	test('reapplies when YouTube reset actual quality to auto, even if dataset already stamps the desired quality', () => {
		const player = createPlayer({actualQuality: 'auto'});
		// stamped by the early initPlayer() call on navigate-finish...
		player.dataset.defaultQuality = 'hd720';
		// ...but YouTube then reset the actual playback quality to auto
		playerQuality.call(createContext(player), 'hd720');
		expect(player.calls).toContainEqual(['quality', 'hd720']);
	});

	test('does not redundantly reapply when actual quality already matches', () => {
		const player = createPlayer({actualQuality: 'hd720'});
		player.dataset.defaultQuality = 'hd720';
		playerQuality.call(createContext(player), 'hd720');
		expect(player.calls).toEqual([]);
	});

	test('applies when the desired quality changed', () => {
		const player = createPlayer({actualQuality: 'hd720'});
		player.dataset.defaultQuality = 'hd720';
		playerQuality.call(createContext(player), 'hd1080');
		expect(player.calls).toContainEqual(['quality', 'hd1080']);
	});

	test('falls back to the dataset guard without crashing when getPlaybackQuality is unavailable', () => {
		const player = createPlayer({withGetPlaybackQuality: false});
		player.dataset.defaultQuality = 'hd720';
		expect(() => playerQuality.call(createContext(player), 'hd720')).not.toThrow();
		expect(player.calls).toEqual([]);
	});

	test('does nothing when quality is disabled', () => {
		const player = createPlayer();
		playerQuality.call(createContext(player), 'disabled');
		expect(player.calls).toEqual([]);
	});

	test('timeupdate re-checks quality on video src change even after navigation', () => {
		const functionsSource = fs.readFileSync(
			path.join(__dirname, '../../js&css/web-accessible/functions.js'),
			'utf8'
		);
		const branchStart = functionsSource.indexOf('ImprovedTube.video_src !== this.src');
		const branchEnd = functionsSource.indexOf('latestVideoDuration !== this.duration', branchStart);
		expect(branchStart).not.toBe(-1);
		expect(branchEnd).not.toBe(-1);
		const branch = functionsSource.slice(branchStart, branchEnd);
		// playerQuality() must run on src change, outside the
		// initialVideoUpdateDone gate (set by videoPageUpdate() on navigate,
		// which previously suppressed the quality re-check entirely)
		expect(branch).toContain('ImprovedTube.playerQuality();');
		expect(branch.indexOf('ImprovedTube.playerQuality();')).toBeLessThan(
			branch.indexOf('if (ImprovedTube.initialVideoUpdateDone')
		);
	});
});
