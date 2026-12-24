import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
const sheet = readFileSync(new URL('../../../public/css/shell.css', import.meta.url), 'utf8');
test('an old page has letters of its own: those of the frame grow with the window, and it would enlarge them a second time', () => {
    const rule = /^\.shell-old-page \{([^}]*)\}/m.exec(sheet)?.[1] ?? '';
    expect(rule).toMatch(/font: 500 13px\/normal/);
    expect(rule).not.toContain('rem');
});
test('without motion no transition is left that would need a painted picture to begin', () => {
    const still = sheet.split('\n').filter((line) => /^\s*(\.shell \*,|#ra2web-root\[data-ui-motion="off"\] \.shell :is\(\*)/.test(line));
    expect(still).toHaveLength(2);
    still.forEach((line) => expect(line).toContain('transition: none !important'));
});
