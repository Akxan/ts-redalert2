import { describe, expect, test } from 'bun:test';
import { Matrix4 } from 'three';
import { INK } from '@/engine/vfx/core/VfxPalette';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { PIXEL_RISE } from '@/engine/vfx/core/SpriteBatch';
import { locatePixel } from '@/engine/vfx/wreck/art/footprint';
import { findFoliage } from '@/engine/vfx/wreck/art/treeArt';
import { drawBurntHull } from '@/engine/vfx/wreck/cut/burntHull';
import { GameShades } from '@/engine/vfx/wreck/cut/GameShades';
import { cutFragments, drawFlatViews, shatterImage, type SourceImage } from '@/engine/vfx/wreck/cut/imageCut';
import { VoxelCloud } from '@/engine/vfx/wreck/cut/VoxelCloud';
import { drawCloud, getGameView, getTumbleViews } from '@/engine/vfx/wreck/cut/voxelView';
import { createSection, palette } from './wreckFixture';

const random = () => VfxRandom.fromName('test');
const shades = new GameShades((index) => palette.getColorAsHex(index));
const isRemap = (index: number) => index >= 16 && index < 32;

/** An image with holes and an odd size. */
function createImage(width: number, height: number, density = 0.85): SourceImage {
    const source = VfxRandom.fromName(`image ${width} ${height}`);
    return { width, height, imageData: Uint8Array.from({ length: width * height }, () => source.chance(density) ? source.int(1, 255) : 0) };
}
function positionsOf(clouds: VoxelCloud[]): string[] {
    return clouds.flatMap((cloud) => Array.from({ length: cloud.count }, (_, i) =>
        [...cloud.positions.subarray(i * 3, i * 3 + 3), cloud.colors[i]].join()));
}

describe('cutting voxel models', () => {
    const box = VoxelCloud.fromSection(createSection(30, 18, 8), new Matrix4());

    test('keeps the shell of a solid model at its place', () => {
        expect(box.count).toBe(30 * 18 * 8 - 28 * 16 * 6);
        const moved = VoxelCloud.fromSection(createSection(4, 4, 4), new Matrix4().makeTranslation(10, -5, 2));
        expect(moved.getBounds()).toEqual({ min: [8.5, -6.5, 2.5], max: [11.5, -3.5, 5.5] });
    });

    test('puts every voxel into exactly one chunk', () => {
        const chunks = box.shatter(8, random());
        expect(chunks.length).toBeGreaterThan(5);
        expect(chunks.length).toBeLessThanOrEqual(8);
        expect(positionsOf(chunks).sort()).toEqual(positionsOf([box]).sort());
        expect(chunks.every((chunk) => chunk.wear.every((wear) => wear >= 0 && wear <= 1))).toBe(true);
        // The edges of a break are worn, the middle of a plate is not.
        expect(chunks.some((chunk) => chunk.wear.some((wear) => wear === 0))).toBe(true);
        expect(chunks.some((chunk) => chunk.wear.some((wear) => wear > 0.8))).toBe(true);
    });

    test('breaks the same type in the same way every time', () => {
        expect(box.shatter(6, random()).map(({ count }) => count)).toEqual(box.shatter(6, random()).map(({ count }) => count));
    });

    test('copes with models that are too small for all chunks', () => {
        const single = VoxelCloud.fromSection(createSection(1, 1, 1), new Matrix4());
        expect(single.shatter(5, random()).map(({ count }) => count)).toEqual([1]);
        expect(new VoxelCloud(0).shatter(3, random())).toEqual([]);
    });

    test('draws a model around its centre from all sides', () => {
        for (const view of [...getTumbleViews(box, 4), ...[0, 45, 133, 270].map(getGameView)]) {
            const { data } = drawCloud(box, view, () => 7);
            expect(data.filter(Boolean).length).toBeGreaterThan(100);
            // A box looks the same upside down, unless a side of it is cut off or the centre is wrong.
            expect(data.slice().reverse()).toEqual(data);
        }
    });

    test('burns a hull down to colours of the effects', () => {
        const allowed = new Set([0, ...INK.ink, ...INK.smoke, ...INK.earth]);
        for (let direction = 0; direction < 360; direction += 45) {
            const canvas = drawBurntHull(box, undefined, direction, random(), (color) => shades.getBrightness(color));
            expect([...new Set(canvas.data)].filter((color) => !allowed.has(color))).toEqual([]);
            const whole = drawCloud(box, getGameView(direction), () => 1);
            expect(canvas.data.filter(Boolean).length).toBeLessThan(whole.data.filter(Boolean).length);
        }
    });
});

