const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '../..');

// Returns the source from startMarker up to endMarker (included when keepEnd).
function sliceSource (file, startMarker, endMarker, keepEnd) {
	const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
	const start = source.indexOf(startMarker);
	const end = start < 0 ? -1 : source.indexOf(endMarker, start + startMarker.length);

	if (start < 0 || end < 0) {
		throw new Error('Could not find "' + startMarker + '" in ' + file);
	}

	return source.slice(start, keepEnd ? end + endMarker.length : end);
}

// The real ImprovedTube object (with its regex table) from core.js and the
// real channelDefaultTab from channel.js.
function loadChannelDefaultTab (option) {
	const context = {};

	vm.createContext(context);
	vm.runInContext(sliceSource('js&css/web-accessible/core.js', 'var ImprovedTube = {', '\n};', true), context);
	vm.runInContext(sliceSource(
		'js&css/web-accessible/www.youtube.com/channel.js',
		'ImprovedTube.channelDefaultTab = function',
		'/*----'
	), context);

	const ImprovedTube = vm.runInContext('ImprovedTube', context);

	if (typeof ImprovedTube.channelDefaultTab !== 'function') {
		throw new Error('ImprovedTube.channelDefaultTab was not loaded');
	}

	ImprovedTube.storage = {channel_default_tab: option};

	return ImprovedTube;
}

// Minimal stand-in for an <a> element: href and pathname behave
// like HTMLAnchorElement's: an anchor without a usable href has pathname '',
// and setting pathname keeps the query string and hash.
class FakeAnchor {
	constructor (href, parentId = 'container') {
		this.rawHref = href;
		this.parentNode = {id: parentId};
		this.clickListeners = 0;
	}

	url () {
		try {
			return new URL(this.rawHref);
		} catch (error) {
			return null;
		}
	}

	get href () {
		const url = this.url();
		return url ? url.href : this.rawHref;
	}

	set href (value) {
		this.rawHref = String(value);
	}

	get pathname () {
		const url = this.url();
		return url ? url.pathname : '';
	}

	set pathname (value) {
		const url = this.url();

		if (url) {
			url.pathname = value;
			this.rawHref = url.href;
		}
	}

	addEventListener (type) {
		if (type === 'click') {
			this.clickListeners++;
		}
	}
}

function run (option, href, parentId) {
	const ImprovedTube = loadChannelDefaultTab(option);
	const a = new FakeAnchor(href, parentId);

	ImprovedTube.channelDefaultTab(a);

	return a;
}

const YT = 'https://www.youtube.com';
const OPTIONS = ['/about', '/videos', '/shorts', '/playlists', '/community', '/channels', '/posts', '/streams', '/releases'];
const HOME_SUFFIXES = ['', '/', '/featured', '/featured/'];
const TAB_SUFFIXES = ['/videos', '/shorts', '/streams', '/playlists', '/community', '/posts', '/about', '/channels', '/releases', '/live', '/search', '/videos/', '/shorts/'];

