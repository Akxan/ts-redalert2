import { describe, expect, spyOn, test } from 'bun:test';
import { IndexedCanvas } from '@/engine/vfx/core/IndexedCanvas';
import { ATLAS_HEIGHT, ATLAS_WIDTH, SpriteBank } from '@/engine/vfx/core/SpriteBank';
import { clearGallery } from '@/engine/vfx/core/spriteGallery';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';

const square = (size: number) => {
    const image = new IndexedCanvas(size, size);
    image.data.fill(1);
    return image;
};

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

    test('is nearly full before an image finds no room', () => {
        const bank = new SpriteBank();
        const random = new VfxRandom(7);
        const used = new Uint8Array(ATLAS_WIDTH * ATLAS_HEIGHT);
        let area = 0;
        let overlaps = 0;
        for (let n = 0; ; n++) {
            const image = new IndexedCanvas(random.int(5, 70), random.int(4, 90));
            image.data.fill(1);
            const sprite = bank.capture('s' + n, [image]);
            if (!sprite) {
                break;
            }
            area += image.data.length;
            for (let row = 0; row < image.height; row++) {
                const place = used.subarray(sprite.x[0] + (sprite.y[0] + row) * ATLAS_WIDTH).subarray(0, image.width);
                overlaps += place.includes(1) ? 1 : 0;
                place.fill(1);
            }
        }
        expect(overlaps).toBe(0);
        expect(area / used.length).toBeGreaterThan(0.8);
    });

    test('puts frames that grow side by side', () => {
        const { x, y, w, h } = new SpriteBank().capture('blast', [80, 100, 110, 120, 140].map(square))!;
        expect([...w]).toEqual([80, 100, 110, 120, 140]);
        expect(Math.max(...y.map((top, i) => top + h[i]))).toBe(140);
        expect(new Set(x).size).toBe(5);
    });

    test('goes on when it is full: what still fits is stored, the rest is empty', () => {
        const warn = spyOn(console, 'warn').mockImplementation(() => { });
        warn.mockClear();
        const bank = new SpriteBank();
        bank.capture('most', [square(2040)]);
        expect(bank.capture('large', [square(6), square(20)])).toBeUndefined();
        let drawn = 0;
        const draw = (canvas: IndexedCanvas) => canvas.map(() => ++drawn && 1);
        const lost = bank.define('lost', { width: 20, height: 20, frames: 2, variants: 3 }, draw);
        expect([lost.w.length, lost.variants, ...lost.w, ...lost.h].join()).toBe('6,3,0,0,0,0,0,0,0,0,0,0,0,0');
        drawn = 0;
        expect(bank.define('lost', { width: 20, height: 20 }, draw)).toBe(lost);
        expect(drawn).toBe(0);
        expect(bank.define('small', { width: 6, height: 6 }, draw).w[0]).toBe(6);
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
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

    test('paints the sprites of the start of a match only for the first match', () => {
        let paintings = 0;
        const open = (width = 9) => {
            const bank = new SpriteBank();
            bank.isOpening = true;
            const sprite = bank.define('flame', { width, height: 7, frames: 2, variants: 3 }, (canvas, frame, variant, random) => {
                paintings++;
                canvas.rect(1 + frame, 1 + variant, 4, 3, random.int(1, 8));
            });
            bank.isOpening = false;
            const { x, y, w, h, tone, frames, variants } = sprite;
            return { sprite: [[...x], [...y], [...w], [...h], [...tone], frames, variants], data: bank.data.slice(0, ATLAS_WIDTH * 20), bank };
        };
        clearGallery();
        const first = open(), second = open();
        expect(paintings).toBe(6);
        expect([second.sprite, second.data]).toEqual([first.sprite, first.data]);
        // Later ones may show something of this match, for example a building that falls.
        second.bank.define('ruin', { width: 3, height: 3 }, () => void paintings++);
        open().bank.define('ruin', { width: 3, height: 3 }, () => void paintings++);
        expect(paintings).toBe(8);
        clearGallery();
    });
});
