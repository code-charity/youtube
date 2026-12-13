/*--------------------------------------------------------------
>>> COMMENTS:
----------------------------------------------------------------
# Collapsed
# Hide author avatars except creator
# Hide author avatars in live chat
--------------------------------------------------------------*/

/*--------------------------------------------------------------
# COLLAPSED
--------------------------------------------------------------*/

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

		extension.features.hideAuthorAvatarsExceptCreator();
		extension.features.hideAuthorAvatarsLiveChat();
	}
};

/*--------------------------------------------------------------
# HIDE AUTHOR AVATARS EXCEPT CREATOR
--------------------------------------------------------------*/

extension.features.hideAuthorAvatarsExceptCreator = function () {
	var enabled = extension.storage.get('hide_author_avatars') === true
		&& extension.storage.get('hide_author_avatars_except_creator') === true,
		observedRoots = new WeakSet(),
		i;

	if (extension.features.hideAuthorAvatarsExceptCreatorObservers) {
		for (i = 0; i < extension.features.hideAuthorAvatarsExceptCreatorObservers.length; i++) {
			extension.features.hideAuthorAvatarsExceptCreatorObservers[i].disconnect();
		}
	}
	extension.features.hideAuthorAvatarsExceptCreatorObservers = [];

	if (extension.features.hideAuthorAvatarsExceptCreatorRestored) {
		for (i = 0; i < extension.features.hideAuthorAvatarsExceptCreatorRestored.length; i++) {
			extension.features.hideAuthorAvatarsExceptCreatorRestored[i].style.removeProperty('display');
			extension.features.hideAuthorAvatarsExceptCreatorRestored[i].removeAttribute('data-it-creator-avatar');
		}
	}
	extension.features.hideAuthorAvatarsExceptCreatorRestored = [];

	if (!enabled) {
		return;
	}

	function hasCreatorBadge(comment) {
		var stack = [comment],
			root, elements, i, j, el, label, children;

		while (stack.length) {
			root = stack.pop();
			elements = root.querySelectorAll('*');

			for (i = 0; i < elements.length; i++) {
				el = elements[i];

				if (el.shadowRoot) {
					stack.push(el.shadowRoot);
				}

				if (el.tagName === 'YTD-AUTHOR-COMMENT-BADGE-RENDERER' || el.id === 'author-comment-badge') {
					label = [
						el.getAttribute('aria-label'),
						el.getAttribute('title'),
						el.textContent
					];

					if (el.shadowRoot) {
						label.push(el.shadowRoot.textContent);

						children = el.shadowRoot.querySelectorAll('[aria-label], [title]');

						for (j = 0; j < children.length; j++) {
							label.push(children[j].getAttribute('aria-label'));
							label.push(children[j].getAttribute('title'));
						}
					}

					label = label.filter(Boolean).join(' ').toLowerCase();

					if (label.indexOf('creator') !== -1 || label.indexOf('channel owner') !== -1) {
						return true;
					}
				}
			}
		}

		return false;
	}

	function restoreCreatorAvatars(scope) {
		var thumbnails = scope.querySelectorAll('#author-thumbnail, #creator-thumbnail, #hearted-thumbnail'),
			i, thumbnail, node, tree;

		for (i = 0; i < thumbnails.length; i++) {
			thumbnail = thumbnails[i];

			if (thumbnail.hasAttribute('data-it-creator-avatar')) {
				continue;
			}

			node = thumbnail;

			while (node) {
				if (node.nodeType === 1 && (node.tagName === 'YTD-COMMENT-VIEW-MODEL' || node.tagName === 'YTD-COMMENT-RENDERER')) {
					if (hasCreatorBadge(node)) {
						thumbnail.style.setProperty('display', 'block', 'important');
						thumbnail.setAttribute('data-it-creator-avatar', '');
						extension.features.hideAuthorAvatarsExceptCreatorRestored.push(thumbnail);
					}

					break;
				}

				tree = node.getRootNode();
				node = node.parentElement || tree.host || null;
			}
		}
	}

	function watch(root) {
		var observer;

		if (observedRoots.has(root)) {
			return;
		}

		observedRoots.add(root);

		observer = new MutationObserver(function (mutations) {
			var m, a, node, target;

			for (m = 0; m < mutations.length; m++) {
				if (mutations[m].type === 'childList') {
					for (a = 0; a < mutations[m].addedNodes.length; a++) {
						node = mutations[m].addedNodes[a];

						if (node.nodeType === 1) {
							scanScope(node);
						}
					}
				} else {
					target = mutations[m].target;

					if (target.nodeType === 3) {
						target = target.parentElement;
					}

					if (target) {
						scanScope(target);
					}
				}
			}
		});

		observer.observe(root, {
			childList: true,
			subtree: true,
			characterData: true,
			attributes: true,
			attributeFilter: ['src', 'width', 'aria-label', 'title', 'id']
		});

		extension.features.hideAuthorAvatarsExceptCreatorObservers.push(observer);
	}

