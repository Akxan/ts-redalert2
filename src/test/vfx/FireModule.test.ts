import { afterEach, describe, expect, test } from 'bun:test';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { EventType } from '@/game/event/EventType';
import { FireModule } from '@/engine/vfx/fire/FireModule';
import { WreckModule } from '@/engine/vfx/wreck/WreckModule';
import type { QualityTier } from '@/performance/quality/VisualQuality';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { createFireScene, createTree } from './fireFixture';
import { createObject, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const TIERS = [1, 2, 3, 4, 5] as QualityTier[];
const MIDDLE = 12.5 * TILE;
const FLAMES = { weapon: { warhead: { rules: { infDeath: InfDeathType.Fire } } } };

describe('a tree that burns in the match', () => {
    test('burns, breaks and leaves a stump on every kind of device', () => {
        for (const tier of TIERS) {
            for (const name of ['TREE01', 'TREE02', 'POLE01']) {
                const { module, hidden, burnDown, run, listen, ctx, count } = createFireScene({ tier });
                const fires = listen(ctx.signals.fire);
                const crashes = listen(ctx.signals.clatter);
                burnDown(createTree(12, 12, name));
                expect(hidden).toEqual(new Set([`${name} main`, `${name} shadow`]));
                expect(fires[0]).toMatchObject({ x: MIDDLE, z: MIDDLE, seconds: 11 });
                run(5);
                expect(module.state.treeAt(12, 12)).toMatchObject({ rx: 12, ry: 12, burning: 0, charred: 1, fall: 1, isStump: false });
                expect(crashes).toHaveLength(1);
                expect(count().trees).toBe(1);
                expect(count().decals).toBeGreaterThan(1);
                run(16);
                expect(module.state.treeAt(12, 12)).toMatchObject({ isStump: true, burning: 0 });
                expect(count().trees).toBe(0);
            }
        }
    });

    test('shows more flames the farther the fire has come', () => {
        const { fires, run, count } = createFireScene();
        const fire = { tree: createTree(12, 12), steps: 20, stepsLeft: 20 };
        fires.push(fire);
        run(0.5);
        expect(count()).toMatchObject({ flames: 0, trees: 1, particles: 0 });
        const flames = [18, 15, 11].map((stepsLeft) => {
            fire.stepsLeft = stepsLeft;
            run(1.5);
            return count().flames;
        });
        expect(flames[0]).toBeGreaterThan(0);
        expect(flames[1]).toBeGreaterThan(flames[0]);
        expect(flames[2]).toBeGreaterThan(flames[1]);
        expect(count().particles).toBeGreaterThan(10);
    });

    test('stands still while the match is paused', () => {
        const { fires, run, speed, count, module } = createFireScene();
        fires.push({ tree: createTree(12, 12), steps: 20, stepsLeft: 8 });
        run(2);
        speed.value = 0;
        run(0.1);
        const before = { ...count(), ...module.state.treeAt(12, 12) };
        run(3);
        expect({ ...count(), ...module.state.treeAt(12, 12) }).toEqual(before);
        expect(before.flames).toBeGreaterThan(0);
    });

    test('lights the ground around it when it stands in full flames', () => {
        const { fires, run, parts } = createFireScene({ spec: () => ({ terrainType: TerrainType.Pavement }) });
        const fire = { tree: createTree(12, 12), steps: 20, stepsLeft: 20 };
        fires.push(fire);
        run(1);
        expect(parts.stage.lights.count).toBe(0);
        fire.stepsLeft = 11;
        run(2);
        expect(parts.stage.lights.count).toBe(1);
    });

    test('is neither seen nor heard in the shroud, but known when it comes to light', () => {
        let isDark = true;
        const { fires, run, kill, count, listen, ctx, module, hidden } = createFireScene({ isHidden: () => isDark });
        const heard = [listen(ctx.signals.fire), listen(ctx.signals.clatter)];
        const [oak, fir] = [createTree(12, 12), createTree(14, 12, 'TREE02')];
        fires.push({ tree: oak, steps: 20, stepsLeft: 6 }, { tree: fir, steps: 20, stepsLeft: 1 });
        run(3);
        kill(fir);
        run(4);
        expect(count()).toEqual({ particles: 0, decals: 0, flames: 0, trees: 0 });
        expect(heard).toEqual([[], []]);
        isDark = false;
        run(0.2);
        expect(count().trees).toBe(2);
        expect(count().flames).toBeGreaterThan(0);
        expect(hidden).toContain('TREE01 main');
        expect(module.state.treeAt(14, 12)).toMatchObject({ fall: 1, charred: 1 });
    });

    test('gets its own picture back when the effects end', () => {
        const { fires, run, kill, hidden, system, ctx } = createFireScene();
        const [oak, fir] = [createTree(12, 12), createTree(14, 12, 'TREE02')];
        fires.push({ tree: oak, steps: 20, stepsLeft: 6 }, { tree: fir, steps: 20, stepsLeft: 1 });
        run(3);
        kill(fir);
        run(1);
        expect(hidden.size).toBe(4);
        const before = ctx.root.children.length;
        system.dispose();
        // The match has taken the one that died away with all its pictures.
        expect([...hidden].filter((name) => name.startsWith('TREE01'))).toEqual([]);
        expect(ctx.root.children.length).toBeLessThan(before);
    });

    test('burns without a picture in the files too', () => {
        const { burnDown, run, hidden, count, listen, ctx, module } = createFireScene();
        const heard = listen(ctx.signals.clatter);
        const tree = createTree(12, 12, 'TREE99');
        burnDown(tree);
        run(3);
        expect(hidden).toEqual(new Set(['TREE99 shadow']));
        expect(count().trees).toBe(0);
        expect(heard).toHaveLength(1);
        expect(module.state.treeAt(12, 12)).toMatchObject({ fall: 1 });
    });

    test('has all its marks in other lands, in snow, wind and rain', () => {
        for (const theater of [TheaterType.Snow, TheaterType.Urban, TheaterType.Desert]) {
            const { burnDown, run, ctx, count, module } = createFireScene({ theater, hasTerrain: true });
            Object.assign(ctx.wind, { x: 600, z: -200 });
            Object.assign(ctx.weather, { rain: 0.7, wetness: 0.8, snow: 0.5, snowfall: 0.2 });
            burnDown(createTree(12, 12));
            run(4);
            expect(count().decals).toBeGreaterThan(1);
            expect(module.state.grass.charredAt(MIDDLE, MIDDLE)).toBeGreaterThan(0.9);
        }
    });
});

describe('a tree that dies', () => {
    const start = (options: Parameters<typeof createFireScene>[0] = {}) => {
        const wreck = new WreckModule();
        const scene = createFireScene({ others: [wreck], ...options });
        const falling = () => ((wreck as any).tools.trees as { count: number }).count;
        return { ...scene, falling };
    };

    test('in flames belongs to the fire, all others to the wrecks', () => {
        const { fires, kill, run, falling, count, module } = start();
        const [burnt, shot, melted] = [createTree(10, 12), createTree(12, 12), createTree(14, 12)];
        fires.push({ tree: burnt, steps: 20, stepsLeft: 1 });
        run(3);
        kill(burnt);
        run(1 / 60);
        expect([count().trees, falling()]).toEqual([1, 0]);
        kill(shot, { obj: createObject('Vehicle', 12.5, 20) });
        run(1 / 60);
        expect([count().trees, falling()]).toEqual([1, 1]);
        kill(melted, FLAMES);
        run(1 / 60);
        expect([count().trees, falling()]).toEqual([2, 1]);
        run(4);
        const { state } = module;
        expect(state.treeAt(10, 12)).toMatchObject({ charred: 1, fall: 1 });
        expect(state.treeAt(12, 12)).toMatchObject({ charred: 0, burning: 0, fallX: 0, fallZ: -1, fall: 1 });
        expect(state.treeAt(14, 12)!.charred).toBeGreaterThan(0.6);
        expect([...state.changedTrees()].map(({ rx }) => rx)).toEqual([10, 12, 14]);
        expect(state.treeAt(13, 12)).toBeUndefined();
    });

    test('of lightning burns, but not when it is of metal', () => {
        const { ctx, kill, run, falling, count, module } = start();
        kill(createTree(12, 12), {});
        kill(createTree(13, 12, 'SIGN01', { art: { imageName: 'pole01', paletteType: 0 } }), {});
        kill(createTree(16, 12), {});
        ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 1.3, kind: 'electric' });
        run(1 / 60);
        expect([count().trees, falling()]).toEqual([1, 2]);
        run(3);
        expect([12, 13, 16].map((rx) => module.state.treeAt(rx, 12)!.charred > 0.5)).toEqual([true, false, false]);
    });

    test('falls away from the explosion that is reported after it', () => {
        const { ctx, kill, run, module } = start();
        kill(createTree(12, 12), { obj: createObject('Vehicle', 12.5, 20) });
        ctx.signals.blast.emit({ x: MIDDLE - 200, y: 0, z: MIDDLE, power: 1, kind: 'shell' });
        run(1 / 60);
        expect(module.state.treeAt(12, 12)).toMatchObject({ fallX: 1, fallZ: 0 });
    });

    test('burnt through goes with the wind', () => {
        const { ctx, fires, kill, run, module } = start();
        Object.assign(ctx.wind, { x: 0, z: 300 });
        const trees = [9, 11, 13, 15].map((rx) => createTree(rx, 12));
        fires.push(...trees.map((tree) => ({ tree, steps: 20, stepsLeft: 1 })));
        run(3);
        trees.forEach((tree) => kill(tree));
        run(1 / 60);
        for (const { rx, fallX, fallZ } of module.state.changedTrees()) {
            expect({ rx, isWithWind: fallZ > 0.7, isUnit: Math.abs(Math.hypot(fallX, fallZ) - 1) < 1e-6 }).toEqual({ rx, isWithWind: true, isUnit: true });
        }
    });

    test('has a state in matches without fires too', () => {
        const { kill, run, module, falling } = start({ hasTreeFires: false });
        kill(createTree(12, 12), { obj: createObject('Vehicle', 12.5, 20) });
        run(3);
        expect(module.state.treeAt(12, 12)).toMatchObject({ burning: 0, charred: 0, fall: 1 });
        kill(createTree(14, 12), { obj: createObject('Vehicle', 12.5, 20), ...FLAMES });
        run(3);
        expect(module.state.treeAt(14, 12)!.charred).toBeGreaterThan(0.5);
        expect(falling()).toBe(0);
    });

    test('with a whole wood at once does not end anything', () => {
        const { ctx, kill, run, module } = start({ size: 40 });
        for (let i = 0; i < 200; i++) {
            kill(createTree(5 + (i % 25), 5 + Math.floor(i / 25)), i % 2 ? FLAMES : undefined);
        }
        ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 6, kind: 'nuke' });
        run(3);
        expect([...module.state.changedTrees()]).toHaveLength(24);
    });

    test('or was erased, and other things leave no trace', () => {
        const { kill, run, module } = start();
        kill({ ...createTree(12, 12), isSpawned: false });
        kill(createObject('Vehicle', 14, 12));
        run(1);
        expect([...module.state.changedTrees()]).toEqual([]);
    });
});