describe('Default channel tab (ImprovedTube.channelDefaultTab)', () => {
	describe('rewrites channel home page links', () => {
		test.each([
			['/@SomeChannel', '/@SomeChannel/videos'],
			['/@SomeChannel/', '/@SomeChannel/videos'],
			['/@SomeChannel/featured', '/@SomeChannel/videos'],
			['/@SomeChannel/featured/', '/@SomeChannel/videos'],
			['/@some.channel-1_x', '/@some.channel-1_x/videos'],
			['/@%E6%97%A5%E6%9C%AC', '/@%E6%97%A5%E6%9C%AC/videos'],
			['/channel/UCabc123', '/channel/UCabc123/videos'],
			['/channel/UCabc123/featured', '/channel/UCabc123/videos'],
			['/c/SomeChannel', '/c/SomeChannel/videos'],
			['/user/SomeChannel/', '/user/SomeChannel/videos']
		])('%s -> %s', (from, to) => {
			const a = run('/videos', YT + from);

			expect(a.href).toBe(YT + to);
			expect(a.clickListeners).toBe(1);
		});

		test('keeps the query string and hash after the tab', () => {
			expect(run('/videos', YT + '/@SomeChannel?si=abc').href).toBe(YT + '/@SomeChannel/videos?si=abc');
			expect(run('/videos', YT + '/@SomeChannel/featured?si=abc#top').href).toBe(YT + '/@SomeChannel/videos?si=abc#top');
			expect(run('/playlists', YT + '/channel/UCabc123/?feature=shared').href).toBe(YT + '/channel/UCabc123/playlists?feature=shared');
		});

		test('works on other YouTube hosts', () => {
			expect(run('/videos', 'https://m.youtube.com/@SomeChannel').href).toBe('https://m.youtube.com/@SomeChannel/videos');
		});

		test('is applied only once when called again after the href changes', () => {
			const ImprovedTube = loadChannelDefaultTab('/streams');
			const a = new FakeAnchor(YT + '/@SomeChannel?si=abc');

			ImprovedTube.channelDefaultTab(a);
			ImprovedTube.channelDefaultTab(a);

			expect(a.href).toBe(YT + '/@SomeChannel/streams?si=abc');
			expect(a.clickListeners).toBe(1);
		});
	});

	describe('leaves links to other channel tabs alone', () => {
		test.each([
			['/@SomeChannel/shorts'],
			['/@SomeChannel/community'],
			['/@SomeChannel/streams'],
			['/@SomeChannel/playlists'],
			['/@SomeChannel/shorts?si=abc'],
			['/@SomeChannel/about#links'],
			['/@abc/shorts'],
			['/@magic/playlists'],
			['/channel/UCabc123/streams']
		])('%s', (href) => {
			const a = run('/videos', YT + href);

			expect(a.href).toBe(YT + href);
			expect(a.clickListeners).toBe(0);
		});

		test('a link to the Videos tab is not changed when the option is Playlists', () => {
			expect(run('/playlists', YT + '/@SomeChannel/videos').href).toBe(YT + '/@SomeChannel/videos');
		});

		test('every tab x every option: only the home page gets the option', () => {
			const results = [];

			for (const option of OPTIONS) {
				for (const suffix of HOME_SUFFIXES) {
					results.push([option, suffix, run(option, YT + '/@Name' + suffix).href]);
				}
				for (const suffix of TAB_SUFFIXES) {
					results.push([option, suffix, run(option, YT + '/@Name' + suffix).href]);
				}
			}

			const expected = results.map(([option, suffix]) => [
				option,
				suffix,
				YT + '/@Name' + (HOME_SUFFIXES.includes(suffix) ? option : suffix)
			]);

			expect(results).toEqual(expected);
		});
	});

	describe('leaves links that are not channel pages alone', () => {
		test.each([
			[YT + '/'],
			[YT + '/@'],
			[YT + '/@/videos'],
			[YT + '/watch?v=dQw4w9WgXcQ'],
			[YT + '/watch?v=dQw4w9WgXcQ&lc=@SomeChannel'],
			[YT + '/shorts/dQw4w9WgXcQ'],
			[YT + '/playlist?list=PLabc'],
			[YT + '/results?search_query=@SomeChannel'],
			[YT + '/hashtag/music'],
			[YT + '/hashtag/magic/shorts'],
			[YT + '/source/dQw4w9WgXcc/shorts'],
			[YT + '/feed/channels'],
			['https://www.youtube.com/redirect?q=https%3A%2F%2Fexample.com%2F%40someone'],
			['javascript:void(0)']
		])('%s', (href) => {
			const a = run('/videos', href);

			expect(a.href).toBe(new FakeAnchor(href).href);
			expect(a.clickListeners).toBe(0);
		});

		test('an anchor without an href does not throw', () => {
			const a = new FakeAnchor('');

			expect(() => loadChannelDefaultTab('/videos').channelDefaultTab(a)).not.toThrow();
			expect(a.href).toBe('');
		});
	});

	describe('existing guards', () => {
		test.each([[undefined], [''], ['/']])('option %p does nothing', (option) => {
			expect(run(option, YT + '/@SomeChannel').href).toBe(YT + '/@SomeChannel');
		});

		test('does nothing inside the comment editor', () => {
			expect(run('/videos', YT + '/@SomeChannel', 'contenteditable-root').href).toBe(YT + '/@SomeChannel');
		});

		test('does nothing without an anchor', () => {
			const ImprovedTube = loadChannelDefaultTab('/videos');

			expect(() => ImprovedTube.channelDefaultTab(null)).not.toThrow();
		});
	});
});
