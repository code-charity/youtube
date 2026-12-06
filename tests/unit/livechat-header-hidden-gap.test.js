// Test for Issue #2074: blank band above the live chat when the header is
// hidden in theatre mode. YouTube pins the fixed chat with
// `top: var(--ytd-masthead-height-accounting-for-hidden)`; hiding the header
// with a transform does not change that variable, so the chat stays offset.

const fs = require('fs');
const path = require('path');

describe('Hidden header + theatre live chat gap (#2074)', () => {
	let sidebarCssContent;

	beforeAll(() => {
		const filePath = path.join(__dirname, '../../js&css/extension/www.youtube.com/appearance/sidebar/sidebar.css');
		sidebarCssContent = fs.readFileSync(filePath, 'utf8');
	});

	test('should pull the fixed live chat to the top when the header is hidden', () => {
		expect(sidebarCssContent).toContain(
			"html[it-header-position='hidden'] ytd-watch-flexy[fixed-panels] #chat.ytd-watch-flexy"
		);
	});

	test('should also cover the hide-header-only-on-video-pages variant', () => {
		expect(sidebarCssContent).toContain(
			"html[data-page-type='video'][it-header-position='hidden_on_video_page'] ytd-watch-flexy[fixed-panels] #chat.ytd-watch-flexy"
		);
	});

	test('should reset the chat top to 0 instead of the masthead-height offset', () => {
		// The whole point of the fix: the chat's fixed `top` must be 0, not the
		// 56px masthead-height variable YouTube otherwise reserves.
		expect(sidebarCssContent).toMatch(
			/html\[data-page-type='video'\]\[it-header-position='hidden_on_video_page'\] ytd-watch-learning-journey\[fixed-panels\] #chat\.ytd-watch-learning-journey\s*\{\s*top:\s*0\s*!important;\s*\}/
		);
	});

	test('should also cover the learning-journey watch layout variant', () => {
		expect(sidebarCssContent).toContain(
			"html[it-header-position='hidden'] ytd-watch-learning-journey[fixed-panels] #chat.ytd-watch-learning-journey"
		);
	});
});