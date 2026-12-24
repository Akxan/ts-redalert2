import { describe, expect, test } from 'bun:test';
import { nextInside } from '@/gui/shell/parts/modal';
import { scrollBy, shareAt } from '@/gui/shell/parts/ScrollArea';
import { countTicks, longestValue, toStep, valueAfter } from '@/gui/shell/parts/Slider';
import { rowAfter, TypedWord } from '@/gui/shell/parts/stepKeys';
describe('keys in lists', () => {
    test('arrows stop at the ends, page keys and Home and End do not go beyond them', () => {
        expect(rowAfter('ArrowDown', 0, 3)).toBe(1);
        expect(rowAfter('ArrowDown', 2, 3)).toBe(2);
        expect(rowAfter('ArrowUp', 0, 3)).toBe(0);
        expect(rowAfter('PageDown', 1, 30, 8)).toBe(9);
        expect(rowAfter('Home', 20, 30)).toBe(0);
        expect(rowAfter('End', 0, 30)).toBe(29);
    });
    test('from nowhere the first key leads to the first row', () => {
        expect(rowAfter('ArrowDown', -1, 3)).toBe(0);
    });
    test('other keys and empty lists are left alone', () => {
        expect(rowAfter('a', 0, 3)).toBeUndefined();
        expect(rowAfter('ArrowDown', -1, 0)).toBeUndefined();
    });
    test('typed letters find a row, the same letter again finds the next one', () => {
        let time = 0;
        const word = new TypedWord(() => time), texts = ['America', 'Korea', 'Cuba', 'Russia', 'Iraq', 'China'];
        expect(word.find('c', texts, 0)).toBe(2);
        time += 200;
        expect(word.find('h', texts, 2)).toBe(5);
        time += 2000;
        expect(word.find('c', texts, 5)).toBe(2);
        time += 200;
        expect(word.find('c', texts, 2)).toBe(5);
        expect(word.find('Enter', texts, 2)).toBeUndefined();
        time += 2000;
        // A blank presses the row, it only belongs to a word that has begun.
        expect(word.find(' ', texts, 2)).toBeUndefined();
    });
});
describe('keys in a question', () => {
    test('Tab goes round, the arrows stop at the ends', () => {
        expect(nextInside('Tab', false, 2, 3)).toBe(0);
        expect(nextInside('Tab', true, 0, 3)).toBe(2);
        expect(nextInside('ArrowRight', false, 2, 3)).toBe(2);
        expect(nextInside('ArrowLeft', false, 1, 3)).toBe(0);
    });
    test('from nowhere Tab begins at one of the ends', () => {
        expect(nextInside('Tab', false, -1, 3)).toBe(0);
        expect(nextInside('Tab', true, -1, 3)).toBe(2);
    });
    test('letters and questions without a button do nothing', () => {
        expect(nextInside('x', false, 0, 3)).toBeUndefined();
        expect(nextInside('Tab', false, -1, 0)).toBeUndefined();
    });
});
describe('slider', () => {
    test('the value stays on a step and between the ends', () => {
        expect(toStep(1234, 0, 5000, 500)).toBe(1000);
        expect(toStep(9999, 0, 5000, 500)).toBe(5000);
        expect(toStep(-3, 0, 1, 0.1)).toBe(0);
        // 0.1 + 0.2 shall be written as 0.3.
        expect(toStep(0.1 + 0.2, 0, 1, 0.1)).toBe(0.3);
    });
    test('arrows go one step, page keys five, Home and End to the ends', () => {
        expect(valueAfter('ArrowRight', 3, 0, 10, 1)).toBe(4);
        expect(valueAfter('PageUp', 3, 0, 10, 1)).toBe(8);
        expect(valueAfter('PageDown', 3, 0, 10, 1)).toBe(0);
        expect(valueAfter('Home', 3, 0, 10, 1)).toBe(0);
        expect(valueAfter('End', 3, 0, 10, 1)).toBe(10);
    });
    test('up and down belong to the page', () => {
        expect(valueAfter('ArrowUp', 3, 0, 10, 1)).toBeUndefined();
        expect(valueAfter('ArrowDown', 3, 0, 10, 1)).toBeUndefined();
    });
    test('every line of the ruler stands on a step', () => {
        expect(countTicks(0, 6, 1)).toBe(6);
        expect(countTicks(0, 100, 1)).toBe(10);
        for (const [min, max, step] of [[2500, 10000, 500], [0, 10, 1], [0, 1, 0.05], [1, 25, 1]]) {
            expect(Math.round((max - min) / step) % countTicks(min, max, step)).toBe(0);
        }
    });
    test('the longest value keeps its room beside the ruler', () => {
        const speeds = ['Slowest', 'Slow', 'Medium', 'Fast'], asked: number[] = [];
        expect(longestValue(0, 3, 1, (value) => speeds[value])).toBe('Slowest');
        expect(longestValue(0, 1, 0.05, (value) => `${Math.round(value * 100)}`)).toBe('100');
        longestValue(0, 100000, 1, (value) => `${asked.push(value)}`);
        expect(asked.length).toBeLessThan(102);
        expect(Math.max(...asked)).toBeLessThanOrEqual(100000);
    });
});
describe('scroll bar', () => {
    test('the middle of the lamp goes where the pointer is', () => {
        expect(shareAt(0, 200, 100, 400)).toBe(0);
        expect(shareAt(100, 200, 100, 400)).toBe(0.5);
        expect(shareAt(200, 200, 100, 400)).toBe(1);
    });
    test('keys that move a text', () => {
        expect(scrollBy('ArrowDown', 500)).toBe(48);
        expect(scrollBy('PageUp', 500)).toBe(-450);
        expect(scrollBy('Enter', 500)).toBeUndefined();
    });
});
