const fs = require('fs');
const path = require('path');

const commentsCss = fs.readFileSync(
	path.join(__dirname, '../../js&css/extension/www.youtube.com/appearance/comments/comments.css'),
	'utf8'
);

describe('hide author avatars', () => {
	test('hides commenter and hearted avatars without hiding the video creator avatar', () => {
		expect(commentsCss).toContain("html[it-hide-author-avatars='true'] ytd-comments #author-thumbnail");
		expect(commentsCss).toContain("html[it-hide-author-avatars='true'] ytd-comments #hearted-thumbnail");
		expect(commentsCss).not.toContain("html[it-hide-author-avatars='true'] ytd-comments #creator-thumbnail");
	});
});
