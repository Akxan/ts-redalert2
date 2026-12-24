import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { BreachModule } from '@/engine/vfx/breach/BreachModule';
import { rockMap } from '@/engine/vfx/breach/RockMap';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import type { RockNote } from '@/engine/vfx/core/VfxSignals';
import { BreachCause, type CellChange } from '@/game/breach/groundTypes';
import { RockDamageEvent } from '@/game/event/RockDamageEvent';
import { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { GameEventBus } from '@/game/GameEventBus';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, type QualityTier, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene } from './fixture';
import { expectNoErrors } from './wreckFixture';
const TILE = 256, SIZE = 32, EDGE = 14, INTO = { x: 0, y: -1 } as const, OUT = { x: 0, y: -1 } as const;
function createCliffScene({ tier = EffectsQuality.High as QualityTier, is3D = true, isHidden = false, isLake = false, units = [] as any[], hull = undefined as unknown } = {}) {
    getVisualQuality().setDeviceTier(tier);
    const world = createMap(SIZE, (_rx, ry) => (ry < EDGE ? { z: 4 } : isLake ? { terrainType: TerrainType.Water } : {})), events = new GameEventBus(), scene = createScene(), group = new THREE.Group();
    scene.camera.position.set(EDGE * TILE, 0, EDGE * TILE);
    // The stones that stay ask who stands there.
    Object.assign(world.map, { getObjectsOnTile: () => [] });
    const { getObjectsOnTile } = world.map.tileOccupation;
    units.forEach((unit) => (unit.tile = world.getTile(Math.floor(unit.position.worldPosition.x / TILE), Math.floor(unit.position.worldPosition.z / TILE))));
    world.map.tileOccupation.getObjectsOnTile = (tile) => [...getObjectsOnTile(tile), ...units.filter((unit) => unit.tile === tile)];
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed: { value: 2 },
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    (system.ctx.random as any).state = 77;
    system.add(new BreachModule());
    const silent = { subscribe: () => { }, unsubscribe: () => { } };
    system.connect({
        game: {
            events, map: world.map, getWorld: () => ({ getAllObjects: () => [], onObjectSpawned: silent, onObjectRemoved: silent }),
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => (isHidden ? 0 : 1) }) },
        },
        localPlayer: { isObserver: false }, renderableManager: { getRenderableByGameObject: () => hull },
    } as unknown as MatchView);
    const { ctx } = system, notes: RockNote[] = [], stones = () => group.children.length - 1;
    ctx.signals.rock.on((note) => notes.push({ ...note }));
    if (is3D) {
        ctx.models.source = { isSimple: false, stage: { group, uniforms: { uClimate: { value: 0 }, uPixel3: { value: 1 } } }, find: () => undefined, get: () => undefined, make: () => undefined, expose: () => undefined } as any;
    }
    let time = 1000;
    const run = (seconds: number) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) system.update((time += 1000 / 60));
    };
    run(1 / 30);
    const change = (rx: number, ry: number, after: Partial<CellChange['after']>): CellChange => {
        const tile = world.getTile(rx, ry)! as any, before = { z: tile.z, rampType: tile.rampType, terrainType: tile.terrainType };
        Object.assign(tile, after);
        return { tile, before, after: { ...before, ...after } } as unknown as CellChange;
    };
    return {
        ctx, events, notes, run, stones, system,
        crack: (stage: number) => events.dispatch(new RockDamageEvent(world.getTile(13, EDGE - 1) as any, INTO, stage)),
        /** The shroud comes back over all of it. */
        cover: () => void (isHidden = true),
        /** Three cells of the edge come down to the lower ground. */
        fall: () => events.dispatch(new TerrainBreachEvent(BreachCause.Collapse, [12, 13, 14].map((rx) => change(rx, EDGE - 1, { z: 0, terrainType: TerrainType.Rubble })), world.getTile(13, EDGE - 1) as any, INTO, OUT, 1000, 1)),
        crush: () => events.dispatch(new TerrainBreachEvent(BreachCause.Crush, [12, 13, 14].map((rx) => change(rx, EDGE - 1, { terrainType: TerrainType.Gravel })), world.getTile(13, EDGE - 1) as any, INTO, OUT, 500, 1)),
        /** The same with a heap that lies in the water at its foot. */
        fallIntoLake: () => events.dispatch(new TerrainBreachEvent(BreachCause.Collapse, [EDGE - 1, EDGE].flatMap((ry) => [12, 13, 14].map((rx) => change(rx, ry, { z: 0, terrainType: TerrainType.Rubble }))),
            world.getTile(13, EDGE - 1) as any, INTO, OUT, 1000, 1)),
        breakRock: () => events.dispatch(new TerrainBreachEvent(BreachCause.Rock, [change(16, 18, { terrainType: TerrainType.Dirt })], world.getTile(16, 18) as any, { x: 0, y: 0 }, OUT, 600, 0)),
        makeRocky: () => change(16, 18, { terrainType: TerrainType.Rock1 }),
        crackRock: (stage: number) => events.dispatch(new RockDamageEvent(world.getTile(16, 18) as any, undefined, stage)),
        kinds: () => notes.splice(0).map(({ kind }) => kind),
    };
}
beforeEach(() => { expectNoErrors(); });
afterEach(() => { expectNoErrors(); });
afterAll(() => { getVisualQuality().setDeviceTier(EffectsQuality.High); });
describe('rock that breaks in a match', () => {
    test('cracks with a noise that grows, and single stones trickle', () => {
        const { crack, notes, run } = createCliffScene();
        [1, 2, 3].forEach((stage) => { crack(stage); run(2); });
        const cracks = notes.filter(({ kind }) => kind === 'crack');
        expect(cracks).toHaveLength(3);
        expect(cracks[2].size).toBeGreaterThan(cracks[0].size);
        expect(notes.some(({ kind }) => kind === 'trickle')).toBe(true);
    });
    test('falls as stones that land, trickle and go into the rubble, where only the tops of some look out', () => {
        const { fall, run, kinds, stones, ctx } = createCliffScene();
        let tremors = 0;
        ctx.signals.tremor.on(() => tremors++);
        fall();
        expect(tremors).toBe(1);
        expect(kinds()).toContain('fall');
        // The blocks are made in the next frame, when the wall still stands before them.
        run(1 / 30);
        // The blocks of the wall, and what the hit has thrown into the open.
        expect(stones()).toBe(2);
        run(4);
        expect(kinds()).toContain('thud');
        run(110);
        expect(stones()).toBe(2);
        expect(ctx.particles.count).toBe(0);
    });
    test('is not heard any more once the shroud has come back over it', () => {
        const { fall, cover, run, kinds } = createCliffScene();
        fall();
        run(0.2);
        kinds();
        cover();
        run(4);
        expect(kinds()).toEqual([]);
    });
    test('goes on being crushed while the first stones still lie there', () => {
        const { fall, crush, run, kinds, stones } = createCliffScene();
        fall();
        run(3);
        kinds();
        crush();
        expect(kinds()).toContain('crush');
        expect(stones()).toBeGreaterThanOrEqual(1);
        run(2);
    });
    test('lets the stones be heard over which something drives', () => {
        const { fall, run, notes, ctx } = createCliffScene(), size = { front: 100, rear: 100, side: 60, height: 80 };
        fall();
        run(12);
        notes.length = 0;
        const move = (ry: number, vx: number, mass: number): RockNote[] => {
            for (let i = 0; i < 120; i++) {
                ctx.bodies.meet({ x: 13.5 * TILE, y: 0, z: (ry + 0.5) * TILE, dirX: 1, dirZ: 0, vx, vz: 0 }, size as any, mass);
                run(1 / 60);
            }
            return notes.splice(0).filter(({ kind }) => kind === 'grind');
        };
        const tank = move(EDGE - 1, 200, 45), soldier = move(EDGE - 1, 80, 1);
        expect(tank.length).toBeGreaterThanOrEqual(2);
        expect(tank.length).toBeLessThanOrEqual(5);
        expect(soldier.length).toBeGreaterThanOrEqual(1);
        expect(soldier[0].size).toBeLessThan(tank[0].size / 3);
        expect(move(EDGE - 1, 0, 45)).toEqual([]);
        expect(move(EDGE + 5, 200, 45)).toEqual([]);
    });
    test('lets a tank tip over the edge and nod when it is down', () => {
        const nods: [number, number][] = [], tank = { tile: undefined as any, isSpawned: true, onBridge: false, direction: 90, isVehicle: () => true, isBuilding: () => false, isOverlay: () => false, position: { worldPosition: { x: 13.5 * TILE, y: 4 * 104.5, z: (EDGE - 0.5) * TILE } } };
        const { fall, run } = createCliffScene({ units: [tank], hull: { startRocking: (facing: number, factor: number) => nods.push([((facing % 360) + 360) % 360, factor]) } });
        fall();
        expect(nods).toHaveLength(1);
        run(0.8);
        expect(nods).toHaveLength(1);
        run(0.8);
        // Out of the cliff is along the y axis of the map, and the tank looks along the other one.
        expect(nods.map(([facing]) => facing)).toEqual([90, 270]);
        expect(nods[1][1]).toBeGreaterThan(nods[0][1]);
        tank.isSpawned = false;
        fall();
        run(2);
        expect(nods).toHaveLength(2);
    });
    test('throws up the water of a lake that it falls into, on every device and never below the shroud', () => {
        const heard = new Map<string, number[]>();
        for (const [name, options] of Object.entries({ low: { tier: EffectsQuality.Low as QualityTier }, high: {}, hidden: { isHidden: true }, dry: { isLake: false } })) {
            const { system: { ctx }, run, fallIntoLake } = createCliffScene({ isLake: true, ...options }), sizes: number[] = [];
            heard.set(name, sizes);
            ctx.signals.splash.on(({ x, z, size }) => {
                expect(ctx.ground.isAwash(x, z)).toBe(true);
                sizes.push(size);
            });
            fallIntoLake();
            run(0.3);
            expect(sizes.filter((size) => size > 2)).toEqual([]);
            run(1.8);
        }
        const large = (name: string) => heard.get(name)!.filter((size) => size >= 2.2).length;
        // Five sides of the new bank lie at the water.
        expect(large('low')).toBeGreaterThanOrEqual(2);
        expect(large('high')).toBeGreaterThan(large('low'));
        expect(large('high')).toBeLessThanOrEqual(72);
        // One of them is heard above all others.
        expect(heard.get('high')!.filter((size) => size > 4.5)).toHaveLength(1);
        expect(heard.get('hidden')).toEqual([]);
        expect(large('dry')).toBe(0);
    });
    test('breaks rocky ground', () => {
        const { makeRocky, crackRock, breakRock, run, kinds } = createCliffScene();
        makeRocky();
        crackRock(1);
        crackRock(2);
        run(0.5);
        expect(kinds()).toEqual(expect.arrayContaining(['crack', 'split']));
        breakRock();
        run(1);
        expect(kinds()).toContain('split');
    });
    test('keeps the scars of bullets where they hit a wall, also in its hollows, until it falls', () => {
        for (const [tier, more] of [[EffectsQuality.High, 1], [EffectsQuality.Minimal, 0]] as [QualityTier, number][]) {
            const { ctx, fall, run, stones, system } = createCliffScene({ tier }), scars = () => (system.find('breach') as any).scene.scars, before = stones();
            const shot = { x: 13.5 * TILE, y: 60, z: EDGE * TILE - 30, nx: 0, ny: 0, nz: 1, rx: 13, ry: EDGE - 1 };
            ctx.signals.rockShot.emit(shot);
            expect(stones() - before).toBe(more);
            expect(scars()?.count ?? 0).toBe(more);
            fall();
            run(0.1);
            expect(scars()?.count ?? 0).toBe(0);
        }
    });
    test('works on every device and in the classic view, with solid stones only where there is room for them', () => {
        for (const tier of [EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.Medium, EffectsQuality.High, EffectsQuality.Ultra] as QualityTier[]) {
            for (const is3D of [true, false]) {
                const { crack, fall, crush, run, stones, kinds } = createCliffScene({ tier, is3D });
                crack(3);
                fall();
                run(1 / 30);
                is3D && expect(stones()).toBe(tier === EffectsQuality.Minimal ? 0 : 2);
                run(1);
                crush();
                run(1);
                expect(kinds()).toEqual(expect.arrayContaining(['crack', 'fall', 'crush']));
            }
        }
    });
    test('draws fissures and solid stones into the pictures of the classic view, and takes them back', () => {
        const { crack, fall, crackRock, breakRock, makeRocky, run, ctx } = createCliffScene({ is3D: false });
        run(1);
        const fissures = ctx.root.children.find((child: any) => child.geometry?.attributes.aFrom && child.renderOrder === -0.45) as any;
        const solid = ctx.root.children.find(({ children }) => children.some(({ userData }) => userData.solid)) as THREE.Group;
        const count = () => (fissures.visible ? fissures.geometry.instanceCount : 0);
        expect(count()).toBe(0);
        const seen = [1, 2, 3].map((stage) => { crack(stage); run(1.5); return count(); });
        expect(seen[0]).toBeGreaterThan(3);
        expect(seen[1]).toBeGreaterThan(seen[0]);
        expect(seen[2]).toBeGreaterThan(seen[1]);
        fall();
        run(1);
        expect(count()).toBe(0);
        // The first mesh only has the shader built, the others are the wall and what has flown out of it.
        expect(solid.children).toHaveLength(3);
        const { surface } = solid.children[1].userData.solid;
        expect(surface.fragmentShader).toContain('uLit');
        expect(surface.fragmentShader).not.toContain('outShape');
        makeRocky();
        crackRock(1);
        run(1);
        expect(count()).toBeGreaterThan(3);
        breakRock();
        run(1);
        expect(count()).toBe(0);
    });
    test('shows and tells nothing below the shroud', () => {
        const { crack, fall, crush, run, notes, stones, ctx } = createCliffScene({ isHidden: true });
        crack(3);
        fall();
        run(1);
        crush();
        run(1);
        expect(notes).toEqual([]);
        expect(stones()).toBe(0);
        expect(ctx.particles.count).toBe(0);
    });
    test('survives a change of the view and of the quality in the middle of a fall', () => {
        const { fall, crush, run, ctx } = createCliffScene();
        fall();
        run(0.6);
        const { source } = ctx.models;
        ctx.models.source = undefined;
        run(0.5);
        crush();
        ctx.models.source = source;
        run(0.5);
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        run(0.5);
    });
    test('goes on falling when the device gets less to do', () => {
        const { fall, run, stones, ctx } = createCliffScene();
        fall();
        run(1);
        const count = stones(), blocks = () => [...ctx.bodies.heavies].map((heavy: any) => heavy.stones?.length ?? 0).reduce((sum, one) => sum + one, 0), before = blocks();
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        run(1 / 60);
        expect(stones()).toBe(count);
        expect(blocks()).toBeGreaterThan(before * 0.9);
        run(70);
        expect(blocks()).toBe(0);
        getVisualQuality().setDeviceTier(EffectsQuality.High);
    });
    test('forgets everything when the match is over', () => {
        const { crack, fall, run, system, stones } = createCliffScene();
        crack(2);
        fall();
        run(0.5);
        system.dispose();
        expect(stones()).toBeLessThanOrEqual(0);
        expect(() => rockMap.update(0.1)).not.toThrow();
    });
});
