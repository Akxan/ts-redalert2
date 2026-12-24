import * as THREE from 'three';
import { describe, expect, test } from 'bun:test';
import type { Figure } from '@/engine/view3d/model/Figure';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { breakInTwo, burnDown, capsize } from '@/engine/vfx/wreck/death/ship/fates';
import { breakHull, skinHull, tearHull, type HullArt } from '@/engine/vfx/wreck/skin/hullSkin';
import { Surface } from '@/engine/vfx/wreck/skin/SkinModel';
import type { Part } from '@/engine/vfx/wreck/solid/Solid';
import { VOXEL } from '@/engine/vfx/wreck/units';
import { WreckModule } from '@/engine/vfx/wreck/WreckModule';
import { boxCorners, createModel, FakeModels, turnOutwards } from './pieceFixture';
import { createSea, createShip, TILE } from './seaFixture';

/** A hull 460 units long and 100 wide, 28 deep and 50 high, with a tower on it. */
function createShipModel(): LoadedModel {
    const model = turnOutwards(createModel('DEST', [...boxCorners({ half: [230, 39, 50], at: [0, 11, 0] }), ...boxCorners({ half: [40, 25, 25], at: [30, 75, 0] })]));
    return { ...model, def: { ...model.def, kind: 'ship' } };
}
function finish<T>(steps: Generator<unknown, T, unknown>): T {
    for (;;) {
        const { done, value } = steps.next();
        if (done) {
            return value as T;
        }
    }
}
const createHull = (scale = 1) => finish(skinHull(createShipModel(), { scale, isPlain: false })) as HullArt;
const measure = ({ solid }: Part) => solid.size;
/** Smallest and largest place of its triangles along an axis of the solid, in world units. */
function getReach({ solid: { places }, center }: Part, axis: 0 | 1 | 2): [number, number] {
    const own = Array.from({ length: places.length / 3 }, (_, i) => (places[i * 3 + axis] + [center.x, center.y, center.z][axis]) * VOXEL);
    return [Math.min(...own), Math.max(...own)];
}

describe('the model of a ship', () => {
    test('is measured from the water up, whatever its size', () => {
        const { corners, whole } = createHull(1.5);
        const xs = corners.filter((_, i) => i % 3 === 0), ys = corners.filter((_, i) => i % 3 === 1), zs = corners.filter((_, i) => i % 3 === 2);
        expect([Math.max(...xs), Math.max(...ys), Math.min(...ys), Math.max(...zs)]).toEqual([345, 150, -42, 75].map((value) => expect.closeTo(value, 0)));
        expect(whole.solid.count).toBeGreaterThan(300);
    });

    test('breaks into two halves with decks and a wall inside', () => {
        const hull = createHull(), { bow, stern, chunks } = breakHull(hull, -60 / VOXEL, new VfxRandom(4));
        expect(getReach(bow!, 0)[1]).toBeGreaterThan(210);
        expect(getReach(bow!, 0)[0]).toBeGreaterThan(-75);
        expect(getReach(stern!, 0)[1]).toBeLessThan(-45);
        expect(chunks.length).toBeGreaterThanOrEqual(4);
        // Nothing gets lost, and the inside comes on top of it.
        const outside = [bow!, stern!, ...chunks].map((part) => {
            const { skin: { triangles, mesh } } = part.solid as any;
            return Array.from(triangles as Uint32Array).filter((i) => i < hull.voxels.skin.mesh.count).reduce((sum, i) => sum + mesh.areas[i], 0);
        }).reduce((sum, area) => sum + area, 0);
        expect(outside / measure(hull.whole)).toBeCloseTo(1, 1);
        const { skin } = bow!.solid as any, own = hull.voxels.skin.mesh.count, inside = Array.from(skin.triangles as Uint32Array).flatMap((triangle, i) => (triangle >= own ? [i] : []));
        expect(inside.length).toBeGreaterThan(40);
        for (const i of inside) {
            expect(skin.surfaces[i]).not.toBe(Surface.Clean);
            expect(Math.abs(bow!.solid.places[i * 3 + 1] + bow!.center.y) * VOXEL).toBeLessThan(50);
            expect((bow!.solid.places[i * 3 + 2] + bow!.center.z) * VOXEL).toBeLessThan(51);
        }
        expect(Math.max(...bow!.solid.glow)).toBeGreaterThan(200);
    });

    test('gets holes with hot black edges', () => {
        const { whole } = createHull(), torn = tearHull(whole, { x: 0, y: 50 / VOXEL, z: 0 }, 40 / VOXEL, new VfxRandom(4))!;
        expect(measure(torn.hull)).toBeLessThan(measure(whole));
        expect(torn.chunks.length).toBeGreaterThan(1);
        for (const chunk of torn.chunks) {
            expect(Math.hypot(chunk.center.x, chunk.center.y - 50 / VOXEL, chunk.center.z) * VOXEL).toBeLessThan(60);
        }
        const { skin, glow } = torn.hull.solid as any;
        expect(skin.surfaces.some((surface: Surface) => surface === Surface.Charred)).toBe(true);
        expect(Math.max(...glow)).toBeGreaterThan(120);
        // The one that others see is still whole.
        expect(whole.solid.skin!.surfaces).toBeUndefined();
        expect(tearHull(whole, { x: 200, y: 0, z: 0 }, 5, new VfxRandom(4))?.chunks ?? []).toHaveLength(0);
    });
});

