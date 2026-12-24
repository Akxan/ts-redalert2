import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { DataTexture, NearestFilter, SRGBColorSpace } from 'three';
import { Palette } from '@/data/Palette';
import { textureFromPalette, textureFromPalettes } from '@/engine/gfx/TextureUtils';
import { onCanvasEmptied } from '@/engine/gfx/recovery/onCanvasEmptied';
import { createGroupTexture, createLabelTexture } from '@/engine/renderable/entity/pip/pipTextures';

const { document } = globalThis;
/** Counts what is painted on it. */
class FakeCanvas extends EventTarget {
    width = 0;
    height = 0;
    strokes = 0;
    readonly context = new Proxy({ canvas: this, measureText: () => ({ width: 40 }) } as Record<string, unknown>, {
        get: (target, name: string) => name in target ? target[name] : () => void this.strokes++,
    });
    getContext(): object {
        return this.context;
    }
    /** As Chrome does it when its graphics process ends. */
    empty(): void {
        this.strokes = 0;
        this.dispatchEvent(new Event('contextlost'));
        this.dispatchEvent(new Event('contextrestored'));
    }
}
beforeEach(() => {
    globalThis.document = { createElement: () => new FakeCanvas() } as unknown as Document;
});
afterEach(() => {
    globalThis.document = document;
});
const createPalette = (shift: number): Palette => new Palette({ colors: Array.from({ length: 256 }, (_, i) => ({ r: (i + shift) % 256, g: 255 - i, b: 7 })) as Palette['colors'] });

describe('when the browser has emptied all canvases', () => {
    test('palettes do not notice, they are not on a canvas', () => {
        const single = textureFromPalette(createPalette(3)), both = textureFromPalettes([createPalette(3), createPalette(90)]);
        for (const [texture, shifts] of [[single, [3]], [both, [3, 90]]] as const) {
            expect(texture).toBeInstanceOf(DataTexture);
            const { data, width, height } = texture.image as { data: Uint8Array; width: number; height: number };
            expect([width, height]).toEqual([256, shifts.length]);
            shifts.forEach((shift, row) => {
                const at = (i: number) => [...data.subarray((row * 256 + i) * 4, (row * 256 + i) * 4 + 4)];
                // The transparent color has no color, just as a canvas would have forgotten it.
                expect(at(0)).toEqual([0, 0, 0, 0]);
                for (const i of [1, 16, 200, 255]) {
                    expect(at(i)).toEqual([(i + shift) % 256, 255 - i, 7, 255]);
                }
            });
            expect([texture.minFilter, texture.magFilter, texture.colorSpace, texture.flipY, texture.version > 0]).toEqual([NearestFilter, NearestFilter, SRGBColorSpace, false, true]);
        }
        expect(textureFromPalette(createPalette(3))).toBe(single);
    });
    test('the numbers and names above the units are painted again and go to the graphics card again', () => {
        for (const texture of [createGroupTexture('#ff0000'), createLabelTexture('Primary', '#00ff00')]) {
            const canvas = texture.image as unknown as FakeCanvas, { strokes } = canvas, { version } = texture;
            expect(strokes).toBeGreaterThan(5);
            canvas.empty();
            expect(canvas.strokes).toBe(strokes);
            expect(texture.version).toBeGreaterThan(version);
            canvas.empty();
            expect(canvas.strokes).toBe(strokes);
        }
    });
    test('nobody paints any more who has stopped waiting', () => {
        const canvas = new FakeCanvas();
        let count = 0;
        const stop = onCanvasEmptied(canvas as unknown as HTMLCanvasElement, () => count++);
        canvas.empty();
        stop();
        canvas.empty();
        expect(count).toBe(1);
    });
});
