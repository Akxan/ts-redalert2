import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'bun:test';
import { loadingTips, pickTips } from '@/gui/screen/game/loadingScreen/LoadingTips';
import { weatherTile } from '@/gui/screen/game/loadingScreen/LoadingWeather';

const ROOT = path.resolve(import.meta.dir, '../../..');
const source = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');
const zh = JSON.parse(source('public/res/locale/zh-CN.json')) as Record<string, string>;
const en = JSON.parse(source('public/res/locale/en-US.json')) as Record<string, string>;

/** Always the same numbers between 0 and 1. */
function counter(): () => number {
    let n = 0;
    return () => (n = (n + 0.38) % 1);
}

describe('loading tips', () => {
    test('are different ones, and never more than there are', () => {
        const picked = pickTips(5, false, counter());
        expect(new Set(picked).size).toBe(5);
        expect(new Set(pickTips(999, false, counter())).size).toBe(loadingTips.length);
    });

    test('do not mention keys on a touch screen', () => {
        for (const key of pickTips(999, true, counter())) {
            expect(zh[key.toLowerCase()]).not.toMatch(/Ctrl|Shift|Alt|键/);
            expect(en[key.toLowerCase()]).not.toMatch(/\b(Ctrl|Shift|Alt|Press|key)\b/i);
        }
    });

    test('exist in both languages, fit into two lines and contain no format marks', () => {
        for (const key of loadingTips.map(tip => tip.toLowerCase())) {
            expect([key, typeof zh[key], typeof en[key]]).toEqual([key, 'string', 'string']);
            expect(zh[key].length).toBeLessThanOrEqual(48);
            expect(en[key].length).toBeLessThanOrEqual(110);
            expect(zh[key] + en[key]).not.toContain('%');
        }
    });
});

test('all other texts of the menu, loading and score screens exist in both languages', () => {
    const files = [
        'src/gui/screen/game/loadingScreen/LoadingScreen.tsx',
        'src/gui/screen/game/loadingScreen/LoadingTips.tsx',
        'src/gui/screen/mainMenu/backdrop/MenuBackdrop.tsx',
        'src/gui/screen/mainMenu/score/ScoreTable.tsx',
    ];
    const keys = files.flatMap(file => [...source(file).matchAll(/["'](TS:\w+)["']/g)].map(match => match[1].toLowerCase()));
    expect(keys.length).toBeGreaterThan(30);
    expect(keys.filter(key => !zh[key] || !en[key])).toEqual([]);
});

describe('loading weather', () => {
    const tile = (random: () => number): string => decodeURIComponent(weatherTile({ count: 30, colors: ['#ffffff', '#86a0b2'], sizes: [2, 1], length: 7 }, random));

    test('keeps every grain inside its tile, so that no seam shows', () => {
        for (const extreme of [0, 0.5, 0.999999]) {
            const cells = [...tile(() => extreme).matchAll(/M(\d+) (\d+)h(\d)/g)];
            expect(cells.length).toBe(30 * 7);
            for (const [, x, y, size] of cells) {
                expect(Number(x) + Number(size)).toBeLessThanOrEqual(192);
                expect(Number(y) + Number(size)).toBeLessThanOrEqual(192);
            }
        }
    });

    test('paints with the given colours only', () => {
        expect([...tile(counter()).matchAll(/fill='([^']+)'/g)].map(match => match[1])).toEqual(['#ffffff', '#86a0b2']);
    });
});
