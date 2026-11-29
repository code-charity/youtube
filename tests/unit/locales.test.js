// Locale consistency checks.
// The menu falls back to the raw key (satus.locale.get) when a string is missing
// from both the user's locale and _locales/en, so a missing English entry shows
// up as e.g. "brightness" or "defaultDubbedLanguage" in the UI.

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const localesDir = path.join(root, '_locales');

function readJson (file) {
	return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function listJsFiles (dir) {
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) return listJsFiles(full);
		return entry.name.endsWith('.js') ? [full] : [];
	});
}

const locales = fs.readdirSync(localesDir).filter(name => fs.existsSync(path.join(localesDir, name, 'messages.json')));
const en = readJson(path.join(localesDir, 'en', 'messages.json'));

describe('_locales', () => {
	test.each(locales)('%s/messages.json is valid and every entry has a string message', locale => {
		const messages = readJson(path.join(localesDir, locale, 'messages.json'));
		for (const [key, value] of Object.entries(messages)) {
			expect({ key, type: typeof (value && value.message) }).toEqual({ key, type: 'string' });
		}
	});

	test('en defines every key that other locales translate', () => {
		const missing = {};
		for (const locale of locales) {
			if (locale === 'en') continue;
			for (const key of Object.keys(readJson(path.join(localesDir, locale, 'messages.json')))) {
				if (!(key in en)) (missing[key] = missing[key] || []).push(locale);
			}
		}
		expect(missing).toEqual({});
	});

	test('en defines every lower-case text key used by the menu', () => {
		// Keys starting with an upper-case letter (language and country names, "OK", ...) are
		// intentionally shown as-is; "x" is the literal separator in the custom player size field.
		const literal = new Set(['x']);
		const used = new Set();
		for (const file of listJsFiles(path.join(root, 'menu'))) {
			const source = fs.readFileSync(file, 'utf8');
			for (const match of source.matchAll(/\b(?:text|title|label|placeholder)\s*:\s*['"]([a-z][A-Za-z0-9_]*)['"]/g)) {
				if (!literal.has(match[1])) used.add(match[1]);
			}
		}
		expect([...used].filter(key => !(key in en)).sort()).toEqual([]);
	});
});
