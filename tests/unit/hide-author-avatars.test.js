// Tests for issue #4542: hide author avatars in comments, except the video
// uploader's avatar, and in live chat.

const fs = require('fs');
const path = require('path');

describe('Hide author avatars (#4542)', () => {
	let appearanceJs;
	let messages;
	let commentsJs;
	let commentsCss;

	beforeAll(() => {
		appearanceJs = fs.readFileSync(
			path.join(__dirname, '../../menu/skeleton-parts/appearance.js'),
			'utf8'
		);
		messages = JSON.parse(fs.readFileSync(
			path.join(__dirname, '../../_locales/en/messages.json'),
			'utf8'
		));
		commentsJs = fs.readFileSync(
			path.join(__dirname, '../../js&css/extension/www.youtube.com/appearance/comments/comments.js'),
			'utf8'
		);
		commentsCss = fs.readFileSync(
			path.join(__dirname, '../../js&css/extension/www.youtube.com/appearance/comments/comments.css'),
			'utf8'
		);
	});

	test('should offer showing the video uploader avatar next to hiding author avatars', () => {
		const hideAvatars = appearanceJs.indexOf('hide_author_avatars: {');
		const exceptCreator = appearanceJs.indexOf('hide_author_avatars_except_creator: {');

		expect(hideAvatars).toBeGreaterThan(-1);
		expect(exceptCreator).toBeGreaterThan(hideAvatars);
		expect(appearanceJs).toMatch(/hide_author_avatars_except_creator:\s*\{[^}]*component:\s*"switch"[^}]*text:\s*'hideAuthorAvatarsExceptCreator'/);
		expect(messages.hideAuthorAvatarsExceptCreator).toBeDefined();
		expect(messages.hideAuthorAvatarsExceptCreator.message).toMatch(/uploader/i);
	});

	test('should offer hiding author avatars in live chat next to the live chat option', () => {
		const livechat = appearanceJs.indexOf('livechat: {');
		const liveChatAvatars = appearanceJs.indexOf('hide_author_avatars_live_chat: {');

		expect(livechat).toBeGreaterThan(-1);
		expect(liveChatAvatars).toBeGreaterThan(livechat);
		expect(appearanceJs).toMatch(/hide_author_avatars_live_chat:\s*\{[^}]*component:\s*"switch"[^}]*text:\s*'hideAuthorAvatarsLiveChat'/);
		expect(messages.hideAuthorAvatarsLiveChat).toBeDefined();
		expect(messages.hideAuthorAvatarsLiveChat.message).toMatch(/live chat/i);
	});

	test('should keep hiding comment avatars with CSS and restore only the uploader avatar', () => {
		expect(commentsCss).toMatch(/html\[it-hide-author-avatars='true'\] ytd-comments #author-thumbnail/);
		expect(commentsCss).toMatch(/html\[it-hide-author-avatars='true'\] ytd-comments #creator-thumbnail/);
		expect(commentsCss).toMatch(/html\[it-hide-author-avatars='true'\] ytd-comments #hearted-thumbnail/);
		expect(commentsJs).toContain('extension.features.hideAuthorAvatarsExceptCreator');
		expect(commentsJs).toMatch(/hide_author_avatars/);
		expect(commentsJs).toMatch(/hide_author_avatars_except_creator/);
		expect(commentsJs).toMatch(/YTD-AUTHOR-COMMENT-BADGE-RENDERER/);
		expect(commentsJs).toMatch(/author-comment-badge/);
		expect(commentsJs).toMatch(/creator/);
		expect(commentsJs).toMatch(/channel owner/);
		expect(commentsJs).toMatch(/setProperty\('display', 'block', 'important'\)/);
	});

	test('should hide live chat avatars with JS inside message renderers', () => {
		expect(commentsJs).toContain('extension.features.hideAuthorAvatarsLiveChat');
		expect(commentsJs).toMatch(/hide_author_avatars_live_chat/);
		expect(commentsJs).toMatch(/YT-LIVE-CHAT-TEXT-MESSAGE-RENDERER/);
		expect(commentsJs).toMatch(/YT-LIVE-CHAT-PAID-MESSAGE-RENDERER/);
		expect(commentsJs).toMatch(/YT-LIVE-CHAT-MEMBERSHIP-ITEM-RENDERER/);
		expect(commentsJs).toMatch(/#author-photo/);
		expect(commentsJs).toMatch(/setProperty\('display', 'none', 'important'\)/);
	});

	test('should run both avatar features when comments initialize', () => {
		expect(commentsJs).toMatch(/extension\.features\.hideAuthorAvatarsExceptCreator\(\)/);
		expect(commentsJs).toMatch(/extension\.features\.hideAuthorAvatarsLiveChat\(\)/);
	});
});
