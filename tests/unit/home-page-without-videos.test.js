// Home page "without videos" must hide both home grid markup variants (#4573)

'use strict';

const fs = require('fs');
const path = require('path');

const CSS_SRC = path.join(__dirname, '../../js&css/extension/www.youtube.com/general/general.css');
const SCOPE = "html[it-pathname='/'][it-youtube-home-page='hidecontent']";

describe('Home page without videos (hidecontent)', () => {
	let rule;

	beforeAll(() => {
		const css = fs.readFileSync(CSS_SRC, 'utf8');
		const match = css.match(/([^{}]*\[it-youtube-home-page='hidecontent'\][^{}]*)\{([^}]*)\}/);

		if (!match) {
			throw new Error('hidecontent rule not found');
		}

		rule = {
			selectors: match[1].split(',').map(selector => selector.trim()),
			declarations: match[2].trim()
		};
	});

	test.each([
		'div #content',
		'ytd-rich-item-renderer',
		'ytd-rich-section-renderer'
	])('hides %s, scoped to the home page', (target) => {
		expect(rule.selectors).toContain(SCOPE + ' ' + target);
	});

	test('every selector is scoped to the home page', () => {
		rule.selectors.forEach(selector => expect(selector.startsWith(SCOPE + ' ')).toBe(true));
	});

	test('uses display: none !important', () => {
		expect(rule.declarations).toBe('display: none !important;');
	});
});
