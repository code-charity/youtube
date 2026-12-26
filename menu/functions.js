/*--------------------------------------------------------------
>>> FUNCTIONS:
----------------------------------------------------------------
# Attributes
# Export settings
# Import settings
--------------------------------------------------------------*/

/*--------------------------------------------------------------
# ATTRIBUTES
--------------------------------------------------------------*/

extension.attributes = function () {
	var attributes = {
		theme: true,
		improvedtube_home: true,
		title_version: true,
		it_general: true,
		it_appearance: true,
		it_themes: true,
		it_player: true,
		it_playlist: true,
		it_channel: true,
		it_shortcuts: true,
		it_blocklist: true,
		it_analyzer: true,
		layer_animation_scale: false
	};

	for (var attribute in attributes) {
		var value = satus.storage.get(attribute);

		if (attribute === 'improvedtube_home') {
			attribute = 'home-style';
		}

		if (attribute === 'theme' && !value) {
			extension.skeleton.rendered.removeAttribute('theme');
		}

		if (satus.isset(value)) {
			extension.skeleton.rendered.setAttribute(attribute.replace('it_', '').replace(/_/g, '-'), value);
		}
	}
};

/*--------------------------------------------------------------
# TEXT PROMPT
--------------------------------------------------------------*/
// In-menu replacement for window.prompt(). Firefox draws the native
// prompt wider than the popup, so it gets cut off (#4444).
extension.prompt = function (message, defaultValue, callback) {
	var field = {
		component: 'text-field',
		storage: false,
		rows: 1,
		lineNumbers: false
	};
	var modal = satus.render({
		component: 'modal',
		variant: 'confirm',
		content: {
			message: {
				component: 'span',
				text: message
			},
			field: field
		},
		ok: function () {
			callback(field.rendered.value);
		}
	}, extension.skeleton.rendered);

	field.rendered.style.marginTop = '8px';
	field.rendered.value = defaultValue || '';
	field.rendered.pre.update();
	field.rendered.input.addEventListener('keydown', function (event) {
		if (event.key === 'Enter') {
			event.preventDefault();
			modal.close();
			callback(field.rendered.value);
		}
	});
	field.rendered.focus();
};

/*--------------------------------------------------------------
# EXPORT SETTINGS
--------------------------------------------------------------*/

extension.exportSettings = function () {
	if (location.href.indexOf('action=export-settings') !== -1) {
		satus.render({
			component: 'modal',
			variant: 'confirm',
			content: 'areYouSureYouWantToExportTheData',
			buttons: {
				cancel: {
					component: 'button',
					text: 'cancel',
					on: {
						click: function () {
							this.modalProvider.close();
						}
					}
				},
				ok: {
					component: 'button',
					text: 'ok',
					on: {
						click: function () {
							try {
								var now = new Date();
								var pad = function (value) {
									return (value < 10 ? '0' : '') + value;
								};
								var timestamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + '_' + pad(now.getHours()) + '-' + pad(now.getMinutes());
								var filename = 'improvedtube-settings-' + timestamp + '.json';
								var blob = new Blob([JSON.stringify(satus.storage.data)], {
									type: 'application/json;charset=utf-8'
								});
								var url = URL.createObjectURL(blob);

								// Detect Safari: Safari doesn't support chrome.downloads API
								var isSafari = /^((?!chrome|android|Firefox|Vivaldi|Edge|Brave|Opera|MSIE|OPR).)*safari/i.test(navigator.userAgent);
								var isChrome = typeof chrome !== 'undefined' && chrome.downloads;

								if (isSafari || !isChrome) {
									// Fallback for Safari: use anchor tag with download attribute
									var a = document.createElement('a');
									a.href = url;
									a.download = filename;
									document.body.appendChild(a);
									a.click();
									document.body.removeChild(a);
									setTimeout(function () {
										close();
									}, 1000);
								} else {
									// Use chrome.downloads API for Chrome/Edge/Firefox
									chrome.permissions.request({
										permissions: ['downloads']
									}, function (granted) {
										if (granted) {
											chrome.downloads.download({
												url: url,
												filename: filename,
												saveAs: true
											}, function () {
												setTimeout(function () {
													close();
												}, 1000);
											});
										}
									});
								}
							} catch (error) {
								console.error(error);
							}
						}
					}
				}
			}
		}, extension.skeleton.rendered);
	}
};

/*--------------------------------------------------------------
# IMPORT SETTINGS
--------------------------------------------------------------*/

