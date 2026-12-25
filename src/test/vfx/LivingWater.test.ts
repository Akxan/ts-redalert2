import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { LightGrid, NEUTRAL_TINT } from '@/engine/vfx/core/LightGrid';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { RIPPLE_CELL } from '@/engine/vfx/terrain/water/Ripples';
import { WaterLight } from '@/engine/vfx/terrain/water/WaterLight';
import { GameEventBus } from '@/game/GameEventBus';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { LocomotorType } from '@/game/type/LocomotorType';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode, type QualityTier } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { createLighting, createMap, createScene } from './fixture';

const SIZE = 24;
const errors = spyOn(console, 'error').mockImplementation(() => { });
const setTier = (tier: QualityTier) => getVisualQuality().setDeviceTier(tier);
afterEach(() => {
    errors.mockClear();
    setTier(EffectsQuality.High);
});
/** Middle of a tile in world units. */
const at = (n: number) => (n + 0.5) * 256;

interface Push {
    from: { x: number; z: number };
    x: number;
    z: number;
    radius: number;
    height: number;
    foam: number;
}
/** Stands in for the graphics card: writes down how the water is pushed in every step of the waves. */
class FakeRenderer {
    steps: Push[][] = [];
    failure?: Error;
    extensions = { has: (_name: string) => true };
    properties = { get: () => ({ currentProgram: { isReady: () => true } }) };
    getContext = () => ({ isContextLost: () => false, getProgramParameter: () => true });
    compile(): void { }
    getRenderTarget = () => null;
    setRenderTarget(): void { }
    render(scene: THREE.Scene): void {
        if (this.failure) {
            throw this.failure;
        }
        const { uCount, uCorner, uPaths, uPushes } = ((scene.children[0] as THREE.Mesh).material as THREE.RawShaderMaterial).uniforms;
        const toWorld = (column: number, row: number) => {
            const across = ((column + uCorner.value.x) * RIPPLE_CELL) / Math.SQRT1_2;
            const up = ((row + uCorner.value.y) * RIPPLE_CELL) / Math.SQRT1_2;
            return { x: (across - up) / 2, z: (-across - up) / 2 };
        };
        this.steps.push(Array.from({ length: uCount.value }, (_, i) => {
            const { x: startX, y: startY, z: endX, w: endY } = uPaths.value[i];
            const { x: radius, y: height, z: foam } = uPushes.value[i];
            return { from: toWorld(startX, startY), ...toWorld(endX, endY), radius: radius * RIPPLE_CELL, height, foam };
        }));
    }
}
/** The ground of a map with a sea from column `coast` on. */
function createSea(coast = 8) {
    const world = createMap(SIZE, (rx) => ({ terrainType: rx < coast ? TerrainType.Clear : TerrainType.Water }));
    const scene = createScene();
    scene.camera.position.set(at(12), 0, at(12));
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed: { value: 2 },
        settings: { weather: new BoxedVar(WeatherMode.Random), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const { ctx } = system;
    const renderer = new FakeRenderer();
    const units: ReturnType<typeof createUnit>[] = [];
    system.add(new TerrainModule());
    system.connect({
        game: {
            events: new GameEventBus(), map: world.map,
            getWorld: () => ({
                getAllObjects: () => units,
                onObjectSpawned: new EventDispatcher().asEvent(), onObjectRemoved: new EventDispatcher().asEvent(),
            }),
        },
        theater: { tileSets: { getTile: () => undefined }, isoPalette: { getColor: () => ({ r: 0, g: 0, b: 0 }) } },
        renderer: { getWebGLRenderer: () => renderer },
    } as unknown as MatchView);
    let time = 1000;
    const run = (seconds: number, move: () => void = () => { }) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            move();
            system.update((time += 1000 / 60));
        }
    };
    run(0.1);
    const find = () => ctx.root.getObjectByName('vfx_water');
    const uniforms = () => ((find()!.children[0] as THREE.Mesh).material as THREE.RawShaderMaterial).uniforms;
    return { system, ctx, scene, renderer, units, run, find, uniforms };
}
function createUnit(locomotor: LocomotorType, x: number, z: number, zone = ZoneType.Water) {
    return {
        name: LocomotorType[locomotor], rules: { locomotor }, isSpawned: true, zone, direction: 90, position: { worldPosition: { x, y: 0, z } },
        isTechno: () => true, isVehicle: () => true, isInfantry: () => false, isAircraft: () => false, isBuilding: () => false,
    };
}

