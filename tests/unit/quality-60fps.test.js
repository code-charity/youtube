const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(
	path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js'),
	'utf8'
);

const LABELS_60FPS = ['2160p60', '1440p60', '1080p60', '720p60', '480p'];
const LABELS_30FPS = ['2160p', '1440p', '1080p', '720p', '480p'];
const LEVELS = ['hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'auto'];

function setup ({storage, labels, search = '?v=abc', fullscreen = false}) {
	const start = source.indexOf('ImprovedTube.defaultQuality = function');
	const end = source.indexOf('BATTERY FEATURES;', start);
	if (start < 0 || end < 0) throw new Error('Quality source was not found');

	const player = {
		dataset: {},
		getAvailableQualityLevels: () => LEVELS,
		getAvailableQualityData: () => labels?.map((qualityLabel, i) => ({qualityLabel, quality: LEVELS[i]})),
		setPlaybackQualityRange: jest.fn(),
		setPlaybackQuality: jest.fn()
	};
	const context = {
		ImprovedTube: {storage, elements: {player}},
		URLSearchParams,
		console,
		location: {search},
		document: {fullscreenElement: fullscreen ? {} : null, querySelector: () => null},
		setTimeout: callback => callback()
	};
	vm.createContext(context);
	vm.runInContext(source.slice(start, source.lastIndexOf('/*---', end)), context);
	return {ImprovedTube: context.ImprovedTube, player};
}

function appliedQuality (options, explicitQuality) {
	const {ImprovedTube, player} = setup(options);
	ImprovedTube.playerQuality(explicitQuality);
	return player.setPlaybackQuality.mock.calls.at(-1)?.[0];
}

describe('Quality for 60fps videos', () => {
	const storage = {player_quality: 'hd2160', player_quality_60fps: 'hd1440'};

	test('applies to 60fps, 50fps and HDR videos', () => {
		expect(appliedQuality({storage, labels: LABELS_60FPS})).toBe('hd1440');
		expect(appliedQuality({storage, labels: ['2160p50', '480p']})).toBe('hd1440');
		expect(appliedQuality({storage, labels: ['2160p60 HDR', '480p']})).toBe('hd1440');
	});

	test('leaves other videos on the regular quality', () => {
		expect(appliedQuality({storage, labels: LABELS_30FPS})).toBe('hd2160');
		expect(appliedQuality({storage, labels: undefined})).toBe('hd2160');
	});

	test('changes nothing while it is unset or disabled', () => {
		expect(appliedQuality({storage: {player_quality: 'hd2160'}, labels: LABELS_60FPS})).toBe('hd2160');
		expect(appliedQuality({
			storage: {player_quality: 'hd2160', player_quality_60fps: 'disabled'}, labels: LABELS_60FPS
		})).toBe('hd2160');
	});

	test('works without a regular quality', () => {
		expect(appliedQuality({storage: {player_quality_60fps: 'hd1440'}, labels: LABELS_60FPS})).toBe('hd1440');
	});

	test('is released once on the next regular video when there is no regular quality', () => {
		const {ImprovedTube, player} = setup({storage: {player_quality_60fps: 'hd720'}, labels: LABELS_60FPS});
		ImprovedTube.playerQuality();
		expect(player.setPlaybackQuality).toHaveBeenLastCalledWith('hd720');

		delete player.dataset.defaultQuality;
		player.getAvailableQualityData = () => LABELS_30FPS.map(qualityLabel => ({qualityLabel}));
		ImprovedTube.playerQuality();
		ImprovedTube.playerQuality();
		expect(player.setPlaybackQuality.mock.calls).toEqual([['hd720'], ['auto']]);
	});

	test('does not override a quality chosen by a shortcut or the playlist setting', () => {
		expect(appliedQuality({storage, labels: LABELS_60FPS}, 'hd720')).toBe('hd720');
		expect(appliedQuality({
			storage: {...storage, player_quality_playlist: 'hd1080'}, labels: LABELS_60FPS, search: '?v=abc&list=PL1'
		})).toBe('hd1080');
	});

	test('is kept when leaving fullscreen, while fullscreen uses its own quality', () => {
		const withFullscreen = {...storage, full_screen_quality: 'hd1080'};
		for (const [fullscreen, expected] of [[true, 'hd1080'], [false, 'hd1440']]) {
			const {ImprovedTube, player} = setup({storage: withFullscreen, labels: LABELS_60FPS, fullscreen});
			ImprovedTube.playerQualityFullScreen();
			expect(player.setPlaybackQuality).toHaveBeenLastCalledWith(expected);
		}
	});
});
