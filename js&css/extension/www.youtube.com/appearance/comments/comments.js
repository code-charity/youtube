/*--------------------------------------------------------------
>>> COMMENTS:
----------------------------------------------------------------
# Collapsed
--------------------------------------------------------------*/

/*--------------------------------------------------------------
# COLLAPSED
--------------------------------------------------------------*/

/*--------------------------------------------------------------
# VOICE REPLIES
--------------------------------------------------------------*/

extension.functions.voiceReplyStorageKeys = [
	'play_voice_replies',
	'voice_replies',
	'comment_voice_replies',
	'comments_voice_replies',
	'play_voice_comments',
	'voice_comments',
	'voice_reply_player'
];

extension.functions.voiceReplyTextPattern = /voice reply (?:is not supported|is unable to be played|cannot be played|isn't supported|not supported)/i;

extension.functions.voiceReplyContainerSelector = [
	'voice-reply-container-view-model',
	'yt-voice-reply-container-view-model',
	'ytd-voice-reply-renderer',
	'voice-reply-view-model',
	'yt-voice-reply-view-model',
	'[class*="voice-reply"]',
	'[class*="voiceReply"]',
	'[data-it-voice-reply]'
].join(',');

extension.functions.voiceReplyStorageValue = function (key) {
	var value;

	try {
		if (extension.storage && typeof extension.storage.get === 'function') {
			value = extension.storage.get(key);
		}

		if (value === undefined && extension.storage && extension.storage.data) {
			value = extension.storage.data[key];
		}

		if (value === undefined && extension.storage) {
			value = extension.storage[key];
		}
	} catch (error) { }

	return value;
};

extension.functions.voiceRepliesEnabled = function () {
	var keys = extension.functions.voiceReplyStorageKeys;

	for (var i = 0; i < keys.length; i++) {
		if (extension.functions.voiceReplyStorageValue(keys[i]) === true) {
			return true;
		}
	}

	return false;
};

extension.functions.isVoiceReplyMessage = function (text) {
	return typeof text === 'string' && extension.functions.voiceReplyTextPattern.test(text);
};

extension.functions.voiceReplyCommentId = function (node) {
	while (node) {
		var value = '';

		if (node.getAttribute) {
			value = node.getAttribute('data-comment-id') || node.getAttribute('comment-id') || node.getAttribute('data-voice-reply-id') || node.id || '';
		}

		if (!value && node.dataset) {
			value = node.dataset.commentId || node.dataset.voiceReplyId || '';
		}

		if (value && /^(?:comment-)?[A-Za-z0-9._%-]{8,}$/.test(value)) {
			return value.replace(/^comment-/, '');
		}

		node = node.parentNode || node.parentElement;
	}

	return '';
};

extension.functions.findVoiceReplyAudioUrl = function (node) {
	var seen = typeof Set === 'function' ? new Set() : null;
	var candidates = ['data-voice-reply-url', 'data-voice-reply-audio', 'data-audio-url', 'data-voice-url', 'src'];

	function isAudioLikeUrl(value) {
		return typeof value === 'string' && /^https?:\/\//.test(value) && !/(?:\.jpg|\.jpeg|\.png|\.webp|\.gif)(?:\?|$)/i.test(value);
	}

	function search(value, depth, inVoiceContext) {
		if (!value || depth > 7) {
			return '';
		}

		if (typeof value === 'string') {
			return inVoiceContext && isAudioLikeUrl(value) ? value : '';
		}

		if (typeof value !== 'object' || value.nodeType) {
			return '';
		}

		if (seen) {
			if (seen.has(value)) {
				return '';
			}

			seen.add(value);
		}

		var keys = Object.keys(value);

		for (var i = 0; i < keys.length; i++) {
			var key = keys[i];

			if (/^(?:thumbnail|image|avatar|caption|tracking|log|icon)/i.test(key)) {
				continue;
			}

			var child = value[key];
			var voiceContext = inVoiceContext || /(?:voice|audio|reply|playback|stream)/i.test(key);
			var result;

			if (typeof child === 'string') {
				if (voiceContext && isAudioLikeUrl(child) && !/^(?:pageUrl|canonical)/i.test(key)) {
					result = child;
				}
			} else if (child && typeof child === 'object') {
				if (/(?:voice|audio|reply|playback|stream|comment|container|payload|viewModel|data)/i.test(key) || depth < 2) {
					result = search(child, depth + 1, voiceContext);
				}
			}

			if (result) {
				return result;
			}
		}

		return '';
	}

	if (!node) {
		return '';
	}

	if (typeof node === 'string') {
		return /^https?:\/\//.test(node) ? node : '';
	}

	if (node.nodeType || node.getAttribute || node.querySelector) {
		for (var i = 0; i < candidates.length; i++) {
			var attribute = node.getAttribute ? node.getAttribute(candidates[i]) : '';

			if (attribute && /^https?:\/\//.test(attribute)) {
				return attribute;
			}
		}

		if (node.dataset) {
			var dataValues = [node.dataset.voiceReplyUrl, node.dataset.voiceReplyAudio, node.dataset.audioUrl, node.dataset.voiceUrl];

			for (var d = 0; d < dataValues.length; d++) {
				if (dataValues[d] && /^https?:\/\//.test(dataValues[d])) {
					return dataValues[d];
				}
			}
		}

		var propertyValues = [node.voiceReplyUrl, node.voiceReplyAudioUrl, node.audioUrl, node.voiceUrl];

		for (var p = 0; p < propertyValues.length; p++) {
			if (typeof propertyValues[p] === 'string' && /^https?:\/\//.test(propertyValues[p])) {
				return propertyValues[p];
			}
		}

		if (node.querySelectorAll) {
			var media = node.querySelectorAll('audio[src], source[src], [data-voice-reply-url], [data-audio-url]');

			for (var m = 0; m < media.length; m++) {
				var mediaUrl = media[m].getAttribute ? (media[m].getAttribute('src') || media[m].getAttribute('data-voice-reply-url') || media[m].getAttribute('data-audio-url')) : media[m].src;

				if (mediaUrl && /^https?:\/\//.test(mediaUrl)) {
					return mediaUrl;
				}
			}
		}

		var data = node.__data || node.data || node.voiceReply || node.voiceReplyContainerViewModel;

		if (data) {
			var fromProperty = search(data, 0, true);

			if (fromProperty) {
				return fromProperty;
			}
		}

		return '';
	}

	return search(node, 0, false);
};

extension.functions.embeddedVoiceReplyData = function () {
	var scripts = document.querySelectorAll ? document.querySelectorAll('script') : [];

	for (var i = 0; i < scripts.length; i++) {
		var text = scripts[i].textContent || '';

		if (text.indexOf('voiceReply') === -1) {
			continue;
		}

		var start = text.indexOf('{');

		while (start !== -1) {
			var depth = 0;
			var inString = false;
			var escaped = false;
			var end = -1;

			for (var c = start; c < text.length; c++) {
				var character = text[c];

				if (inString) {
					if (escaped) {
						escaped = false;
					} else if (character === '\\') {
						escaped = true;
					} else if (character === '"') {
						inString = false;
					}
				} else if (character === '"') {
					inString = true;
				} else if (character === '{') {
					depth++;
				} else if (character === '}') {
					depth--;

					if (depth === 0) {
						end = c + 1;
						break;
					}
				}
			}

			if (end === -1) {
				break;
			}

			try {
				var parsed = JSON.parse(text.slice(start, end));
				var url = extension.functions.findVoiceReplyAudioUrl(parsed);

				if (url) {
					return url;
				}
			} catch (error) { }

			start = text.indexOf('{', start + 1);
		}
	}

	return '';
};

extension.functions.resolveVoiceReplyAudioUrl = function (container) {
	return extension.functions.findVoiceReplyAudioUrl(container) || extension.functions.embeddedVoiceReplyData() || '';
};

extension.functions.collectVoiceReplyContainers = function (root) {
	var containers = [];

	function add(node) {
		if (node && containers.indexOf(node) === -1) {
			containers.push(node);
		}
	}

	if (!root) {
		return containers;
	}

	if (root.querySelectorAll) {
		var known = root.querySelectorAll(extension.functions.voiceReplyContainerSelector);

		for (var k = 0; k < known.length; k++) {
			add(known[k]);
		}

		var texts = root.querySelectorAll('yt-attributed-string, yt-formatted-string, yt-text-view-model, [class*="voiceReplyUnavailableText"], [class*="voice-reply-unavailable"], span, p');

		for (var t = 0; t < texts.length; t++) {
			if (!extension.functions.isVoiceReplyMessage(texts[t].textContent)) {
				continue;
			}

			var node = texts[t];
			var container = null;

			for (var level = 0; level < 5 && node; level++) {
				var className = node.className && typeof node.className === 'string' ? node.className : '';
				var name = (node.nodeName || node.tagName || '').toLowerCase();

				if (/(?:voice-reply|voice-reply-container|voicereply)/i.test(name + ' ' + className) || node.hasAttribute && (node.hasAttribute('data-voice-reply') || node.hasAttribute('data-voice-reply-url'))) {
					container = node;
					break;
				}

				node = node.parentNode || node.parentElement;
			}

			add(container || texts[t].parentNode || texts[t]);
		}
	}

	if (extension.functions.isVoiceReplyMessage(root.textContent) && containers.length === 0) {
		add(root);
	}

	return containers;
};

extension.functions.enhanceVoiceReply = function (container) {
	if (!container || container.getAttribute && container.getAttribute('data-it-voice-reply') === 'true') {
		return;
	}

	var url = extension.functions.resolveVoiceReplyAudioUrl(container);
	var hiddenNodes = [];
	var messageNodes = container.querySelectorAll ? container.querySelectorAll('yt-attributed-string, yt-formatted-string, yt-text-view-model, [class*="voiceReplyUnavailableText"], [class*="voice-reply-unavailable"], span, p') : [];

	for (var i = 0; i < messageNodes.length; i++) {
		if (extension.functions.isVoiceReplyMessage(messageNodes[i].textContent)) {
			hiddenNodes.push(messageNodes[i]);
		}
	}

	if (container.setAttribute) {
		container.setAttribute('data-it-voice-reply', 'true');
	}

	var originalText = '';

	if (hiddenNodes.length === 0 && extension.functions.isVoiceReplyMessage(container.textContent)) {
		originalText = container.textContent;
		container.itVoiceReplyOriginalText = originalText;
		container.textContent = '';
	}

	for (var h = 0; h < hiddenNodes.length; h++) {
		var hidden = hiddenNodes[h];
		var parent = hidden.parentNode || hidden.parentElement;

		if (parent && parent.removeChild) {
			hidden.itVoiceReplyParent = parent;
			parent.removeChild(hidden);
		} else if (hidden.style) {
			hidden.style.display = 'none';
		}
	}

	container.itVoiceReplyHiddenNodes = hiddenNodes;

	var player = document.createElement('div');
	player.className = 'it-voice-reply-player';
	player.setAttribute('data-it-voice-reply-player', 'true');

	var button = document.createElement('button');
	button.type = 'button';
	button.className = 'it-voice-reply-play-button';
	button.setAttribute('aria-label', 'Play voice reply');
	button.setAttribute('title', 'Play voice reply');
	button.textContent = '▶';

	var audio = document.createElement('audio');
	audio.className = 'it-voice-reply-audio';
	audio.setAttribute('preload', 'none');
	audio.setAttribute('data-it-voice-reply-audio', 'true');

	if (url) {
		audio.src = url;
		audio.setAttribute('src', url);
	}

	button.addEventListener('click', function (event) {
		if (event && event.stopPropagation) {
			event.stopPropagation();
		}

		if (event && event.preventDefault) {
			event.preventDefault();
		}

		if (!audio.getAttribute('src') && !audio.src) {
			var resolved = extension.functions.resolveVoiceReplyAudioUrl(container);

			if (resolved) {
				audio.src = resolved;
				audio.setAttribute('src', resolved);
			}
		}

		if (!audio.getAttribute('src') && !audio.src) {
			button.setAttribute('data-it-voice-reply-unavailable', 'true');
			button.setAttribute('title', 'Voice reply audio is not available on YouTube web');
			return;
		}

		if (audio.paused === false && typeof audio.pause === 'function') {
			audio.pause();
			button.textContent = '▶';
			button.setAttribute('aria-label', 'Play voice reply');
		} else if (typeof audio.play === 'function') {
			var playback = audio.play();

			button.textContent = '❚❚';
			button.setAttribute('aria-label', 'Pause voice reply');

			if (playback && typeof playback.catch === 'function') {
				playback.catch(function () {
					button.textContent = '▶';
					button.setAttribute('aria-label', 'Play voice reply');
				});
			}
		}
	});

	if (typeof audio.addEventListener === 'function') {
		audio.addEventListener('ended', function () {
			button.textContent = '▶';
			button.setAttribute('aria-label', 'Play voice reply');
		});
	}

	player.appendChild(button);
	player.appendChild(audio);
	container.appendChild(player);
};

extension.functions.processVoiceReplies = function (root) {
	if (!extension.functions.voiceRepliesEnabled()) {
		return;
	}

	var containers = extension.functions.collectVoiceReplyContainers(root || document);

	for (var i = 0; i < containers.length; i++) {
		extension.functions.enhanceVoiceReply(containers[i]);
	}
};

extension.functions.removeVoiceReplyEnhancements = function () {
	var containers = document.querySelectorAll ? document.querySelectorAll('[data-it-voice-reply="true"]') : [];

	for (var i = 0; i < containers.length; i++) {
		var container = containers[i];
		var player = container.querySelector ? container.querySelector('.it-voice-reply-player') : null;

		if (player && player.parentNode && player.parentNode.removeChild) {
			player.parentNode.removeChild(player);
		}

		var hiddenNodes = container.itVoiceReplyHiddenNodes || [];

		for (var h = 0; h < hiddenNodes.length; h++) {
			var hidden = hiddenNodes[h];
			var parent = hidden.itVoiceReplyParent;

			if (hidden.style) {
				hidden.style.display = '';
			}

			if (parent && parent.insertBefore) {
				parent.insertBefore(hidden, parent.firstChild || null);
			} else if (parent && parent.appendChild) {
				parent.appendChild(hidden);
			}
		}

		if (typeof container.itVoiceReplyOriginalText === 'string') {
			container.textContent = container.itVoiceReplyOriginalText;
			delete container.itVoiceReplyOriginalText;
		}

		if (container.removeAttribute) {
			container.removeAttribute('data-it-voice-reply');
		}

		delete container.itVoiceReplyHiddenNodes;
	}
};

extension.features.playVoiceReplies = function (anything) {
	var enabled;

	if (anything === true) {
		enabled = true;
	} else if (anything === false) {
		enabled = extension.functions.voiceRepliesEnabled();
	} else {
		enabled = extension.functions.voiceRepliesEnabled();
	}

	var state = extension.functions.voiceRepliesState || (extension.functions.voiceRepliesState = {
		observer: null
	});

	if (enabled) {
		extension.functions.processVoiceReplies(document);

		if (!state.observer && typeof MutationObserver === 'function' && document.documentElement) {
			state.observer = new MutationObserver(function () {
				extension.functions.processVoiceReplies(document);
			});

			state.observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		}
	} else {
		if (state.observer) {
			if (typeof state.observer.disconnect === 'function') {
				state.observer.disconnect();
			}

			state.observer = null;
		}

		extension.functions.removeVoiceReplyEnhancements();
	}
};

extension.features.voiceReplies = extension.features.playVoiceReplies;

extension.features.comments = function (anything) {
	if (anything instanceof Event) {
		var event = anything;

		if (event.type === 'click') {
			var target = event.target;

			if (target.nodeName === 'YTD-COMMENTS-HEADER-RENDERER') {
				var rect = target.getBoundingClientRect();

				if (
					event.clientX - rect.left >= 0 &&
					event.clientX - rect.left < rect.width &&
					event.clientY - rect.top + rect.height >= 0 &&
					rect.top + rect.height - event.clientY < 48
				) {
					target.parentNode.parentNode.parentNode.toggleAttribute('it-activated');
				}
			}
		}
	} else {
		if (extension.storage.get('comments') === 'collapsed') {
			window.addEventListener('click', this.comments, true);
		} else {
			window.removeEventListener('click', this.comments, true);
		}

		extension.features.playVoiceReplies(anything);
	}
};