(function () {
	const key = 'disable_music_close_confirmation';
	let disabled;

	// Register before page scripts so their beforeunload handlers run after ours.
	window.addEventListener('beforeunload', function disableMusicCloseConfirmation (event) {
		if (disabled === true) {
			event.stopImmediatePropagation();
		}
	}, true);

	chrome.storage.onChanged.addListener(function (changes, area) {
		if (area === 'local' && changes[key]) {
			disabled = changes[key].newValue === true;
		}
	});

	chrome.storage.local.get(key, function (items) {
		if (disabled === undefined) {
			disabled = items[key] === true;
		}
	});
})();
