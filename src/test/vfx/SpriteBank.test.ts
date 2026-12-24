import { describe, expect, test } from 'bun:test';
import { IndexedCanvas } from '@/engine/vfx/core/IndexedCanvas';
import { ATLAS_WIDTH, SpriteBank } from '@/engine/vfx/core/SpriteBank';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';

describe('SpriteBank', () => {
    test('stores every image without overlaps', () => {
        const bank = new SpriteBank();
        const random = new VfxRandom(5);
        const used = new Uint8Array(ATLAS_WIDTH * 2048);
        for (let n = 0; n < 120; n++) {
            const width = random.int(1, 60);
            const height = random.int(1, 60);
            const color = (n % 250) + 1;
            const sprite = bank.define('s' + n, { width, height, frames: 2 }, (canvas) => canvas.rect(0, 0, width, height, color));
            for (let i = 0; i < 2; i++) {
                expect([sprite.w[i], sprite.h[i]]).toEqual([width, height]);
                for (let y = 0; y < height; y++) {
                    for (let x = 0; x < width; x++) {
                        const at = sprite.x[i] + x + (sprite.y[i] + y) * ATLAS_WIDTH;
                        expect(used[at]).toBe(0);
                        used[at] = 1;
                        expect(bank.data[at]).toBe(color);
                    }
                }
            }
        }
    });

    test('cuts empty borders evenly, so that the centre stays in place', () => {
        const bank = new SpriteBank();
        const sprite = bank.define('small', { width: 20, height: 20 }, (canvas) => canvas.rect(6, 9, 3, 2, 1));
        expect([sprite.w[0], sprite.h[0]]).toEqual([8, 2]);
        const empty = bank.define('empty', { width: 9, height: 9 }, () => { });
        expect([empty.w[0], empty.h[0]]).toEqual([1, 1]);
    });

    test('draws the same art every time', () => {
        const draw = (canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom) =>
            canvas.map(() => random.int(1, 8) + frame + variant);
        const images = [0, 1].map(() => {
            const bank = new SpriteBank();
            bank.define('art', { width: 8, height: 8, frames: 2, variants: 2 }, draw);
            return bank.data.slice(0, ATLAS_WIDTH * 8);
        });
        expect(images[0]).toEqual(images[1]);
    });

    test('uploads only changed rows, aligned to whole texels, and everything after a lost context', () => {
        const bank = new SpriteBank();
        bank.define('first', { width: 5, height: 3 }, (canvas) => canvas.rect(0, 0, 5, 3, 1));
        expect(bank.texture.updateRanges).toHaveLength(0);
        bank.texture.onUpdate!(bank.texture);
        bank.define('second', { width: 5, height: 3 }, (canvas) => canvas.rect(0, 0, 5, 3, 1));
        expect(bank.texture.updateRanges).toEqual([0, 1, 2].map((row) => ({ start: row * ATLAS_WIDTH + 4, count: 8 })));
        bank.invalidate();
        expect(bank.texture.updateRanges).toHaveLength(0);
    });

    test('returns undefined for a capture that does not fit', () => {
        const bank = new SpriteBank();
        const image = new IndexedCanvas(2048, 1024);
        image.data.fill(1);
        expect(bank.capture('a', [image])).toBeDefined();
        expect(bank.capture('b', [image])).toBeDefined();
        expect(bank.capture('c', [image])).toBeUndefined();
        expect(bank.has('c')).toBe(false);
    });
});