	function scanScope(scope) {
		var elements, i;

		if (!scope.querySelectorAll) {
			return;
		}

		restoreCreatorAvatars(scope);

		elements = scope.querySelectorAll('*');

		for (i = 0; i < elements.length; i++) {
			if (elements[i].shadowRoot) {
				watch(elements[i].shadowRoot);
				scanScope(elements[i].shadowRoot);
			}
		}

		if (scope.shadowRoot) {
			watch(scope.shadowRoot);
			scanScope(scope.shadowRoot);
		}
	}

	watch(document);
	scanScope(document);
};

/*--------------------------------------------------------------
# HIDE AUTHOR AVATARS IN LIVE CHAT
--------------------------------------------------------------*/

extension.features.hideAuthorAvatarsLiveChat = function () {
	var enabled = extension.storage.get('hide_author_avatars_live_chat') === true,
		observedRoots = new WeakSet(),
		liveChatTags = [
			'YT-LIVE-CHAT-TEXT-MESSAGE-RENDERER',
			'YT-LIVE-CHAT-PAID-MESSAGE-RENDERER',
			'YT-LIVE-CHAT-PAID-STICKER-RENDERER',
			'YT-LIVE-CHAT-MEMBERSHIP-ITEM-RENDERER',
			'YT-LIVE-CHAT-LEGACY-PAID-MESSAGE-RENDERER',
			'YT-LIVE-CHAT-TICKER-PAID-MESSAGE-ITEM-RENDERER',
			'YTD-SPONSORSHIPS-LIVE-CHAT-GIFT-PURCHASE-ANNOUNCEMENT-RENDERER',
			'YTD-SPONSORSHIPS-LIVE-CHAT-GIFT-REDEMPTION-ANNOUNCEMENT-RENDERER'
		],
		i;

	if (extension.features.hideAuthorAvatarsLiveChatObservers) {
		for (i = 0; i < extension.features.hideAuthorAvatarsLiveChatObservers.length; i++) {
			extension.features.hideAuthorAvatarsLiveChatObservers[i].disconnect();
		}
	}
	extension.features.hideAuthorAvatarsLiveChatObservers = [];

	if (extension.features.hideAuthorAvatarsLiveChatHidden) {
		for (i = 0; i < extension.features.hideAuthorAvatarsLiveChatHidden.length; i++) {
			extension.features.hideAuthorAvatarsLiveChatHidden[i].style.removeProperty('display');
			extension.features.hideAuthorAvatarsLiveChatHidden[i].removeAttribute('data-it-livechat-avatar');
		}
	}
	extension.features.hideAuthorAvatarsLiveChatHidden = [];

	if (!enabled) {
		return;
	}

	function hideLiveChatAvatars(scope) {
		var photos = scope.querySelectorAll('#author-photo'),
			i, photo, node, tree;

		for (i = 0; i < photos.length; i++) {
			photo = photos[i];

			if (photo.hasAttribute('data-it-livechat-avatar')) {
				continue;
			}

			node = photo;

			while (node) {
				if (node.nodeType === 1 && liveChatTags.indexOf(node.tagName) !== -1) {
					photo.style.setProperty('display', 'none', 'important');
					photo.setAttribute('data-it-livechat-avatar', '');
					extension.features.hideAuthorAvatarsLiveChatHidden.push(photo);

					break;
				}

				tree = node.getRootNode();
				node = node.parentElement || tree.host || null;
			}
		}
	}

	function watch(root) {
		var observer;

		if (observedRoots.has(root)) {
			return;
		}

		observedRoots.add(root);

		observer = new MutationObserver(function (mutations) {
			var m, a, node, target;

			for (m = 0; m < mutations.length; m++) {
				if (mutations[m].type === 'childList') {
					for (a = 0; a < mutations[m].addedNodes.length; a++) {
						node = mutations[m].addedNodes[a];

						if (node.nodeType === 1) {
							scanScope(node);
						}
					}
				} else {
					target = mutations[m].target;

					if (target.nodeType === 3) {
						target = target.parentElement;
					}

					if (target) {
						scanScope(target);
					}
				}
			}
		});

		observer.observe(root, {
			childList: true,
			subtree: true,
			characterData: true,
			attributes: true,
			attributeFilter: ['src', 'width', 'aria-label', 'title', 'id']
		});

		extension.features.hideAuthorAvatarsLiveChatObservers.push(observer);
	}

	function scanScope(scope) {
		var elements, i;

		if (!scope.querySelectorAll) {
			return;
		}

		hideLiveChatAvatars(scope);

		elements = scope.querySelectorAll('*');

		for (i = 0; i < elements.length; i++) {
			if (elements[i].shadowRoot) {
				watch(elements[i].shadowRoot);
				scanScope(elements[i].shadowRoot);
			}
		}

		if (scope.shadowRoot) {
			watch(scope.shadowRoot);
			scanScope(scope.shadowRoot);
		}
	}

	watch(document);
	scanScope(document);
};
