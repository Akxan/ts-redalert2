import { describe, expect, test } from 'bun:test';
import { halve } from '@/engine/view3d/model/readPicture';

/** The same numbers in every run. */
function createRandom(seed: number): (below: number) => number {
    return (below) => {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        return Math.floor(seed / 0x80000000 * below);
    };
}

const rank = (index: number) => (index === 0 ? 256 : index >= 16 && index <= 31 ? 47 - index : index);

/** What `halve` promises, written down as plainly as possible. */
function halvePlainly(full: Uint8Array, width: number, height: number): Uint8Array {
    const out: number[] = [];
    for (let y = 0; y + 1 < height; y += 2) {
        for (let x = 0; x + 1 < width; x += 2) {
            const four = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(([column, row]) => (column + row * width) * 2);
            const count = (at: number) => four.filter((other) => full[other] === full[at]).length;
            const [best] = [...four].sort((a, b) => count(b) - count(a) || rank(full[a]) - rank(full[b]) || four.indexOf(a) - four.indexOf(b));
            out.push(full[best], full[best + 1]);
        }
    }
    return Uint8Array.from(out);
}

describe('pictures of the packs', () => {
    test('the half size picture keeps the most common, solid and dark texel of every four', () => {
        const random = createRandom(7);
        for (const colors of [2, 3, 40]) {
            const width = 64, height = 38, full = new Uint8Array(width * height * 2);
            for (let i = 0; i < width * height; i++) {
                full[i * 2] = random(colors);
                full[i * 2 + 1] = random(256);
            }
            expect(halve(full, width, height)).toEqual(halvePlainly(full, width, height));
        }
    });
});
