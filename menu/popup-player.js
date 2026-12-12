/*--------------------------------------------------------------
>>> POPUP PLAYER
----------------------------------------------------------------
	Hosts youtube.com/embed/ in an iframe of an extension page.
	YouTube refuses to play many videos when youtube.com itself
	is the page loading the embed (Error 152-4), but accepts
	other origins as the embedding page.
	Query: v (video id), start, autoplay, list, title.
--------------------------------------------------------------*/
(function () {
	const query = new URLSearchParams(location.search),
		id = query.get('v');

	if (!/^[\w-]{11}$/.test(id || '')) {
		return;
	}

	const embed = new URLSearchParams({
		autoplay: query.get('autoplay') === '0' ? '0' : '1',
		start: String(parseInt(query.get('start'), 10) || 0),
		rel: '0',
		improvedtube_popup: '1' // marker for the Referer rule in background.js
	});

	if (/^[\w-]+$/.test(query.get('list') || '')) {
		embed.set('list', query.get('list'));
	}

	const iframe = document.createElement('iframe');

	iframe.src = 'https://www.youtube.com/embed/' + id + '?' + embed;
	iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write';
	iframe.referrerPolicy = 'strict-origin';

	document.body.appendChild(iframe);

	if (query.get('title')) {
		document.title = query.get('title') + ' - ImprovedTube';
	}
})();