describe('the painted water', () => {
    test('covers the water of the map, a dry map gets none', () => {
        expect(createSea().find()!.visible).toBe(true);
        expect(createSea(SIZE).find()).toBeUndefined();
        expect(errors).not.toHaveBeenCalled();
    });

    test('is neither shown nor prepared at the lowest quality', () => {
        setTier(EffectsQuality.Minimal);
        const { find, run } = createSea();
        expect(find()).toBeUndefined();
        setTier(EffectsQuality.Low);
        run(0.1);
        expect(find()!.visible).toBe(true);
        setTier(EffectsQuality.Minimal);
        run(0.1);
        expect(find()!.visible).toBe(false);
    });

    test('has a value for everything its shaders ask for', () => {
        const { find } = createSea();
        const materials = new Set(find()!.children.map((mesh) => (mesh as THREE.Mesh).material as THREE.RawShaderMaterial));
        expect(materials.size).toBe(2);
        for (const { vertexShader, fragmentShader, uniforms } of materials) {
            for (const [, name] of `${vertexShader}\n${fragmentShader}`.matchAll(/^uniform .*?(\w+)(?:\[\d+\])?;$/gm)) {
                expect([name, name in uniforms || ['projectionMatrix', 'modelViewMatrix'].includes(name)]).toEqual([name, true]);
            }
        }
    });

    test('goes when something in it fails, says so once and lets the other effects live', () => {
        const { system, ctx, renderer, find, run } = createSea();
        renderer.failure = new Error('test');
        ctx.signals.blast.emit({ x: at(16), y: 0, z: at(12), power: 1, kind: 'shell' });
        run(1);
        expect(find()).toBeUndefined();
        expect(ctx.root.getObjectByName('vfx_terrain')!.visible).toBe(true);
        expect(errors).toHaveBeenCalledTimes(1);
        expect(errors.mock.calls[0][1]).toBe(renderer.failure);
        expect(system.get3DObject().visible).toBe(true);
        ctx.signals.blast.emit({ x: at(16), y: 0, z: at(12), power: 1, kind: 'shell' });
        run(1);
        expect(errors).toHaveBeenCalledTimes(1);
    });

    test('leaves nothing on the graphics card', () => {
        const { system, find, uniforms } = createSea();
        const parts: THREE.EventDispatcher<any>[] = [];
        for (const mesh of find()!.children as THREE.Mesh[]) {
            parts.push(mesh.geometry, mesh.material as THREE.Material);
        }
        parts.push(...Object.values(uniforms()).map(({ value }) => value).filter((value) => value instanceof THREE.Texture));
        const left = new Set(parts);
        expect(left.size).toBeGreaterThanOrEqual(6);
        for (const part of left) {
            part.addEventListener('dispose', () => left.delete(part));
        }
        system.dispose();
        expect(left.size).toBe(0);
    });
});

