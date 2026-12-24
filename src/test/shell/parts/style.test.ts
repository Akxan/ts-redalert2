import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toRgb } from '@/gui/shell/parts/brightness';
const SOURCES = join(import.meta.dir, '../../../gui/shell/parts');
const css = readFileSync(join(import.meta.dir, '../../../../public/css/theatre.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const token = (name: string): string => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(css)![1];
/** Light of a colour as the rules for readable pages count it. */
function light(colour: string): number {
    const [r, g, b] = toRgb(colour)!.map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(letters: string, ground: string): number {
    const [low, high] = [light(letters), light(ground)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
}
describe('style sheet of the menus', () => {
    test('letters stand out at least 4.5 to 1 on everything they stand on', () => {
        for (const [letters, grounds] of [['text', 'ink over well cell cell2 chosen'], ['bright', 'ink over well cell cell2 chosen'], ['amber', 'ink over well cell cell2'], ['amber2', 'ink over well cell cell2 chosen'], ['dim', 'ink over well cell'], ['off', 'ink over well cell']] as const) {
            for (const ground of grounds.split(' ')) {
                expect([letters, ground, contrast(token(letters), token(ground)) >= 4.5]).toEqual([letters, ground, true]);
            }
        }
    });
    test('every rule outweighs those of the old interface', () => {
        // Only what is at the beginning of a rule: numbers, keyframes and sizes of the window have none.
        const selectors = css.split('}').flatMap((part) => part.split('{').slice(0, -1).pop()?.split(/,(?![^(]*\))/) ?? []).map((selector) => selector.trim());
        const strange = selectors.filter((selector) => selector && !/^(#ra2web-root|:root|from|to|\d+%|@|:is\(|html)/.test(selector));
        expect(strange).toEqual([]);
    });
    test('every class of the parts has a rule', () => {
        const used = new Set(readdirSync(SOURCES).filter((name) => name.endsWith('.tsx')).flatMap((name) => readFileSync(join(SOURCES, name), 'utf8').match(/(?<=['"` ])th-[a-z][a-z0-9-]*(?=['"` ])/g) ?? []));
        expect([...used].filter((name) => !css.includes(`.${name}`)).sort()).toEqual([]);
        expect(used.size).toBeGreaterThan(40);
    });
});
