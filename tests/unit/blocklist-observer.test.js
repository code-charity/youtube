const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/blocklist.js'), 'utf8');

function thumbnail(id, channel) {
	const card = {
		classList: new Set(),
		data: {content: {lockupViewModel: {contentId: id, canonicalBaseUrl: channel}}}
	};
	card.classList.remove = card.classList.delete;
	return {
		href: '/watch?v=' + id,
		classList: {contains: name => name === 'ytLockupViewModelContentImage'},
		closest: selector => selector === 'ytd-rich-item-renderer' ? card : null,
		parentNode: card
	};
}

describe('blocklist thumbnail updates', () => {
	const legacy = {href: '/watch?v=aaaaaaaaaaa', classList: {contains: () => false}};
	let notify;

	beforeEach(() => {
		const ImprovedTube = {
			storage: {blocklist: {videos: {vvvvvvvvvvv: true}, channels: {muted: true}}},
			regex: {video_id: /[?&]v=([^&?]{11})/, channel: /\/@(?<name>[^/]+)/}
		};
		vm.runInNewContext(source, {
			ImprovedTube,
			MutationObserver: class {
				constructor(callback) { notify = callback; }
			}
		});
	});

	test.each([
		['unknown layout', {...legacy, parentNode: {className: 'unknown'}}],
		['detached thumbnail', {...legacy, parentNode: null}],
		['detached wrapper', {...legacy, parentNode: {className: 'ytd-compact-video-renderer', parentNode: null}}],
		['missing channel', thumbnail('aaaaaaaaaaa')],
		['inactive thumbnail', thumbnail('')]
	])('%s does not stop updates to later cards', (_, first) => {
		const video = thumbnail('vvvvvvvvvvv', '/@other');
		const channel = thumbnail('mmmmmmmmmmm', '/@muted');
		notify([first, video, channel].map(target => ({target})));

		expect(video.parentNode.classList.has('it-blocklisted-video')).toBe(true);
		expect(channel.parentNode.classList.has('it-blocklisted-channel')).toBe(true);
	});

	test('clears both marks on inactive and reused cards in one batch', () => {
		const inactive = thumbnail('');
		const reused = thumbnail('aaaaaaaaaaa', '/@other');
		for (const card of [inactive, reused]) {
			card.parentNode.classList.add('it-blocklisted-video');
			card.parentNode.classList.add('it-blocklisted-channel');
		}

		notify([{target: inactive}, {target: reused}]);

		expect(inactive.parentNode.classList.size).toBe(0);
		expect(reused.parentNode.classList.size).toBe(0);
	});
});
