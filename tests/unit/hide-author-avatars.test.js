const fs = require('fs');
const path = require('path');

const commentsCss = fs.readFileSync(
	path.join(__dirname, '../../js&css/extension/www.youtube.com/appearance/comments/comments.css'),
	'utf8'
);

describe('hide author avatars', () => {
	test('hide author avatars on, keep creator avatar off: hides creator, commenter and hearted avatars', () => {
		expect(commentsCss).toContain("html[it-hide-author-avatars='true'] ytd-comments #author-thumbnail");
		expect(commentsCss).toContain("html[it-hide-author-avatars='true'] ytd-comments #hearted-thumbnail");
		// The creator rule applies whenever keep-creator-avatar is not 'true'.
		expect(commentsCss).toContain("html[it-hide-author-avatars='true']:not([it-keep-creator-avatar='true']) ytd-comments #creator-thumbnail");
	});

	test('hide author avatars on, keep creator avatar on: creator avatar stays visible', () => {
		// No rule hides #creator-thumbnail without the :not([it-keep-creator-avatar='true']) guard.
		const creatorSelectors = commentsCss
			.split(',')
			.map(selector => selector.trim())
			.filter(selector => selector.endsWith('#creator-thumbnail') || selector.includes('#creator-thumbnail\n'));

		expect(creatorSelectors.length).toBeGreaterThan(0);
		creatorSelectors.forEach(selector => {
			expect(selector).toContain(":not([it-keep-creator-avatar='true'])");
		});
	});
});