extension.importSettings = function () {
	if (location.href.indexOf('action=import-settings') !== -1) {
		satus.render({
			component: 'modal',
			variant: 'confirm',
			content: 'areYouSureYouWantToImportTheData',
			buttons: {
				cancel: {
					component: 'button',
					text: 'cancel',
					on: {
						click: function () {
							this.modalProvider.close();
						}
					}
				},
				ok: {
					component: 'button',
					text: 'ok',
					on: {
						click: function () {
							var input = document.createElement('input');

							input.type = 'file';

							input.addEventListener('change', function () {
								var file_reader = new FileReader();

								file_reader.onload = function () {
									var data = JSON.parse(this.result);
									for (var key in data) {
										satus.storage.set(key, data[key]);
									}

									setTimeout(function () {
										chrome.runtime.sendMessage({
											action: 'import-settings'
										});

										setTimeout(function () {
											close();
										}, 128);
									}, 256);
								};

								file_reader.readAsText(this.files[0]);
							});

							input.click();
						}
					}
				}
			}
		}, extension.skeleton.rendered);
	}
};

/*--------------------------------------------------------------
# sync SETTINGS
--------------------------------------------------------------*/

// browsers reject storage.sync items larger than 8192 bytes, so bigger settings are split up
extension.syncChunkBytes = 8000;

/**
 * Split settings into storage.sync items: 'settings', 'settings_1', 'settings_2'...
 * Settings that fit in one item keep the original format: { settings: json }
 */
extension.toSyncItems = function (json) {
	const encoder = new TextEncoder(),
		items = {};
	let count = 0,
		chunk = '',
		bytes = 0;

	const flush = () => {
		items[count ? 'settings_' + count : 'settings'] = chunk;
		count++;
		chunk = '';
		bytes = 0;
	};

	for (const character of json) {
		// the browser counts the size after encoding the value as JSON (without its quotes here)
		const size = encoder.encode(JSON.stringify(character)).length - 2;

		if (bytes + size > extension.syncChunkBytes) flush();
		chunk += character;
		bytes += size;
	}
	flush();

	if (count > 1) items.settings_count = count;

	return items;
};

/**
 * Rebuild the settings from storage.sync items, throws when they are missing or incomplete
 */
extension.fromSyncItems = function (items) {
	let json = '';

	for (let i = 0; i < (items.settings_count || 1); i++) {
		const chunk = items[i ? 'settings_' + i : 'settings'];

		if (typeof chunk !== 'string') throw new Error('synced settings are missing or incomplete');
		json += chunk;
	}

	return JSON.parse(json);
};

extension.showSyncMessage = function (content) {
	satus.render({
		component: 'modal',
		variant: 'confirm',
		content: content,
		buttons: {
			ok: {
				component: 'button',
				text: 'ok',
				on: {
					click: function () {
						this.modalProvider.close();
					}
				}
			}
		}
	}, extension.skeleton.rendered);
};

extension.pushSettings = function () {
	satus.render({
		component: 'modal',
		variant: 'confirm',
		content: 'areYouSureYouWantToSyncTheData',
		buttons: {
			cancel: {
				component: 'button',
				text: 'cancel',
				on: {
					click: function () {
						this.modalProvider.close();
					}
				}
			},
			ok: {
				component: 'button',
				text: 'ok',
				on: {
					click: function () {
						const items = extension.toSyncItems(JSON.stringify(satus.storage.data));

						// save first, so a rejected push doesn't delete the previous one
						chrome.storage.sync.set(items, function () {
							if (chrome.runtime.lastError) {
								console.error(chrome.runtime.lastError.message);
								extension.showSyncMessage('syncPushFailed');
								return;
							}

							chrome.storage.sync.get(null, function (stored) {
								chrome.storage.sync.remove(Object.keys(stored).filter(key => !(key in items)));
								extension.showSyncMessage('syncPushDone');
							});
						});
						this.modalProvider.close();
					}
				}
			}
		}
	}, extension.skeleton.rendered);
}

extension.pullSettings = function () {

	satus.render({
		component: 'modal',
		variant: 'confirm',
		content: 'areYouSureYouWantToImportTheData',
		buttons: {
			cancel: {
				component: 'button',
				text: 'cancel',
				on: {
					click: function () {
						this.modalProvider.close();
					}
				}
			},
			ok: {
				component: 'button',
				text: 'ok',
				on: {
					click: function () {
						chrome.storage.sync.get(null, function (items) {
							let data;

							try {
								data = extension.fromSyncItems(items);
							} catch (error) {
								console.error(error);
								extension.showSyncMessage('syncPullFailed');
								return;
							}
							for (const key in data) {
								satus.storage.set(key, data[key]);
							}
							extension.showSyncMessage('syncPullDone');
						});
						this.modalProvider.close();
					}
				}
			}
		}
	}, extension.skeleton.rendered);
}
