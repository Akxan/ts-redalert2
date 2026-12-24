import { describe, expect, test } from 'bun:test';
import { createDice, findPlain, Ground, paintGround, softNoise, type PhotoGround } from '@/gui/shell/parts/photo/paintPhoto';
/** Land with a lake in the middle and a plateau at the left. */
function createGround(change: Partial<PhotoGround> = {}): PhotoGround {
    const width = 24, height = 16, kinds = new Uint8Array(width * height).fill(Ground.Clear), levels = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            kinds[y * width + x] = x > 9 && x < 15 && y > 5 && y < 11 ? Ground.Water : Ground.Clear;
            levels[y * width + x] = x < 6 && y < 8 ? 4 : 0;
        }
    }
    return { climate: 'green', width, height, kinds, levels, trees: [], houses: [], ore: [], gems: [], ...change };
}
const at = (pixels: Uint8ClampedArray, x: number, y: number, width = 96): number[] => [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
describe('photo of a map', () => {
    test('it looks the same every time', () => {
        expect(paintGround(createGround(), 96, 54)).toEqual(paintGround(createGround(), 96, 54));
    });
    test('water is blue, land is not', () => {
        const pixels = paintGround(createGround(), 96, 54), [r, , b] = at(pixels, 48, 27), [r2, g2, b2] = at(pixels, 80, 45);
        expect(b).toBeGreaterThan(r + 30);
        expect(Math.max(r2, g2)).toBeGreaterThan(b2);
    });
    test('where the map has no ground the photo has none either', () => {
        const kinds = createGround().kinds.map((kind, i) => (i % 24 < 3 ? Ground.Nothing : kind)), pixels = paintGround(createGround({ kinds }), 96, 54);
        expect(at(pixels, 1, 30)[3]).toBe(0);
        expect(at(pixels, 60, 45)[3]).toBe(255);
    });
    test('ore changes the ground where it lies and nowhere else', () => {
        const bare = paintGround(createGround(), 96, 54), rich = paintGround(createGround({ ore: [{ x: 0.85, y: 0.8 }, { x: 0.87, y: 0.8 }, { x: 0.86, y: 0.84 }] }), 96, 54);
        const changed = [...Array(96 * 54).keys()].filter((i) => bare[i * 4] !== rich[i * 4] || bare[i * 4 + 1] !== rich[i * 4 + 1]);
        expect(changed.length).toBeGreaterThan(3);
        for (const i of changed) {
            expect(Math.abs((i % 96) / 96 - 0.86)).toBeLessThan(0.06);
            expect(Math.abs(Math.floor(i / 96) / 54 - 0.82)).toBeLessThan(0.1);
        }
    });
    test('the plain is the height most of the land has, whatever it is', () => {
        const ground = createGround();
        expect(findPlain(ground)).toBe(0);
        expect(findPlain({ ...ground, levels: ground.levels.map((level) => level + 7) })).toBe(7);
        expect(findPlain({ ...ground, kinds: ground.kinds.fill(Ground.Water) })).toBe(0);
    });
    test('dice and noise stay between 0 and 1', () => {
        const dice = createDice(3), rolls = Array.from({ length: 500 }, dice);
        expect(Math.min(...rolls)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...rolls)).toBeLessThanOrEqual(1);
        for (let i = 0; i < 200; i++) {
            const value = softNoise(i * 0.37 - 20, i * 0.53 - 9);
            expect(value >= 0 && value <= 1).toBe(true);
        }
    });
});
