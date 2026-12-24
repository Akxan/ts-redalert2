import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { shade } from '@/engine/gfx/lighting/shade';
import { ditherTone, IndexedCanvas } from '@/engine/vfx/core/IndexedCanvas';
import { defineKitSprites } from '@/engine/vfx/core/kitSprites';
import { ParticleType } from '@/engine/vfx/core/ParticlePool';
import { drawSplash } from '@/engine/vfx/core/splashSprite';
import { BatchMode, SpriteBatch, SpriteFlag } from '@/engine/vfx/core/SpriteBatch';
import { ATLAS_WIDTH, SpriteBank } from '@/engine/vfx/core/SpriteBank';
import { softTone, TONES, VfxPalette } from '@/engine/vfx/core/VfxPalette';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';

const RED = 0xc80000;
const light = (color: number) => (color >> 16) + ((color >> 8) & 255) + (color & 255);

describe('Tones', () => {
    test('meet in an uneven border, not in a chequer', () => {
        const canvas = new IndexedCanvas(64, 64);
        canvas.map((x, y) => ditherTone(3.5, TONES, x, y));
        let alike = 0;
        for (let y = 1; y < 63; y++) {
            for (let x = 1; x < 63; x++) {
                alike += canvas.get(x, y) === canvas.get(x + 1, y) ? 1 : 0;
            }
        }
        expect(new Set(canvas.data)).toEqual(new Set([3, 4]));
        expect(alike / 62 / 62).toBeGreaterThan(0.6);
    });
    test('stay where they are for whole values and never leave the row', () => {
        for (let i = 0; i < 40; i++) {
            expect(ditherTone(5, TONES, i, i * 3)).toBe(5);
            expect(ditherTone(-2, TONES, i, i * 3)).toBe(1);
            expect(ditherTone(12, TONES, i, i * 3)).toBe(TONES);
        }
    });
    test('of light rise out of the dark in small steps and meet the hard tones', () => {
        const palette = new VfxPalette();
        const row = palette.addRamp('test', [0x200000, 0x600000, RED, 0xffff40])!;
        let last = 0;
        for (let i = 0; i <= 200; i++) {
            const now = light(palette.getColor(row, softTone((i / 200) * TONES)));
            expect(now - last).toBeGreaterThanOrEqual(0);
            expect(now - last).toBeLessThan(16);
            last = now;
        }
        expect(light(palette.getColor(row, softTone(0)))).toBe(0);
        expect(palette.getColor(row, softTone(1))).toBe(palette.getColor(row, 1));
        expect(palette.getColor(row, softTone(TONES))).toBe(palette.getColor(row, TONES));
    });
    test('of a lamp fade towards its edge', () => {
        const bank = new SpriteBank();
        const { pool: [pool] } = defineKitSprites(bank);
        const middle = pool.y[0] + Math.floor(pool.h[0] / 2);
        const at = (x: number) => bank.data[pool.x[0] + x + middle * ATLAS_WIDTH];
        for (let x = 1; x < pool.w[0] / 2; x++) {
            expect(at(x)).toBeGreaterThanOrEqual(at(x - 1));
        }
        expect(at(1)).toBeLessThan(softTone(1));
    });
});

describe('A splash', () => {
    const SIZE = 46;
    const paint = (time: number) => {
        const canvas = new IndexedCanvas(SIZE, SIZE);
        drawSplash(canvas, time, new VfxRandom(5));
        return canvas;
    };
    const count = (canvas: IndexedCanvas, isIn: (x: number, y: number) => boolean) =>
        canvas.data.reduce((sum, tone, i) => sum + (tone && isIn(i % SIZE, Math.floor(i / SIZE)) ? 1 : 0), 0);
    test('is a crown first, then a jet in a ring', () => {
        const isWall = (x: number, y: number) => Math.abs(x - SIZE / 2) > 5 && y < SIZE * 0.6;
        const isJet = (x: number, y: number) => Math.abs(x - SIZE / 2) <= 2 && y > SIZE * 0.3 && y < SIZE * 0.7;
        expect(count(paint(0.25), isWall)).toBeGreaterThan(200);
        expect(count(paint(0.75), isWall)).toBeLessThan(60);
        expect(count(paint(0.75), isJet)).toBeGreaterThan(20);
        expect(count(paint(0.75), (_x, y) => y > SIZE * 0.75)).toBeGreaterThan(8);
    });
    test('spreads and stays inside its picture', () => {
        const isRim = (x: number, y: number) => x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1;
        const width = (canvas: IndexedCanvas) => {
            const columns = [...canvas.data.keys()].filter((i) => canvas.data[i]).map((i) => i % SIZE);
            return Math.max(...columns) - Math.min(...columns);
        };
        expect(width(paint(0))).toBeLessThan(width(paint(0.4)));
        for (let frame = 0; frame < 8; frame++) {
            expect(count(paint(frame / 8), isRim)).toBe(0);
        }
    });
});

describe('SpriteBatch', () => {
    const create = () => {
        const bank = new SpriteBank();
        const batch = new SpriteBatch(4, bank, new VfxPalette(), BatchMode.Solid, 3);
        const { shadow, puff } = defineKitSprites(bank);
        const add = (sprite: typeof shadow) => batch.add(sprite, 0, 0, 0, 0, 0, 1, 0, 0.5, 0, 0);
        return { batch, shadow, puff, add };
    };
    test('draws shadows on their own, translucent and in the shade of the match', () => {
        const { batch, shadow, puff, add } = create();
        batch.begin();
        add(puff);
        // What fades in the 3D view has a mesh of its own as well.
        expect(batch.mesh.children).toHaveLength(1);
        add(shadow);
        add(shadow);
        batch.end();
        expect(batch.count).toBe(1);
        const [, child] = batch.mesh.children as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>[];
        expect(child.geometry.instanceCount).toBe(2);
        expect([child.material.transparent, child.material.depthWrite]).toEqual([true, false]);
        expect(child.material.uniforms.uShade).toBe(shade);
        batch.begin();
        add(shadow);
        batch.end();
        expect([batch.mesh.visible, child.visible]).toEqual([true, true]);
        batch.begin();
        add(puff);
        batch.end();
        expect(child.visible).toBe(false);
    });
    test('tears particles that fade into shreds', () => {
        const { puff } = create();
        const type = new ParticleType({ sprite: puff, palettes: [0], life: [1, 1], flags: SpriteFlag.Ground });
        // The 3D view fades it instead.
        expect(type.classicFlags).toBe(SpriteFlag.Ground | SpriteFlag.Snowed);
        expect(type.flags).toBe(SpriteFlag.Ground);
    });
});
