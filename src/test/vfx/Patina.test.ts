import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { BatchedMesh, BatchMode } from '@/engine/gfx/batch/BatchedMesh';
import { MeshBatchManager } from '@/engine/gfx/batch/MeshBatchManager';
import { PaletteBasicMaterial } from '@/engine/gfx/material/PaletteBasicMaterial';
import { SnowHold } from '@/engine/gfx/material/snowCover';
import { RenderableContainer } from '@/engine/gfx/RenderableContainer';
import { weathering, WeatheringLevel } from '@/engine/gfx/weathering/weathering';
import { NOWHERE } from '@/engine/gfx/weathering/picturePlace';
import { wearOf } from '@/engine/gfx/weathering/wearOf';
import { BatchShpBuilder } from '@/engine/renderable/builder/BatchShpBuilder';
import { ShpBuilder } from '@/engine/renderable/builder/ShpBuilder';
import { isManMade } from '@/engine/renderable/entity/map/manMade';
import { WorldScene } from '@/engine/renderable/WorldScene';
import type { VfxWorld } from '@/engine/vfx/core/VfxContext';
import { VfxSystem } from '@/engine/vfx/core/VfxSystem';
import { PatinaModule } from '@/engine/vfx/patina/PatinaModule';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createPalette, metalBox } from '../gfx/weatheringFixture';
import { createLighting, createMap, createScene } from './fixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
let system: VfxSystem | undefined;
const builders: { dispose(): void }[] = [];
afterEach(() => {
    system?.dispose();
    system = undefined;
    builders.splice(0).forEach((builder) => builder.dispose());
    getVisualQuality().setDeviceTier(EffectsQuality.High);
    ShpBuilder.clearCaches();
    expect(errors.mock.calls).toEqual([]);
});

function setUp() {
    const settings = { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) };
    system = new VfxSystem({ map: createMap(16).map, theater: TheaterType.Temperate, lighting: createLighting().source, scene: createScene(), speed: { value: 2 }, settings });
    const module = new PatinaModule(), scan = { vehicles: [] as any[], infantry: [], aircraft: [], buildings: [] as any[] };
    system.add(module);
    module.connect({ scan } as unknown as VfxWorld);
    let now = 1000;
    system.update(now);
    const run = (seconds: number) => {
        for (let i = 0; i < seconds * 25; i++) {
            system!.update(now += 40);
        }
    };
    return { module, scan, run, ctx: system.ctx, weather: system.ctx.weather, clock: weathering.clock.value, sky: weathering.sky.value, flow: weathering.flow.value };
}
let nextTile = 0;
const building = (isNeutral = false) => ({ tile: { rx: nextTile++, ry: 3 }, owner: { isNeutral }, healthTrait: { health: 100 }, position: { worldPosition: { x: 0, y: 0, z: 0 } }, turretTrait: undefined as { facing: number } | undefined });
const ageOf = (object: any) => weathering.clock.value.x - wearOf(object).body.x;

describe('Rust clock', () => {
    test('a wet minute counts more than a dry one', () => {
        const { run, weather, clock } = setUp();
        run(60);
        const dry = clock.x;
        expect(dry).toBeCloseTo(1, 1);
        weather.wetness = 1;
        run(60);
        expect(clock.x - dry).toBeGreaterThan(3 * dry);
    });
    test('stands still while the match does', () => {
        const { module, clock } = setUp();
        module.update({ dt: 0, time: 0, realDt: 1 });
        expect(clock.x).toBe(0);
    });
    test('can be set for tests', () => {
        const { module, clock } = setUp();
        module.age(15);
        expect(clock.x).toBe(15);
    });
});

