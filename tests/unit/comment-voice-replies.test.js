// Test for Issue #4200: Allow playing Comment Voice Replies

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '../..', ...parts), 'utf8');

class FakeElement {
	constructor(tagName = 'div') {
		this.tagName = tagName.toUpperCase();
		this.nodeName = this.tagName;
		this.nodeType = 1;
		this.className = '';
		this.id = '';
		this.children = [];
		this.parentNode = null;
		this.parentElement = null;
		this.attributes = {};
		this.listeners = {};
		this.style = {};
		this.dataset = {};
		this._textContent = '';
		this.src = '';
		this.paused = true;
		this.played = false;
	}

	get textContent() {
		return this._textContent + this.children.map((child) => child.textContent).join('');
	}

	set textContent(value) {
		this._textContent = String(value);
	}

	setAttribute(name, value) {
		this.attributes[name] = String(value);
		if (name === 'src') this.src = String(value);
	}

	getAttribute(name) {
		if (name === 'src' && this.src) return this.src;
		return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
	}

	hasAttribute(name) {
		return Object.prototype.hasOwnProperty.call(this.attributes, name);
	}

	removeAttribute(name) {
		delete this.attributes[name];
		if (name === 'src') this.src = '';
	}

	appendChild(child) {
		if (child.parentNode) child.parentNode.removeChild(child);
		this.children.push(child);
		child.parentNode = this;
		child.parentElement = this;
		return child;
	}

	removeChild(child) {
		this.children = this.children.filter((node) => node !== child);
		child.parentNode = null;
		child.parentElement = null;
		return child;
	}

	insertBefore(child, reference) {
		this.appendChild(child);
		return child;
	}

	addEventListener(type, listener) {
		(this.listeners[type] = this.listeners[type] || []).push(listener);
	}

	click() {
		(this.listeners.click || []).forEach((listener) => listener({ preventDefault() {}, stopPropagation() {} }));
	}

	play() {
		this.played = true;
		this.paused = false;
	}

	pause() {
		this.paused = true;
	}

	querySelector(selector) {
		return this.querySelectorAll(selector)[0] || null;
	}

	querySelectorAll(selector) {
		const wanted = selector.split(',').map((value) => value.trim());
		const results = [];

		const matches = (node) => wanted.some((part) => {
			if (part === 'audio[src]') return node.tagName === 'AUDIO' && (node.hasAttribute('src') || !!node.src);
			if (part === 'source[src]') return node.tagName === 'SOURCE' && node.hasAttribute('src');
			if (part.startsWith('[')) return node.hasAttribute(part.slice(1, -1));
			if (part.startsWith('.')) return (node.className || '').split(/\s+/).includes(part.slice(1));
			return node.tagName.toLowerCase() === part.toLowerCase();
		});

		const walk = (node) => {
			node.children.forEach((child) => {
				if (matches(child)) results.push(child);
				walk(child);
			});
		};

		walk(this);
		return results;
	}
}

function loadCommentsFeature(storage = {}) {
	const documentElement = new FakeElement('html');
	const scriptData = new FakeElement('script');
	documentElement.appendChild(scriptData);

	const document = {
		documentElement,
		body: documentElement,
		createElement: (tagName) => new FakeElement(tagName),
		querySelector: (selector) => documentElement.querySelector(selector),
		querySelectorAll: (selector) => documentElement.querySelectorAll(selector)
	};

	const extension = {
		storage: {
			data: storage,
			get: (key) => storage[key]
		},
		functions: {},
		features: {}
	};

	const context = {
		document,
		window: { addEventListener() {}, removeEventListener() {} },
		extension,
		console,
		setTimeout,
		MutationObserver: function () {
			return { observe() {}, disconnect() {} };
		},
		Event: function () {}
	};

	vm.runInNewContext(
		read('js&css', 'extension', 'www.youtube.com', 'appearance', 'comments', 'comments.js'),
		context
	);

	return { extension, document, documentElement };
}

describe('Comment voice replies (#4200)', () => {
	test('offers the option in the comments menu, off by default', () => {
		const menu = read('menu', 'skeleton-parts', 'appearance.js');
		expect(menu).toMatch(/play_voice_replies:\s*\{\s*component: "switch",\s*text: "playVoiceReplies",\s*value: false/);
	});

	test('has an English label', () => {
		const messages = JSON.parse(read('_locales', 'en', 'messages.json'));
		expect(messages.playVoiceReplies.message.toLowerCase()).toContain('voice replies');
	});

	test('replaces the unsupported text with a play button and audio element', () => {
		const { extension } = loadCommentsFeature({ play_voice_replies: true });
		const container = new FakeElement('voice-reply-container-view-model');
		const text = new FakeElement('yt-attributed-string');
		text.textContent = 'Voice reply is not supported';
		container.appendChild(text);
		container.setAttribute('data-voice-reply-url', 'https://www.youtube.com/voice-reply.m4a');

		extension.functions.enhanceVoiceReply(container);

		expect(container.querySelector('.it-voice-reply-play-button')).not.toBeNull();
		expect(container.querySelector('.it-voice-reply-audio')).not.toBeNull();
		expect(container.textContent).not.toContain('Voice reply is not supported');

		const button = container.querySelector('.it-voice-reply-play-button');
		button.click();
		expect(container.querySelector('.it-voice-reply-audio').played).toBe(true);
	});

	test('finds an audio URL in YouTube voice reply data', () => {
		const { extension } = loadCommentsFeature();
		const url = extension.functions.findVoiceReplyAudioUrl({
			voiceReplyContainerViewModel: {
				voiceReplyPlayerViewModel: {
					audioUrl: 'https://www.youtube.com/voice-reply.m4a'
				}
			}
		});

		expect(url).toBe('https://www.youtube.com/voice-reply.m4a');
	});

	test('styles the player', () => {
		const css = read('js&css', 'extension', 'www.youtube.com', 'appearance', 'comments', 'comments.css');
		expect(css).toContain('.it-voice-reply-play-button');
		expect(css).toContain("html[it-play-voice-replies='true']");
	});
});
