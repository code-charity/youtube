// Test for Issue #4616: Hide right panel sidebar + Ask (Gemini AI) icon
// The watch page right sidebar (new layout) has a chip bar (#chips) holding
// Related/Comments/Description and the Gemini "Ask" entry. "Hide sidebar" must
// hide the whole right panel (including that chip bar) and "Ask" must be
// hideable on its own, without hiding the rest of the sidebar.

const fs = require('fs');
const path = require('path');

describe('Hide right sidebar + Ask (Gemini AI) icon (#4616)', () => {
	let sidebarCss;
	let detailsCss;
	let appearanceSkeleton;

	beforeAll(() => {
		sidebarCss = fs.readFileSync(path.join(__dirname, '../../js&css/extension/www.youtube.com/appearance/sidebar/sidebar.css'), 'utf8');
		detailsCss = fs.readFileSync(path.join(__dirname, '../../js&css/extension/www.youtube.com/appearance/details/details.css'), 'utf8');
		appearanceSkeleton = fs.readFileSync(path.join(__dirname, '../../menu/skeleton-parts/appearance.js'), 'utf8');
	});

	test('hides the sidebar chip bar of the new right panel when the sidebar is hidden', () => {
		expect(sidebarCss).toContain("html[it-hide-sidebar='true'] div#secondary #chips");
		// the whole right column is still hidden as well
		expect(sidebarCss).toContain("html[it-hide-sidebar='true'] #related");
	});

	test('hides the Ask (Gemini AI) entry inside the sidebar chip bar', () => {
		expect(detailsCss).toMatch(/html\[it-hide-ask-button='hidden'\] #secondary #chips :is\([^)]*\):has\(svg path\[d\^="M480-80q0-83-31\.5"\]\)/);
		// language independent fallback for the chip label
		expect(detailsCss).toMatch(/html\[it-hide-ask-button='hidden'\] #secondary #chips[\s\S]*?\[aria-label="Ask" i\]/);
	});

	test('keeps the "icons only" mode working for the sidebar Ask chip', () => {
		expect(detailsCss).toMatch(/html\[it-hide-ask-button='icons_only'\] #secondary #chips[\s\S]*?yt-formatted-string/);
	});

	test('hides the Ask panel and the other Ask surfaces too', () => {
		expect(detailsCss).toContain('ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"]');
		expect(detailsCss).toContain('yt-video-description-youchat-section-view-model');
		expect(detailsCss).toContain('yt-searchbox [client-ve-type="307188"]');
	});

	test('exposes both options in the appearance menu', () => {
		expect(appearanceSkeleton).toContain('hide_sidebar:');
		expect(appearanceSkeleton).toContain('hide_ask_button:');
	});
});