describe('waves', () => {
    test('run from blasts and splashes in the water, but not from those on land', () => {
        const { ctx, renderer, run } = createSea();
        run(1);
        expect(renderer.steps).toEqual([]);
        ctx.signals.blast.emit({ x: at(3), y: 0, z: at(12), power: 3, kind: 'shell' });
        ctx.signals.splash.emit({ x: at(4), y: 0, z: at(12), size: 1 });
        run(1);
        expect(renderer.steps).toEqual([]);
        ctx.signals.blast.emit({ x: at(16), y: 0, z: at(10), power: 1, kind: 'shell' });
        ctx.signals.splash.emit({ x: at(18), y: 0, z: at(10), size: 1 });
        ctx.signals.ripple.emit({ x: at(20), z: at(10), radius: 50, height: 9 });
        run(0.2);
        const [blast, splash, ripple] = renderer.steps[2];
        expect(blast.x).toBeCloseTo(at(16), 0);
        expect(blast.z).toBeCloseTo(at(10), 0);
        // It digs a hole first, a blast a bigger one than a splinter.
        expect(blast.height).toBeLessThan(splash.height);
        expect(splash.height).toBeLessThan(0);
        expect(blast.radius).toBeGreaterThan(splash.radius);
        expect(ripple.x).toBeCloseTo(at(20), 0);
        expect(ripple.radius).toBeCloseTo(50, 3);
        run(1);
        // The water swings back.
        expect(Math.max(...renderer.steps.map((pushes) => pushes[0]?.height ?? 0))).toBeGreaterThan(0);
    });

    test('go out from ships at both ends, but not from what drives on land', () => {
        const { renderer, units, run } = createSea();
        const ship = createUnit(LocomotorType.Ship, at(12), at(12));
        const crossesBridge = createUnit(LocomotorType.Hover, at(12), at(10), ZoneType.Ground);
        const landed = createUnit(LocomotorType.Hover, at(5), at(12));
        const tank = createUnit(LocomotorType.Vehicle, at(14), at(14));
        units.push(ship, crossesBridge, landed, tank);
        run(1, () => units.forEach((unit) => (unit.position.worldPosition.x += 5)));
        const { x, z } = ship.position.worldPosition;
        const pushes = renderer.steps[renderer.steps.length - 1];
        expect(pushes).toHaveLength(2);
        const [bow, stern] = pushes;
        expect(bow.x).toBeGreaterThan(x + 50);
        expect(stern.x).toBeLessThan(x - 50);
        expect(bow.z).toBeCloseTo(z, 0);
        expect(bow.height).toBeGreaterThan(0);
        // The screw churns the water, the bow only throws a little foam.
        expect(stern.foam).toBeGreaterThan(bow.foam);
    });

    test('lap at the hull of a ship that has stopped, but not at a hovercraft', () => {
        const { renderer, units, run } = createSea();
        const ship = createUnit(LocomotorType.Ship, at(14), at(12));
        units.push(ship, createUnit(LocomotorType.Hover, at(12), at(15)));
        const last = () => renderer.steps[renderer.steps.length - 1];
        run(1, () => (ship.position.worldPosition.x -= 5));
        run(0.1);
        const { x, z } = ship.position.worldPosition;
        expect(last()[0].foam).toBeLessThan(0.2);
        run(2);
        const [hull, skirt] = last();
        expect(hull.foam).toBeGreaterThan(0.5);
        // From the stern to the bow, which points to the upper left of the screen.
        expect(hull.from.x).toBeGreaterThan(x + 100);
        expect(hull.x).toBeLessThan(x - 100);
        expect(hull.z).toBeCloseTo(z, 0);
        expect(skirt.foam).toBe(0);
        const heights = renderer.steps.slice(-60).map(([{ height }]) => height);
        expect(Math.min(...heights)).toBeLessThan(0);
        expect(Math.max(...heights)).toBeGreaterThan(0);
    });

    test('do not come from a ship that is carried somewhere else', () => {
        const { renderer, units, run } = createSea();
        const ship = createUnit(LocomotorType.Ship, at(12), at(12));
        units.push(ship);
        run(0.5);
        const before = renderer.steps.length;
        expect(before).toBeGreaterThan(5);
        ship.position.worldPosition.x = at(14);
        run(0.1);
        const pushes = renderer.steps.slice(before).flat();
        expect(pushes.length).toBeGreaterThan(0);
        expect(pushes.every(({ from, height }) => Math.abs(from.x - at(14)) < 200 && Math.abs(height) < 1)).toBe(true);
    });

    test('cost nothing once the water is calm again', () => {
        const { ctx, renderer, uniforms, run } = createSea();
        ctx.signals.splash.emit({ x: at(16), y: 0, z: at(12), size: 1 });
        run(1);
        expect(renderer.steps.length).toBeGreaterThan(20);
        expect(uniforms().uRippleGrid.value.z).toBeGreaterThan(100);
        run(20);
        const steps = renderer.steps.length;
        run(5);
        expect(renderer.steps).toHaveLength(steps);
        expect(uniforms().uRippleGrid.value.toArray()).toEqual([0, 0, 1, 1]);
    });

    test('stay with their place on the map when the view moves, and fill it at every zoom', () => {
        const { ctx, scene, uniforms, run } = createSea();
        ctx.signals.splash.emit({ x: at(16), y: 0, z: at(12), size: 1 });
        run(0.2);
        const before = uniforms().uRippleGrid.value.clone();
        scene.camera.position.x += 333;
        run(0.1);
        const grid = uniforms().uRippleGrid.value;
        // The field scrolls in whole cells, or the waves would blur.
        expect([grid.x, grid.y].every(Number.isInteger)).toBe(true);
        expect(grid.x - before.x).toBeCloseTo((333 * Math.SQRT1_2) / RIPPLE_CELL, -0.4);
        expect([grid.z, grid.w]).toEqual([before.z, before.w]);
        scene.camera.zoom = 2;
        run(0.1);
        expect(grid.z).toBeLessThan(before.z);
        scene.camera.zoom = 0.1;
        run(0.1);
        expect(grid.z).toBeGreaterThan(before.z);
        expect(Math.max(grid.z, grid.w)).toBeLessThanOrEqual(768);
    });

    test('stay within their pools in a great battle', () => {
        const { ctx, renderer, units, run } = createSea();
        units.push(...Array.from({ length: 60 }, (_, i) => createUnit(LocomotorType.Ship, at(9 + (i % 6)), at(8 + Math.floor(i / 6)))));
        run(1, () => {
            units.forEach((unit) => (unit.position.worldPosition.z += 3));
            ctx.signals.blast.emit({ x: at(16), y: 0, z: at(12), power: 1, kind: 'shell' });
        });
        expect(Math.max(...renderer.steps.map((pushes) => pushes.length))).toBe(32);
        expect(errors).not.toHaveBeenCalled();
    });

    test('are left out below high quality and on devices that cannot draw them', () => {
        setTier(EffectsQuality.Medium);
        const medium = createSea();
        medium.ctx.signals.splash.emit({ x: at(16), y: 0, z: at(12), size: 1 });
        medium.run(1);
        expect(medium.renderer.steps).toEqual([]);
        setTier(EffectsQuality.High);
        const old = createSea();
        old.renderer.extensions.has = () => false;
        old.ctx.signals.splash.emit({ x: at(16), y: 0, z: at(12), size: 1 });
        old.run(1);
        expect(old.renderer.steps).toEqual([]);
        expect(old.find()!.visible).toBe(true);
    });
});

