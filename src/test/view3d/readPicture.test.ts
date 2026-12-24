import { describe, expect, test } from 'bun:test';
import { deflateSync } from 'node:zlib';
import { halve, readPackPicture, unfilter } from '@/engine/view3d/model/readPicture';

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

function png(width: number, height: number, lines: Uint8Array): ArrayBuffer {
    const part = (type: string, data: Uint8Array) => {
        const all = new Uint8Array(data.length + 12);
        new DataView(all.buffer).setUint32(0, data.length);
        all.set([...type].map((letter) => letter.charCodeAt(0)), 4);
        all.set(data, 8);
        return all;
    };
    const head = new Uint8Array(13), view = new DataView(head.buffer);
    view.setUint32(0, width);
    view.setUint32(4, height);
    head.set([8, 2, 0, 0, 0], 8);
    const parts = [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), part('IHDR', head), part('IDAT', deflateSync(lines)), part('IEND', new Uint8Array())];
    return Uint8Array.from(parts.flatMap((bytes) => [...bytes])).buffer;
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

    test('red and green come out of lines with every filter', async () => {
        const width = 9, height = 5, random = createRandom(3), stride = width * 3;
        const pixels = Uint8Array.from({ length: stride * height }, () => random(256));
        const lines = new Uint8Array((stride + 1) * height);
        const at = (x: number, y: number) => (x < 0 || y < 0 ? 0 : pixels[x + y * stride]);
        for (let y = 0; y < height; y++) {
            lines[y * (stride + 1)] = y;
            for (let x = 0; x < stride; x++) {
                const left = at(x - 3, y), up = at(x, y - 1), corner = at(x - 3, y - 1), guess = left + up - corner;
                const near = [left, up, corner].reduce((best, value) => (Math.abs(guess - value) < Math.abs(guess - best) ? value : best));
                lines[y * (stride + 1) + 1 + x] = pixels[x + y * stride] - [0, left, up, (left + up) >> 1, near][y];
            }
        }
        const wanted = Uint8Array.from({ length: width * height * 2 }, (_, i) => pixels[(i >> 1) * 3 + (i & 1)]);
        expect((await readPackPicture(png(width, height, lines))).full).toEqual(wanted);
        expect(() => unfilter(lines.slice(1), width, height)).toThrow();
    });
});
