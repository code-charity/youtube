const fs = require('fs');
const path = require('path');

describe('Hide author avatars in live chat option (#4542)', () => {
	let sidebarCss;
	let appearanceMenu;
	let enMessages;

	beforeAll(() => {
		sidebarCss = fs.readFileSync(path.join(__dirname, '../../js&css/extension/www.youtube.com/appearance/sidebar/sidebar.css'), 'utf8');
		appearanceMenu = fs.readFileSync(path.join(__dirname, '../../menu/skeleton-parts/appearance.js'), 'utf8');
		enMessages = JSON.parse(fs.readFileSync(path.join(__dirname, '../../_locales/en/messages.json'), 'utf8'));
	});

	test('adds a switch to the sidebar section, next to the live chat option', () => {
		const sidebarSection = appearanceMenu.indexOf('extension.skeleton.main.layers.section.appearance.on.click.sidebar');
		const livechatOption = appearanceMenu.indexOf('livechat: {', sidebarSection);
		const option = appearanceMenu.indexOf('hide_livechat_author_avatars: {');

		expect(sidebarSection).toBeGreaterThan(-1);
		expect(option).toBeGreaterThan(livechatOption);
		expect(appearanceMenu).toContain("text: 'hide_livechat_author_avatars'");
	});

	test('localizes the switch label', () => {
		expect(enMessages.hide_livechat_author_avatars.message).toBe('Hide author avatars in live chat');
	});

	test('hides the avatars of chat messages, Super Chats and memberships', () => {
		[
			'yt-live-chat-text-message-renderer',
			'yt-live-chat-paid-message-renderer',
			'yt-live-chat-paid-sticker-renderer',
			'yt-live-chat-membership-item-renderer'
		].forEach((renderer) => {
			expect(sidebarCss).toContain(`html[it-hide-livechat-author-avatars='true'] ${renderer}:not([author-type='owner']) #author-photo`);
		});
	});

	test('keeps the channel owner\'s avatar visible', () => {
		const rules = sidebarCss.split('\n').filter((line) => line.includes('it-hide-livechat-author-avatars') && line.includes('message-renderer'));

		expect(rules.length).toBeGreaterThan(0);
		rules.filter((line) => !line.includes('ticker')).forEach((line) => {
			expect(line).toContain(":not([author-type='owner'])");
		});
	});

	test('leaves the comments option unchanged', () => {
		expect(sidebarCss).not.toContain("it-hide-author-avatars='true'");
	});
});
