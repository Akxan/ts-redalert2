import { expect, mock, test } from 'bun:test';
import { computeOutputScale } from '@/engine/gfx/OutputScale';
import { findAlignment, findWholeScale, measureInGamePixels, watchPixelRatio } from '@/platform/wholePixels';

/** Name, ratio, window in page pixels, window in game pixels, screen pixels per game pixel. */
const cases: [string, number, [number, number], [number, number], number][] = [
    ['a Mac', 2, [1512, 860], [1512, 860], 2],
    ['a screen without enlargement', 1, [1920, 953], [1920, 953], 1],
    ['a laptop with 1920 pixels at 125 %, full screen', 1.25, [1536, 864], [1920, 1080], 1],
    ['the same in a window', 1.25, [1536, 730], [1920, 912], 1],
    ['a 4K screen at 150 %, full screen', 1.5, [2560, 1440], [1920, 1080], 2],
    ['the same in a window', 1.5, [2560, 1300], [1920, 975], 2],
    ['a 4K screen at 175 %', 1.75, [2194, 1234], [1919, 1079], 2],
    ['a 4K screen at 225 %', 2.25, [1706, 960], [1919, 1080], 2],
    ['a laptop with 4K at 250 %', 2.5, [1536, 864], [1920, 1080], 2],
    ['a laptop with 2560 x 1600 at 150 %', 1.5, [1707, 1067], [1280, 800], 2],
];
for (const [name, ratio, [width, height], [across, down], pixels] of cases) {
    test(`${name}: a game pixel covers ${pixels} of the screen`, () => {
        const window = { width, height }, scale = findWholeScale(ratio, window), size = measureInGamePixels(window, scale);
        expect([size.width, size.height]).toEqual([across, down]);
        expect(scale * ratio).toBeCloseTo(pixels, 6);
        // The canvas gets exactly the pixels that the screen shows.
        expect(computeOutputScale(ratio, { ...size, scale }, 3)).toBe(pixels);
    });
}

test('where the interface would become too small or too large, everything stays', () => {
    // A small laptop with 1920 pixels at 150 %: 960 x 540 game pixels are too few, and 1920 x 1080 too fine.
    expect(findWholeScale(1.5, { width: 1280, height: 720 })).toBe(1);
    // A normal screen with an enlarged page.
    expect(findWholeScale(1.5, { width: 1280, height: 620 })).toBe(1);
    expect(findWholeScale(1.33, { width: 1440, height: 716 })).toBe(1);
    // A page that was made smaller.
    expect(findWholeScale(0.8, { width: 2400, height: 1200 })).toBe(1);
    expect(findWholeScale(NaN, { width: 1280, height: 720 })).toBe(1);
});

test('edges move to the next pixel of the screen', () => {
    expect(0.2 + findAlignment(0.2, 1.25)).toBeCloseTo(0, 9);
    expect(1.1 + findAlignment(1.1, 1.5)).toBeCloseTo(4 / 3, 9);
    expect(findAlignment(0, 1.25)).toBe(0);
});

test('another ratio is noticed again and again, until it is ended', () => {
    const queries: { text: string; listeners: Set<() => void> }[] = [];
    const page = {
        devicePixelRatio: 1,
        matchMedia(text: string) {
            const listeners = new Set<() => void>();
            queries.push({ text, listeners });
            return { addEventListener: (_: string, listener: () => void) => listeners.add(listener), removeEventListener: (_: string, listener: () => void) => listeners.delete(listener) };
        },
    };
    const callback = mock(), end = watchPixelRatio(page as unknown as Window, callback);
    for (const ratio of [1.25, 2]) {
        page.devicePixelRatio = ratio;
        [...queries[queries.length - 1].listeners].forEach((listener) => listener());
    }
    expect(callback).toHaveBeenCalledTimes(2);
    expect(queries.map(({ text }) => text)).toEqual(['(resolution: 1dppx)', '(resolution: 1.25dppx)', '(resolution: 2dppx)']);
    end();
    expect(queries[queries.length - 1].listeners.size).toBe(0);
});
