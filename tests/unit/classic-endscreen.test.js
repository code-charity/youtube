// Issue #4606: bring back the end screen with up to 12 suggestions instead of 3

const fs = require('fs');
const path = require('path');

const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');

describe('Classic end screen (#4606)', () => {
	const css = read('js&css/extension/www.youtube.com/appearance/player/player.css').replace(/\/\*[\s\S]*?\*\//g, '');
	const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
		.map(([, selector, body]) => ({ selector: selector.trim(), body: body.trim() }))
		.filter(rule => rule.selector.includes('it-player-classic-endscreen'));

	test('is a switch in the menu with an English label', () => {
		expect(read('menu/skeleton-parts/appearance.js')).toMatch(/player_classic_endscreen:\s*{\s*component:\s*"switch",\s*text:\s*"classicEndscreen"/);
		expect(JSON.parse(read('_locales/en/messages.json')).classicEndscreen.message).toBeTruthy();
	});

	test('shows the old video wall and hides the new grid', () => {
		expect(rules).toHaveLength(2);
		expect(rules[0].selector).toMatch(/ \.videowall-endscreen:not.*:has\(\.ytp-videowall-still\)$/);
		expect(rules[0].body).toBe('display: block !important;');
		expect(rules[1].selector).toMatch(/ \.ytp-fullscreen-grid$/);
		expect(rules[1].body).toBe('display: none !important;');
	});

	test('only applies to ended videos whose wall is filled, open and not counting down', () => {
		for (const { selector } of rules) {
			expect(selector).toContain('.ended-mode');
			expect(selector).toContain('.ytp-videowall-still');
			expect(selector).toContain(":not([style*='display: none'])");
			expect(selector).toContain(':not(.ytp-endscreen-takeover)');
		}
	});

	test('"Hide endcards" takes precedence', () => {
		for (const { selector } of rules) {
			expect(selector).toContain(":not([it-player-hide-endscreen='true'])");
		}
	});
});