describe('Age of an object', () => {
    test('what a player builds is new, civilian houses are old from the beginning', () => {
        const { module } = setUp();
        module.age(12);
        const own = building(), house = building(true);
        expect(ageOf(own)).toBe(0);
        expect(ageOf(house)).toBeGreaterThan(15);
        module.age(5);
        expect(ageOf(own)).toBe(5);
    });
    test('walls of the map are old, those built later are new', () => {
        const { module } = setUp();
        const wall = (rx: number) => ({ tile: { rx, ry: 1 } });
        const old = wall(1);
        expect(ageOf(old)).toBeGreaterThan(15);
        module.age(10);
        expect(ageOf(wall(2))).toBe(0);
    });
    test('a captured building keeps its age and its pattern', () => {
        const { module } = setUp();
        const house: any = building();
        const wear = wearOf(house).body.clone();
        module.age(9);
        house.owner = { isNeutral: false };
        expect(ageOf(house)).toBe(9);
        expect(wearOf(house).body.w).toBe(wear.w);
    });
    test('damage makes it older and sooty, repair cleans part of it, a full repair all of it', () => {
        const { module, scan, run } = setUp();
        const house = building();
        scan.buildings.push(house);
        wearOf(house);
        module.age(10);
        house.healthTrait.health = 40;
        run(0.3);
        const hurt = ageOf(house);
        expect(hurt).toBeGreaterThan(15);
        expect(wearOf(house).body.z).toBeCloseTo(0.51);
        house.healthTrait.health = 60;
        run(0.3);
        expect(ageOf(house)).toBeLessThan(hurt * 0.8);
        expect(ageOf(house)).toBeGreaterThan(1);
        house.healthTrait.health = 20;
        run(0.3);
        house.healthTrait.health = 100;
        run(0.3);
        expect(ageOf(house)).toBeCloseTo(0, 1);
        expect(wearOf(house).body.z).toBe(0);
    });
});

describe('Soot', () => {
    test('of a blast nearby settles on what stands around, and a repair washes it off', () => {
        const { ctx, scan, run } = setUp();
        const near = { ...building(), getFoundation: () => ({ width: 3, height: 2 }) }, far = building();
        near.position = { worldPosition: { x: 5000, y: 0, z: 5000 } };
        far.position = { worldPosition: { x: 7000, y: 0, z: 5000 } };
        scan.buildings.push(near, far);
        run(0.3);
        ctx.signals.blast.emit({ x: 5350, y: 0, z: 5000, power: 1, kind: 'shell' });
        expect(wearOf(near).body.z).toBeGreaterThan(0.1);
        expect(wearOf(far).body.z).toBe(0);
        ctx.signals.blast.emit({ x: 7000, y: 0, z: 5000, power: 1, kind: 'toxic' });
        expect(wearOf(far).body.z).toBe(0);
        for (let i = 0; i < 20; i++) {
            ctx.signals.fire.emit({ x: 5000, y: 0, z: 5000, seconds: 5, size: 1 });
        }
        const sooty = wearOf(near).body.z;
        expect(sooty).toBeCloseTo(0.6, 1);
        near.healthTrait.health = 20;
        run(0.3);
        expect(wearOf(near).body.z).toBeGreaterThan(sooty);
        expect(wearOf(near).body.z).toBeLessThan(0.85);
        near.healthTrait.health = 100;
        run(0.3);
        expect(wearOf(near).body.z).toBe(0);
    });
});

describe('Water', () => {
    test('runs while it rains, drips for a while and leaves marks when it is gone', () => {
        const { weather, run, flow, sky } = setUp();
        run(1);
        expect(flow.toArray()).toEqual([0, 0, 0, 0]);
        Object.assign(weather, { rain: 0.8, wetness: 1 });
        run(5);
        expect(flow.x).toBeCloseTo(0.8);
        expect([flow.w, flow.y]).toEqual([1, 0]);
        expect([sky.x, sky.y]).toEqual([1, 0.8]);
        weather.rain = 0;
        run(5);
        expect(flow.x).toBeGreaterThan(0.4);
        run(25);
        expect([flow.x, flow.w]).toEqual([0, 0]);
        weather.wetness = 0;
        run(60);
        expect(flow.y).toBeGreaterThan(0.5);
        run(300);
        expect(flow.y).toBe(0);
    });
    test('snow grows icicles, and melts into water', () => {
        const { weather, run, flow } = setUp();
        weather.snow = 0.8;
        run(70);
        expect(flow.z).toBeGreaterThan(0.9);
        expect(flow.x).toBe(0);
        for (let i = 0; i < 500; i++) {
            weather.snow -= 0.0002;
            run(0.04);
        }
        expect(flow.x).toBeGreaterThan(0.9);
        weather.snow = 0;
        run(60);
        expect(flow.z).toBe(0);
    });
    test('a jump in time ends in the same state', () => {
        const { module, weather, flow } = setUp();
        Object.assign(weather, { rain: 0.6, wetness: 0.9 });
        module.age(5);
        expect(flow.x).toBeCloseTo(0.6);
        expect(flow.w).toBe(1);
    });
});