describe('ships of the 3D view', () => {
    function createHarbour() {
        const wreck = new WreckModule(), sea = createSea({ others: [wreck] }), models = new FakeModels({ DEST: createShipModel() }), figures = new Map<object, Figure>();
        Object.assign(models, { find: (thing: object) => figures.get(thing) });
        sea.ctx.models.source = models;
        const deaths = (wreck.ships as any).deaths;
        return {
            ...sea, wreck, deaths, models,
            sail: (rx: number) => {
                const ship = createShip(rx, 20), figure = models.make('DEST')!;
                figure.scale = 1.2;
                figure.rust = 0.4;
                figure.place.set(rx * TILE + 7, -9, 20 * TILE);
                figure.face(0.6);
                figures.set(ship, figure);
                return { ship, figure };
            },
            hulls: () => [...models.figures].filter(({ model }) => model.source.base && Object.keys(model.def.states ?? {}).length === 1),
            count: () => sea.ctx.root.children.filter(({ name }) => name === 'vfx_hulk').length,
        };
    }

    test('go down as their own model, from where it was seen last', () => {
        const { sail, kill, run, deaths, hulls, count, hasFailed } = createHarbour();
        deaths.choose = () => capsize;
        const { ship, figure } = sail(12);
        kill(ship);
        run(0.04);
        expect(count()).toBe(0);
        const [{ shape, hulks: [hulk] }] = deaths.ships;
        expect(shape.front).toBeCloseTo(276, 0);
        expect(shape.half).toBeCloseTo(60, 0);
        expect(hulk.yaw).toBeCloseTo(0.6, 1);
        const [hull] = hulls();
        expect(hull.scale).toBe(1.2);
        expect(hull.rust).toBeCloseTo(0.4);
        expect(hull.turn.angleTo(figure.turn)).toBeLessThan(0.1);
        const bow = (each: Figure) => new THREE.Vector3(230, 0, 0).multiplyScalar(each.scale).applyQuaternion(each.turn).add(each.place);
        expect(bow(hull).distanceTo(bow(figure))).toBeLessThan(12);
        run(6);
        expect(Math.abs(hulk.motion.roll)).toBeGreaterThan(0.6);
        expect(hasFailed()).toBe(false);
    });

    test('break into halves that go down apart from each other, and nothing is left behind', () => {
        const { sail, kill, run, deaths, models, wreck, hasFailed } = createHarbour(), { solids } = (wreck as any).tools;
        deaths.choose = () => breakInTwo;
        const { ship, figure } = sail(12);
        kill(ship);
        run(0.2);
        expect(deaths.ships[0].hulks).toHaveLength(2);
        expect(deaths.figures.count).toBe(2);
        // Plates of the hull itself fly around.
        expect(solids.count).toBeGreaterThan(4);
        run(48, undefined, 15);
        expect(deaths.count).toBe(0);
        expect(deaths.figures.count).toBe(0);
        run(80, undefined, 5);
        expect(solids.count).toBe(0);
        expect([...models.figures].filter(({ model }) => model.name === 'DEST')).toEqual([figure]);
        expect(hasFailed()).toBe(false);
    });

    test('lose plates with every explosion on board', () => {
        const { sail, kill, run, deaths, hulls, hasFailed } = createHarbour();
        deaths.choose = () => burnDown;
        kill(sail(12).ship);
        run(0.05);
        const [{ hulks: [hulk] }] = deaths.ships, before = (hulk as any).skin.part.solid.size;
        run(7);
        expect((hulk as any).skin.part.solid.size).toBeLessThan(before);
        expect(hulls().length).toBeGreaterThan(0);
        expect(hasFailed()).toBe(false);
    });

    test('survive a change of the view', () => {
        const { sail, kill, run, ctx, models, deaths, hasFailed } = createHarbour();
        deaths.choose = () => breakInTwo;
        kill(sail(12).ship);
        run(1);
        ctx.models.source = undefined;
        run(1);
        models.figures.clear();
        ctx.models.source = models;
        run(0.5);
        expect(deaths.figures.count).toBe(2);
        run(48, undefined, 15);
        expect(deaths.count).toBe(0);
        expect(hasFailed()).toBe(false);
    });
});
