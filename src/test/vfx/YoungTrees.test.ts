import { describe, expect, test } from 'bun:test';
import { Quaternion, Vector3 } from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { GroundZeros } from '@/engine/vfx/core/GroundZeros';
import type { VfxContext, VfxWorld } from '@/engine/vfx/core/VfxContext';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { YoungTrees } from '@/engine/vfx/regrowth/YoungTrees';
import { SAPLING_REST, SAPLING_SECONDS } from '@/engine/vfx/terrain/turf/turfRules';
import { createBuilding, createMap } from './fixture';

const PLACE = { x: 8.5 * 256, z: 8.5 * 256 };

function createForest() {
    const world = createMap(16), ground = new GroundModel(world.map, TheaterType.Temperate);
    const shown = new Set<any>(), state = { turf: 1, water: 0, version: 1 };
    let blast = (_: unknown) => { }, destroy = (_: unknown) => { };
    const zeros = new GroundZeros();
    const ctx = {
        ground, zeros, random: new VfxRandom(5), source: { map: world.map }, weather: { snow: 0 }, view: { contains: () => true },
        terrain: { turfAt: () => state.turf, waterAt: () => state.water }, signals: { blast: { on: (listener: typeof blast) => (blast = listener) } },
        models: {
            get version() { return state.version; },
            make: (name: string) => {
                const figure = { name, place: new Vector3(), turn: new Quaternion(), scale: 0, opacity: 1, isVisible: false, isInView: false, face: () => { }, model: { def: {} } };
                shown.add(figure);
                return figure;
            },
            remove: (figure: unknown) => shown.delete(figure),
        },
    } as unknown as VfxContext;
    const trees = new YoungTrees(ctx);
    trees.limit(20, 1);
    trees.connect({ on: (_: unknown, listener: typeof destroy) => (destroy = listener), game: { map: world.map }, isRevealed: () => true } as unknown as VfxWorld);
    const run = (seconds: number) => {
        for (let i = 0; i < seconds * 10; i++) {
            trees.update(0.1);
        }
    };
    const fell = (name = 'TREE05') => destroy({ target: { isTerrain: () => true, name, art: { imageName: name }, position: { worldPosition: PLACE } } });
    return { ...world, zeros, trees, shown, state, run, fell, explode: (away: number, power = 1) => blast({ x: PLACE.x + away, z: PLACE.z, power }) };
}
function createTank(x: number, z: number) {
    return { isVehicle: () => true, isBuilding: () => false, isOverlay: () => false, rules: {}, art: {}, position: { worldPosition: { x, z } } } as any;
}

describe('young trees', () => {
    test('come up beside the stump after a while, and end smaller than the old tree', () => {
        const { trees, shown, run, fell } = createForest();
        fell('SIGN01');
        expect(trees.count).toBe(0);
        fell();
        run(SAPLING_REST - 10);
        expect(shown.size).toBe(0);
        run(30);
        const [young] = shown;
        expect(young.name).toBe('TREE05');
        const small = young.scale;
        run(SAPLING_SECONDS * 1.4);
        expect(young.scale).toBeGreaterThan(small * 3);
        expect(young.scale).toBeLessThan(0.6);
        expect(young.isVisible).toBe(true);
    });

    test('wait for peace, and need living ground', () => {
        const { shown, state, run, fell, explode } = createForest();
        fell();
        for (let i = 0; i < 5; i++) {
            run(SAPLING_REST * 0.6);
            explode(700);
        }
        expect(shown.size).toBe(0);
        state.turf = 0.2;
        run(SAPLING_REST * 2);
        expect(shown.size).toBe(0);
        state.turf = 1;
        run(20);
        expect(shown.size).toBe(1);
    });

    test('do not come up in the pond of a crater', () => {
        const { shown, state, run, fell } = createForest();
        state.water = 12;
        fell();
        run(SAPLING_REST * 2);
        expect(shown.size).toBe(0);
        state.water = 1;
        run(20);
        expect(shown.size).toBe(1);
    });

    test('are broken by vehicles, lie there for a while and come up once more', () => {
        const { trees, shown, run, fell, place } = createForest();
        fell();
        run(SAPLING_REST + 200);
        expect(shown.size).toBe(1);
        const tank = createTank(PLACE.x + 60, PLACE.z);
        place(tank, [[8, 8]], true);
        run(1);
        place(tank, [[8, 8]], false);
        expect(shown.size).toBe(1);
        run(60);
        expect(shown.size).toBe(0);
        expect(trees.count).toBe(1);
        run(SAPLING_REST);
        expect(shown.size).toBe(1);
    });

    test('never come up in the hole of one of the strongest explosions', () => {
        const { zeros, trees, shown, run, fell } = createForest();
        fell();
        run(SAPLING_REST + 60);
        expect(shown.size).toBe(1);
        zeros.strike({ x: PLACE.x + 300, y: 0, z: PLACE.z }, 12, 900);
        expect(shown.size).toBe(0);
        expect(trees.count).toBe(0);
    });

    test('give way to buildings, and to a lower quality', () => {
        const { trees, shown, run, fell, place } = createForest();
        fell();
        run(SAPLING_REST + 60);
        place(createBuilding(2), [[8, 8]], true);
        run(2);
        expect(shown.size).toBe(0);
        expect(trees.count).toBe(0);
        const other = createForest();
        other.fell();
        other.run(SAPLING_REST + 60);
        other.trees.limit(0, 1);
        expect(other.shown.size).toBe(0);
    });
});