describe('cutting images', () => {
    test('puts every pixel into exactly one piece and keeps the holes', () => {
        for (const [width, height] of [[90, 61], [30, 12], [7, 40]]) {
            const image = createImage(width, height);
            const pieces = shatterImage(image, 20, random(), (color) => color);
            const rebuilt = new Uint8Array(width * height);
            let pixels = 0;
            for (const { canvas, x, y, ...piece } of pieces) {
                pixels += piece.pixels;
                const left = x - canvas.width / 2;
                const top = y - canvas.height / 2;
                canvas.data.forEach((color, i) => {
                    if (color) {
                        const at = left + (i % canvas.width) + (top + Math.floor(i / canvas.width)) * width;
                        expect(rebuilt[at]).toBe(0);
                        rebuilt[at] = color;
                    }
                });
            }
            expect(rebuilt).toEqual(image.imageData as Uint8Array);
            expect(pixels).toBe(rebuilt.filter(Boolean).length);
        }
    });

    test('makes pieces of about the size asked for', () => {
        const pieces = shatterImage(createImage(120, 90, 0.7), 24, random(), (color) => color);
        expect(pieces.length).toBeGreaterThan(12);
        expect(pieces.every(({ pixels }) => pixels >= 14)).toBe(true);
        expect(Math.max(...pieces.map(({ canvas }) => canvas.width))).toBeLessThan(24 * 2.5);
    });

    test('shades only the lower and right side of a crack', () => {
        const image = { width: 40, height: 30, imageData: new Uint8Array(1200).fill(100) };
        const pieces = shatterImage(image, 15, random(), () => 50);
        const colors = pieces.flatMap(({ canvas }) => [...canvas.data]).filter(Boolean);
        const edges = colors.filter((color) => color === 50).length;
        expect(edges).toBeGreaterThan(20);
        expect(edges).toBeLessThan(colors.length / 3);
    });

    test('has no pieces for an empty image', () => {
        expect(shatterImage({ width: 8, height: 8, imageData: new Uint8Array(64) }, 4, random(), (color) => color)).toEqual([]);
        expect(shatterImage({ width: 0, height: 0, imageData: new Uint8Array(0) }, 4, random(), (color) => color)).toEqual([]);
    });

    test('takes the largest fragments and turns them over in steps', () => {
        const views = cutFragments(createImage(60, 40), 11, 5, 3, random(), shades);
        expect(views).toHaveLength(15);
        for (let i = 0; i < views.length; i += 3) {
            expect(views[i].height).toBeGreaterThan(views[i + 2].height);
            expect(views[i].width).toBe(views[i + 2].width);
        }
        const [front] = drawFlatViews(views[0], 3, 2, 9);
        expect(front.data).toEqual(views[0].data);
    });
});

describe('shades of the game palette', () => {
    test('keep the colour of the owner and never make it up', () => {
        for (let index = 1; index < 256; index++) {
            for (const [light, soot] of [[0.4, 0], [1, 0.33], [1.3, 0.66], [0.1, 0.8]]) {
                const shade = shades.shade(index, light, soot);
                expect({ index, shade, isKept: isRemap(shade) === isRemap(index) && shade > 0 }).toEqual({ index, shade, isKept: true });
            }
        }
    });

    test('get darker with less light and with soot', () => {
        for (const index of [18, 90, 200]) {
            const bright = shades.getBrightness(shades.shade(index, 1));
            expect(shades.getBrightness(shades.shade(index, 0.5))).toBeLessThan(bright);
            expect(shades.getBrightness(shades.shade(index, 1, 0.66))).toBeLessThan(bright);
        }
        expect(shades.getMetal(-5)).toBe(shades.getMetal(0));
        expect(shades.getMetal(9)).toBe(shades.getMetal(3));
    });

    test('tell the leaves of a tree from its crown', () => {
        const image = { width: 4, height: 4, imageData: new Uint8Array(16).fill(1) };
        const paint = (color: number) => ({ getColorAsHex: () => color, clone: () => paint(color), remap: () => paint(color) });
        expect(findFoliage(image, paint(0x305020))).toBe('green');
        expect(findFoliage(image, paint(0x804a18))).toBe('dry');
        expect(findFoliage(image, paint(0xc8d8e0))).toBe('snowy');
    });
});

describe('places on a building', () => {
    test('lie exactly behind the pixel that shows them', () => {
        const footprint = { x: 1000, y: 200, z: 3000, width: 768, depth: 512, levels: 3 };
        for (let right = -55; right <= 85; right += 7) {
            for (let down = -40; down <= 70; down += 5) {
                const { x, y, z } = locatePixel(footprint, right, down);
                const screenRight = ((x - 1000 - (z - 3000)) * 30) / 256;
                const screenDown = ((x - 1000 + z - 3000) * 15) / 256 - (y - 200) / PIXEL_RISE;
                const isAboveRoof = down < Math.abs(right) / 2 - 45;
                expect(screenRight).toBeCloseTo(right, 5);
                if (!isAboveRoof) {
                    expect(screenDown).toBeCloseTo(down, 5);
                }
                expect(y).toBeGreaterThanOrEqual(200 - 1e-6);
            }
        }
    });
});