describe('Snow and sand', () => {
    test('a building put up after the snowfall is free of snow until more falls', () => {
        const { weather, run, clock } = setUp();
        weather.snow = 0.6;
        run(0.1);
        const before = clock.z, house = building();
        expect(before).toBeCloseTo(0.6);
        expect(Math.min(clock.y, clock.z - wearOf(house).body.y)).toBe(0);
        weather.snow = 0.8;
        run(0.1);
        expect(Math.min(clock.y, clock.z - wearOf(house).body.y)).toBeCloseTo(0.2);
        weather.snow = 0.1;
        run(0.1);
        expect(Math.min(clock.y, clock.z - wearOf(house).body.y)).toBeCloseTo(0.1);
    });
    test('what drives loses its snow, a turret that turns too, and new snow falls on what stands', () => {
        const { weather, run, scan, clock } = setUp();
        const tank = building(), snowOn = (part: 'body' | 'turret') => Math.min(clock.y, clock.z - wearOf(tank)[part].y);
        tank.turretTrait = { facing: 350 };
        wearOf(tank);
        weather.snow = 1;
        scan.vehicles.push(tank);
        run(0.3);
        expect([snowOn('body'), snowOn('turret')]).toEqual([1, 1]);
        tank.turretTrait.facing = 20;
        run(0.3);
        expect(snowOn('body')).toBe(1);
        const shaken = snowOn('turret');
        expect(shaken).toBeLessThan(0.7);
        expect(shaken).toBeGreaterThan(0.2);
        for (let i = 0; i < 8; i++) {
            tank.position.worldPosition.x += 200;
            run(0.3);
        }
        expect([snowOn('body'), snowOn('turret')]).toEqual([0, 0]);
        run(5);
        expect(snowOn('body')).toBe(0);
        // The ground cannot get any whiter, but it still snows.
        weather.snowfall = 0.8;
        run(30);
        expect(snowOn('body')).toBeGreaterThan(0.3);
    });
    test('it falls down in clumps, a little at a time', () => {
        const { weather, run, scan, ctx } = setUp();
        const tank = building();
        wearOf(tank);
        scan.vehicles.push(tank);
        weather.snow = 1;
        run(0.3);
        expect(ctx.particles.count).toBe(0);
        tank.position.worldPosition.x += 200;
        run(0.3);
        const { count } = ctx.particles;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(12);
        run(3);
        expect(ctx.particles.count).toBe(0);
    });
    test('sand settles in a sandstorm and rain washes it off', () => {
        const { weather, run, sky } = setUp();
        Object.assign(weather, { kind: WeatherKind.Sand, intensity: 1 });
        run(60);
        const dusty = sky.z;
        expect(dusty).toBeGreaterThan(0.5);
        Object.assign(weather, { kind: WeatherKind.Rain, rain: 0.8, wetness: 0.5 });
        run(20);
        expect(sky.z).toBeLessThan(dusty * 0.3);
    });
    test('a long dry time leaves a little dust, and never more than that', () => {
        const { module, weather, sky } = setUp();
        module.age(3);
        const thin = sky.z;
        expect(thin).toBeGreaterThan(0.05);
        module.age(10);
        expect(sky.z).toBeGreaterThan(thin);
        module.age(60);
        expect(sky.z).toBeLessThan(0.4);
        Object.assign(weather, { snow: 0.5 });
        module.age(10);
        expect(sky.z).toBe(0);
    });
});

