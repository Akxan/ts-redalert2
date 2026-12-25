import { describe, expect, test } from 'bun:test';
import { measureWords } from '@/gui/shell/parts/Button';
import { brightness, readableColour, toRgb } from '@/gui/shell/parts/brightness';
import { ICONS, iconPath } from '@/gui/shell/parts/icons';
import { weightOf } from '@/gui/shell/parts/letters';
import { noticeTime } from '@/gui/shell/parts/Notice';
import { placeList } from '@/gui/shell/parts/placeList';
import { letterSize, mapPixel } from '@/gui/shell/parts/scale';
describe('sizes of the page', () => {
    test('letters and pixels of the map as in the study', () => {
        const sizes = [[1024, 768, 13.8, 2], [1280, 720, 14, 2], [1512, 860, 15.5, 2], [1920, 1080, 19.4, 2], [2560, 1080, 19.4, 2], [2560, 1440, 25.9, 3], [3840, 2160, 38.9, 5]];
        for (const [width, height, letters, pixel] of sizes) {
            expect(Math.abs(letterSize(width, height) - letters)).toBeLessThan(0.3);
            expect(mapPixel(height)).toBe(pixel);
        }
    });
    test('a pixel of the map is always a whole number of pixels of the screen', () => {
        for (const ratio of [1, 1.25, 1.5, 1.75, 2, 3]) {
            const real = mapPixel(1080, ratio) * ratio;
            expect(Math.abs(real - Math.round(real))).toBeLessThan(1e-9);
        }
    });
});
describe('list of a select', () => {
    const page = { width: 1000, height: 800 };
    test('below its button when it fits, otherwise above it', () => {
        expect(placeList({ left: 100, top: 100, width: 200, height: 40 }, { width: 200, height: 300 }, page)).toMatchObject({ left: 100, top: 143 });
        expect(placeList({ left: 100, top: 700, width: 200, height: 40 }, { width: 200, height: 300 }, page)).toMatchObject({ left: 100, top: 397 });
    });
    test('never beyond the edge of the page', () => {
        const { left } = placeList({ left: 900, top: 100, width: 90, height: 40 }, { width: 300, height: 100 }, page);
        expect(left + 300).toBeLessThanOrEqual(page.width);
        const long = placeList({ left: 100, top: 300, width: 200, height: 40 }, { width: 200, height: 3000 }, page);
        expect(long.top + long.maxHeight).toBeLessThanOrEqual(page.height);
    });
});
describe('words', () => {
    test('the amber button knows how wide its words are: a sign of Chinese is about as wide as high', () => {
        expect(measureWords('开始战斗')).toBeCloseTo(4.24);
        expect(measureWords('Start')).toBeCloseTo(2.8);
    });
    test('a message stays 2.2 seconds, a long one longer, none for ever', () => {
        expect(noticeTime('已复制')).toBe(2200);
        expect(noticeTime('对方的连接断开了，正在等待他回来，最多还有六十秒，请不要离开。')).toBeGreaterThan(3500);
        expect(noticeTime('x'.repeat(2000))).toBe(9000);
    });
    test('small letters are taken from the lighter weight', () => {
        expect(weightOf(20)).toBe(500);
        expect(weightOf(40)).toBe(700);
    });
});
describe('colours of the players', () => {
    test('dark ones are made readable, bright ones stay as they are', () => {
        for (const colour of ['#000000', '#1010c0', '#a00000', '#404040']) {
            expect(brightness(readableColour(colour))).toBeGreaterThanOrEqual(0.6);
        }
        expect(readableColour('#ffe040')).toBe('#ffe040');
        expect(readableColour('red')).toBe('red');
        expect(toRgb('#0a1b2c')).toEqual([10, 27, 44]);
    });
});
describe('icons', () => {
    test('all rows of an icon are equally long', () => {
        for (const [name, rows] of Object.entries(ICONS)) {
            const widths = new Set(rows.split('|').map((row) => row.length));
            expect([name, widths.size]).toEqual([name, 1]);
            expect(iconPath(rows)).toMatchObject({ width: [...widths][0], height: rows.split('|').length });
        }
    });
});