describe('light on the water', () => {
    test('follows lamps and the brightness of the whole map', () => {
        const { map } = createMap(SIZE);
        const lighting = createLighting();
        let lamp = 1;
        const compute = (_type: unknown, { rx }: { rx: number }) => ({ x: lighting.color.x * (rx === 5 ? lamp : 1), y: lighting.color.y, z: lighting.color.z });
        const light = new LightGrid(SIZE, SIZE, map.tiles, { ...lighting.source, compute });
        const water = new WaterLight(new GroundModel(map, TheaterType.Temperate), light, Uint32Array.from({ length: SIZE * SIZE }, (_, i) => i));
        const red = (rx: number, ry: number) => (water.texture.image.data as Uint8Array)[(rx + ry * SIZE) * 4];
        expect([red(5, 5), red(6, 5)]).toEqual([NEUTRAL_TINT & 255, NEUTRAL_TINT & 255]);
        lamp = 2;
        lighting.listeners.forEach((listener) => listener());
        const { version } = water.texture;
        water.update();
        expect(red(5, 5)).toBeGreaterThan(160);
        expect(red(6, 5)).toBe(128);
        expect(water.texture.version).toBeGreaterThan(version);
        // A flash over the whole map reaches all of it at once, and the lamp keeps its place.
        lighting.color.x = lighting.color.y = lighting.color.z = 0.5;
        lighting.listeners.forEach((listener) => listener());
        water.update();
        expect(water.ambient.x).toBeLessThan(0.8);
        expect(red(6, 5)).toBe(128);
        expect(red(5, 5)).toBeGreaterThan(160);
    });
});