describe('grass in a match', () => {
    test('catches fire from napalm beside a tree and from bullets now and then', () => {
        const { ctx, events, run, parts, count } = createFireScene();
        const shoot = (bullets: boolean) => events.dispatch({
            type: EventType.WarheadDetonate, target: { rules: { bullets } }, position: { x: MIDDLE, y: 0, z: MIDDLE }, isLightningStrike: false,
        } as any);
        for (let i = 0; i < 500; i++) {
            shoot(false);
        }
        run(2);
        expect(parts.grass.cells.count).toBe(0);
        for (let i = 0; i < 4000; i++) {
            shoot(true);
        }
        run(2);
        expect(parts.grass.cells.count).toBeGreaterThan(0);
        events.dispatch({ type: EventType.WarheadDetonate, target: undefined, position: { x: 1, y: 0, z: 1 }, isLightningStrike: true } as any);
        ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 1, kind: 'fire' });
        run(6);
        expect(count().flames).toBeGreaterThan(10);
        expect(parts.burnt.count).toBeGreaterThan(3);
    });

    test('does not catch fire from bullets that a boulder stops', () => {
        const { events, run, parts, world: { map } } = createFireScene(), tile = map.tiles.getByMapCoords(Math.floor(MIDDLE / TILE), Math.floor(MIDDLE / TILE))!;
        const { getObjectsOnTile } = map.tileOccupation, boulder = { isOverlay: () => true, rules: { isARock: true } } as any;
        map.tileOccupation.getObjectsOnTile = (one) => (one === tile ? [boulder] : getObjectsOnTile(one));
        for (let i = 0; i < 4000; i++) {
            events.dispatch({ type: EventType.WarheadDetonate, target: { rules: { bullets: true } }, position: { x: MIDDLE, y: 0, z: MIDDLE }, isLightningStrike: false } as any);
        }
        run(2);
        expect(parts.grass.cells.count).toBe(0);
    });

    test('tells others about every cell', () => {
        const { ctx, run, module: { state } } = createFireScene();
        const { grass } = state;
        const before = grass.version;
        ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 1, kind: 'fire' });
        expect(grass.version).toBeGreaterThan(before);
        const cell = grass.changedAt(grass.version)!;
        const [x, z] = [((cell % grass.width) + 0.5) * grass.cellSize, (Math.floor(cell / grass.width) + 0.5) * grass.cellSize];
        expect(grass.burningAt(x, z)).toBe(1);
        run(6);
        expect(grass.burningAt(x, z)).toBe(0);
        expect(grass.charredAt(x, z)).toBeGreaterThan(0.9);
        expect(grass.texels[cell * 2 + 1]).toBeGreaterThan(240);
    });

    test('burns on the test page without a match', () => {
        const { ctx, parts } = createFireScene();
        const module = new FireModule();
        module.init(ctx);
        ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 1, kind: 'fire' });
        for (let i = 0; i < 100; i++) {
            module.update({ dt: 0.03, time: i * 0.03, realDt: 0.03 });
        }
        expect((module as any).grass.cells.count + (module as any).burnt.count).toBeGreaterThan(3);
        expect(parts.grass.cells.count).toBeGreaterThan(0);
        module.dispose();
    });

    test('changes nothing when the quality changes while all burns', () => {
        const { ctx, fires, run, module } = createFireScene();
        fires.push({ tree: createTree(12, 12), steps: 20, stepsLeft: 10 });
        ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 2, kind: 'fire' });
        for (const tier of [...TIERS, ...[...TIERS].reverse()]) {
            getVisualQuality().setDeviceTier(tier);
            run(0.5);
        }
        expect(module.state.treeAt(12, 12)!.burning).toBe(1);
    });
});
