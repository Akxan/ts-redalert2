import { afterEach, describe, expect, test } from 'bun:test';
import { CloudKind, Shine, Thrown } from '@/engine/vfx/core/cloudShader';
import { IndexedCanvas } from '@/engine/vfx/core/IndexedCanvas';
import { Animation, ParticleType, type ParticleOptions } from '@/engine/vfx/core/ParticlePool';
import { BatchMode, SpriteBatch, SpriteFlag, type CloudLook } from '@/engine/vfx/core/SpriteBatch';
import { SpriteBank } from '@/engine/vfx/core/SpriteBank';
import { Family, VfxPalette } from '@/engine/vfx/core/VfxPalette';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { createPools } from './fixture';

const bank = new SpriteBank();
const sprites = new Map<string, ReturnType<SpriteBank['define']>>();
/** A picture that is filled from edge to edge. */
const sized = (width: number, height: number) => {
    const name = `${width}x${height}`;
    sprites.set(name, sprites.get(name) ?? bank.define(name, { width, height }, (canvas: IndexedCanvas) => canvas.map(() => 5)));
    return sprites.get(name)!;
};
const make = (width: number, height: number, options: Partial<ParticleOptions> = {}) =>
    new ParticleType({ sprite: sized(width, height), palettes: [0], life: [9, 9], ...options });
const NOTHING = -1;

afterEach(() => {
    viewFrame.isSolid = false;
});

describe('What the 3D view makes of a particle', () => {
    test('is a cloud for what is large, a flame for what is tall and burns on', () => {
        expect(make(16, 14).getKind(Family.Air)).toBe(CloudKind.Puff);
        expect(make(16, 14).getKind(Family.Fire)).toBe(CloudKind.Puff);
        expect(make(9, 14, { animation: Animation.Loop }).getKind(Family.Fire)).toBe(CloudKind.Flame);
        expect(make(16, 14).getKind(Family.None)).toBe(NOTHING);
        expect(make(16, 14, { animation: Animation.Still }).getKind(Family.Air)).toBe(NOTHING);
    });

    test('is foam for water that lies flat, spray for water that flies', () => {
        expect(make(16, 7).getKind(Family.Water)).toBe(CloudKind.Foam);
        expect(make(16, 14).getKind(Family.Water)).toBe(CloudKind.Water);
        expect(make(11, 6, { streak: true, gravity: 500 }).getKind(Family.Water)).toBe(CloudKind.Liquid);
        expect(make(11, 6, { streak: true, gravity: 500 }).getKind(Family.Blood)).toBe(CloudKind.Liquid);
    });

    test('are drops and lumps for what is small and falls', () => {
        const small = { gravity: 500 };
        for (const family of [Family.Water, Family.Blood, Family.Air]) {
            expect(make(3, 3, small).getKind(family)).toBe(CloudKind.Liquid);
            // Also for lumps that keep their picture while they fly.
            expect(make(5, 4, { ...small, animation: Animation.Still }).getKind(family)).toBe(CloudKind.Liquid);
        }
        // Things keep their own colours, seeds and flakes sail on the wind, and nothing falls that has no weight.
        expect(make(3, 3, small).getKind(Family.None)).toBe(NOTHING);
        expect(make(3, 3, { ...small, wind: 0.9 }).getKind(Family.Air)).toBe(NOTHING);
        expect(make(3, 3).getKind(Family.Air)).toBe(NOTHING);
        expect(make(3, 3, { ...small, single: true }).getKind(Family.Air)).toBe(NOTHING);
    });

    test('is a spark for tiny things that glow on their own', () => {
        const spark = { lit: false, gravity: 500 };
        expect(make(3, 3, spark).getShine(Family.Fire)).toBe(Shine.Trace);
        expect(make(12, 2, { ...spark, streak: true }).getShine(Family.Electric)).toBe(Shine.Trace);
        expect(make(3, 3, { gravity: 500 }).getShine(Family.Fire)).toBe(NOTHING);
        expect(make(3, 3, spark).getShine(Family.Air)).toBe(NOTHING);
    });
});

/** What reaches the painters when particles of this type and palette are drawn. */
function draw(type: ParticleType, palette: number): { count: number; looks: Partial<CloudLook>[] } {
    const { particles } = createPools(8), looks: Partial<CloudLook>[] = [];
    let count = 0;
    const batch = { addSpot: () => count++, paint: (_index: number, _sprite: unknown, look: CloudLook) => looks.push({ ...look }) } as unknown as SpriteBatch;
    Object.assign(particles, { colors: new VfxPalette() });
    particles.spawn(type, 100, 50, 100, 0, 0, 0, 1, palette);
    particles.draw(batch, batch, batch);
    return { count, looks };
}

describe('Small things that are thrown', () => {
    const palette = new VfxPalette(), crumb = make(3, 3, { gravity: 500 });

    test('tell the painter whether they are blood, lumps or water', () => {
        viewFrame.isSolid = true;
        const heatOf = (name: string) => draw(crumb, palette.row(name)).looks[0].heat;
        expect(heatOf('blood')).toBe(Thrown.Thick);
        expect(heatOf('dust')).toBe(Thrown.Crumbs);
        expect(heatOf('snow')).toBe(Thrown.Crumbs);
        expect(heatOf('water')).toBe(Thrown.Clear);
        expect(heatOf('murky')).toBe(Thrown.Clear);
    });

    test('keep that apart in the byte that the shader reads', () => {
        const batch = new SpriteBatch(4, bank, palette, BatchMode.Solid, 0);
        const read = [Thrown.Thick, Thrown.Crumbs, Thrown.Clear].map((heat) => {
            batch.begin();
            const index = batch.add(crumb.sprite, 0, palette.row('dust'), 0, 0, 0, 1, 0, 1, 0, 0);
            batch.paint(index, crumb.sprite, { kind: CloudKind.Liquid, image: 0, next: 0, share: 0, age: 0, time: 0, seed: 0, row: 0, change: 0, heat, length: 1 });
            const { array } = (batch.mesh as any).geometry.getAttribute('aLook');
            expect(array[1] & SpriteFlag.Cloud).toBe(SpriteFlag.Cloud);
            return array[2] / 255;
        });
        // The shader asks for more than 0.25 and more than 0.75.
        expect(read[0]).toBeLessThan(0.2);
        expect(Math.abs(read[1] - 0.5)).toBeLessThan(0.1);
        expect(read[2]).toBeGreaterThan(0.9);
    });

    test('are one picture each, but a handful of finer ones if they show things in their own colours', () => {
        viewFrame.isSolid = true;
        expect(draw(crumb, palette.row('dust'))).toMatchObject({ count: 1, looks: [{ kind: CloudKind.Liquid }] });
        const handful = draw(crumb, palette.row('master'));
        expect(handful.count).toBeGreaterThan(2);
        expect(handful.looks).toEqual([]);
        viewFrame.isSolid = false;
        expect(draw(crumb, palette.row('dust'))).toEqual({ count: 1, looks: [] });
        expect(draw(crumb, palette.row('master'))).toEqual({ count: 1, looks: [] });
    });
});
