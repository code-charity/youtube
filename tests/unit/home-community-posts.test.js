const fs = require('fs');
const path = require('path');
const vm = require('vm');

test('General offers an opt-in switch for community posts on Home', () => {
	const section = {};
	const menu = fs.readFileSync(path.join(__dirname, '../../menu/skeleton-parts/general.js'), 'utf8');
	vm.runInNewContext(menu, { extension: { skeleton: { main: { layers: { section } } } } });
	const setting = section.general.on.click.section_1.hide_community_posts_home;
	expect(setting.component).toBe('switch');
	expect(setting.value).toBeFalsy();
	expect(require('../../_locales/en/messages.json')[setting.text].message).toBe('Hide community posts on Home');
});

test('only the enabled Home filter hides post cards and shelves', () => {
	const css = fs.readFileSync(path.join(__dirname, '../../js&css/extension/www.youtube.com/general/general.css'), 'utf8');
	const rules = css.split('}').find(rule => rule.includes('it-hide-community-posts-home'));
	expect(rules).toContain(
		'html[it-pathname=\'/\'][it-hide-community-posts-home="true"] :is(ytd-rich-item-renderer, ytd-rich-section-renderer):has(ytd-post-renderer, ytd-shared-post-renderer, ytd-backstage-post-thread-renderer)'
	);
	expect(rules).toContain('display: none !important');
});
