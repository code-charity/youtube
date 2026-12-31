const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');

describe('Hide mixes, playlists and podcasts (#4603)', () => {
	const css = read('js&css/extension/www.youtube.com/general/general.css');
	const selectors = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}')
		.find(rule => rule.includes('it-hide-mixes'))
		.split('{')[0].trim().split(/,\n/);
	const mix = ':has([class*="content-id-RD"] yt-collection-thumbnail-view-model)';
	const playlist = ':has([class*="content-id-"]:not([class*="content-id-RD"]) yt-collection-thumbnail-view-model)';

	test.each([
		['hide_mixes', 'Hide mixes on Home and in related videos'],
		['hide_playlists_podcasts', 'Hide playlists and podcasts on Home and in related videos']
	])('%s is an opt-in switch', (key, message) => {
		const section = {};
		vm.runInNewContext(read('menu/skeleton-parts/general.js'), { extension: { skeleton: { main: { layers: { section } } } } });
		const setting = section.general.on.click.section_1[key];
		expect(setting.component).toBe('switch');
		expect(setting.value).toBeFalsy();
		expect(JSON.parse(read('_locales/en/messages.json'))[setting.text].message).toBe(message);
	});

	test('each switch hides only its own cards, on Home and next to the player', () => {
		expect(selectors).toEqual([
			`html[it-pathname='/'][it-hide-mixes="true"] ytd-rich-item-renderer${mix}`,
			`html[it-hide-mixes="true"] ytd-watch-next-secondary-results-renderer yt-lockup-view-model${mix}`,
			`html[it-pathname='/'][it-hide-playlists-podcasts="true"] ytd-rich-item-renderer${playlist}`,
			`html[it-hide-playlists-podcasts="true"] ytd-watch-next-secondary-results-renderer yt-lockup-view-model${playlist}`
		]);
	});
});
