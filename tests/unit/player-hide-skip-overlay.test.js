const fs = require('fs');
const path = require('path');

const selectors = ['.ytp-doubletap-ui', '.ytp-doubletap-ui-legacy', '.ytp-seek-overlay', '.ytp-unified-seek-wrapper']
    .map(selector => `html[it-player-hide-skip-overlay=true] ${selector}`);

function assertHiddenOverlay(css) {
    const rules = Array.from(css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g));
    const rule = rules.find(([, head]) => head.split(',').map(value => value.trim()).includes(selectors[3]));
    expect(rule).toBeDefined();
    const actual = rule[1].split(',').map(value => value.trim());
    for (const selector of selectors) expect(actual).toContain(selector);
    const declarations = rule[2].split(';').map(value => value.trim());
    expect(declarations).toContain('visibility: hidden');
}

describe('Hide 5 second skip overlay', () => {
    const css = fs.readFileSync(path.join(__dirname,
        '../../js&css/extension/www.youtube.com/appearance/player/player.css'), 'utf8');

    test('hides the current seek overlays and both legacy overlays in the same opt-in rule', () => {
        assertHiddenOverlay(css);
    });

    test('keeps the timestamp controls visible only during an opted-in unified seek', () => {
        const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
        const match = stripped.match(/html\[it-player-hide-skip-overlay=true\] \.ytp-unified-seek-hide-controls \.ytp-chrome-controls\s*\{([^}]*)\}/);
        expect(match).not.toBeNull();
        expect(match[1].split(';').map(value => value.trim())).toContain('opacity: 1');
    });

    test.each(selectors)('rejects a rule missing the exact selector %s', selector => {
        expect(() => assertHiddenOverlay(css.replace(selector, '.removed-overlay'))).toThrow();
    });

    test('rejects a visible overlay even when an unrelated rule is hidden', () => {
        const visible = css.replace(/(\.ytp-unified-seek-wrapper\s*\{\s*)visibility: hidden/, '$1visibility: visible');
        expect(visible).not.toBe(css);
        expect(() => assertHiddenOverlay(visible + '\n.unrelated { visibility: hidden; }')).toThrow();
    });
});