test('the quality level decides how much is drawn, and nothing is left after the match', () => {
    const { module, clock } = setUp();
    expect(clock.w).toBe(WeatheringLevel.Full);
    getVisualQuality().setDeviceTier(EffectsQuality.Low);
    expect(clock.w).toBe(WeatheringLevel.Simple);
    getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
    expect(clock.w).toBe(WeatheringLevel.Off);
    module.age(30);
    module.dispose();
    expect(clock.toArray()).toEqual([0, 0, 0, WeatheringLevel.Off]);
});

describe('Batches', () => {
    const palette = createPalette(), other = createPalette([20, 60, 220]);
    const camera = WorldScene.createCamera({ width: 800, height: 600 });
    const createFile = () => {
        const images = [metalBox(40, 16), metalBox(60, 24)].map((picture) => ({ x: 4, y: 6, ...picture }));
        return { width: 80, height: 80, numImages: 2, getImage: (frame: number) => images[frame] } as any;
    };
    const build = (file: any, snowHold: SnowHold, wear?: THREE.Vector4) => {
        const builder = new ShpBuilder(file, palette, camera);
        builders.push(builder);
        builder.setBatched(true);
        builder.setBatchPalettes([palette, other]);
        builder.setSnowHold(snowHold);
        if (wear) {
            builder.setWear(wear);
        }
        return { builder, mesh: builder.build() as BatchedMesh };
    };
    const batch = (...meshes: THREE.Object3D[]) => {
        const root = new THREE.Group(), manager = new MeshBatchManager(new RenderableContainer(root), new THREE.Vector3(1000, 1000, 1000));
        manager.create3DObject();
        root.add(...meshes);
        const drawn: THREE.Mesh[] = [];
        const frame = () => {
            root.updateMatrixWorld();
            manager.updateMeshes();
            drawn.length = 0;
            manager.get3DObject()!.traverseVisible((object) => {
                if ((object as THREE.Mesh).isMesh) {
                    drawn.push(object as THREE.Mesh);
                }
            });
            return drawn;
        };
        return { frame };
    };
    test('buildings of different age share a draw call, and only changed ones are sent again', () => {
        const file = createFile(), wears = [new THREE.Vector4(1, 2, 0.5, 7), new THREE.Vector4(-20, 0, 0, 30)];
        const parts = wears.map((wear) => build(file, SnowHold.Roofs, wear));
        const { frame } = batch(...parts.map(({ mesh }) => mesh));
        const [mesh, ...rest] = frame();
        expect(rest).toEqual([]);
        const wear = mesh.geometry.getAttribute('wear') as THREE.BufferAttribute;
        expect(new THREE.Vector4().fromBufferAttribute(wear, 7).toArray()).toEqual([1, 2, 0.5, 7]);
        expect(new THREE.Vector4().fromBufferAttribute(wear, 8).toArray()).toEqual([-20, 0, 0, 30]);
        const send = () => {
            const ranges = wear.updateRanges.map(({ start, count }) => [start / 32, count / 32]);
            wear.clearUpdateRanges();
            wear.onUploadCallback();
            return ranges;
        };
        send();
        frame();
        expect(send()).toEqual([]);
        wears[1].x = 5;
        frame();
        expect(send()).toEqual([[1, 1]]);
        expect(wear.getX(8)).toBe(5);
    });
    test('a building is drawn together with its machines, and below them', () => {
        const file = createFile();
        const [house, dish, smoke] = [SnowHold.Roofs, SnowHold.Machine, SnowHold.None].map((snowHold) => build(file, snowHold).mesh);
        const drawn = batch(house, dish, smoke).frame();
        expect(drawn.length).toBe(2);
        const places = drawn[0].geometry.getAttribute('wearPlace') as THREE.BufferAttribute;
        expect(places.getX(0)).toBeGreaterThan(-1e5);
        expect(places.getX(8)).toBeLessThan(NOWHERE);
    });
    test('another picture brings its own place in the atlas along', () => {
        const { builder, mesh } = build(createFile(), SnowHold.Roofs);
        const { frame } = batch(mesh);
        const placeOf = () => new THREE.Vector4().fromBufferAttribute(frame()[0].geometry.getAttribute('wearPlace') as THREE.BufferAttribute, 3).toArray();
        const first = placeOf();
        builder.setFrame(1);
        expect(placeOf()).not.toEqual(first);
        builder.setFrame(0);
        expect(placeOf()).toEqual(first);
    });
    test('every quality has its own program, and only a change of it makes a new one', () => {
        const { value } = weathering.clock;
        const programsOf = (snowHold: SnowHold) => {
            const material = new PaletteBasicMaterial({ snowHold }).clone();
            return [WeatheringLevel.Full, WeatheringLevel.Off, WeatheringLevel.Simple].map((level) => {
                value.w = level;
                material.onBeforeRender();
                const { version, defines } = material;
                material.onBeforeRender();
                expect(material.version).toBe(version);
                return [defines?.WEATHERED, defines?.CATCHES_SNOW];
            });
        };
        // Roofs without weathering have the same simple snow as the trees.
        expect(programsOf(SnowHold.Roofs)).toEqual([[2, false], [false, ''], [1, false]]);
        expect(programsOf(SnowHold.Leaves)).toEqual([[2, ''], [false, ''], [1, '']]);
        expect(programsOf(SnowHold.None)).toEqual([[undefined, undefined], [undefined, undefined], [undefined, undefined]]);
        value.w = WeatheringLevel.Off;
    });
    test('shadows and effects carry no wear', () => {
        const { frame } = batch(build(createFile(), SnowHold.None).mesh, new BatchedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), BatchMode.Merging));
        for (const mesh of frame()) {
            expect(mesh.geometry.getAttribute('wear')).toBeUndefined();
        }
    });
    const createLayer = (snowHold: SnowHold) => {
        const file = createFile();
        const builder = new BatchShpBuilder(file, palette, camera, new Map(), 1, false, undefined, 1, snowHold);
        builders.push(builder);
        const createItem = (wear?: THREE.Vector4) => ({ position: new THREE.Vector3(), shpFile: file, depth: false, flat: false, frameNo: 0, offset: { x: 0, y: 0 }, wear });
        return { builder, createItem, geometry: builder.build().geometry };
    };
    test('street lamps are drawn together with the trees, but only they have a map', () => {
        const { builder, createItem, geometry } = createLayer(SnowHold.Leaves);
        builder.add(createItem(new THREE.Vector4(-20, 0, 0, 5)));
        builder.add(createItem());
        const places = geometry.getAttribute('wearPlace') as THREE.BufferAttribute;
        expect(places.getX(7)).toBeGreaterThan(-1e5);
        expect(places.getX(8)).toBe(NOWHERE);
        expect(['LT_GEN01', 'trff02', 'SIGN03', 'TIBTRE01'].filter((name) => !isManMade(name))).toEqual([]);
        expect(['TREE07', 'ICE02', 'VEINTREE'].filter(isManMade)).toEqual([]);
    });
    test('walls of the map have their own numbers too', () => {
        const wear = new THREE.Vector4(3, 0, 0, 12), { builder, createItem, geometry } = createLayer(SnowHold.Roofs);
        const item = createItem(wear);
        builder.add(item);
        const at = (vertex: number) => new THREE.Vector4().fromBufferAttribute(geometry.getAttribute('wear') as THREE.BufferAttribute, vertex).toArray();
        expect(at(5)).toEqual([3, 0, 0, 12]);
        wear.z = 0.5;
        builder.update(item);
        expect(at(7)).toEqual([3, 0, 0.5, 12]);
    });
});
