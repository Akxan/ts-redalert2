import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { Ground3D } from '@/engine/view3d/ground/Ground3D';
import { BreachCause } from '@/game/breach/groundTypes';
import { GameEventBus } from '@/game/GameEventBus';
import { getLandType } from '@/game/type/LandType';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '@/engine/view3d/camera/ViewArea';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { createLighting, createMap, createScene } from './fixture';

const warnings = spyOn(console, 'warn').mockImplementation(() => { });
afterEach(() => warnings.mockClear());
const FOCUS = new THREE.Vector3(5000, 0, 5000), STEP = 1 / 30;
/** The land of the 3D view on a map with a plateau, the way it is made in a match. */
function createLand() {
    const world = createMap(48, (rx) => ({ z: rx < 20 ? 0 : 4 })), module = new TerrainModule(), silent = () => new EventDispatcher<any, any>().asEvent();
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: createLighting().source, scene: createScene(), speed: { value: 2 },
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    system.add(module);
    system.connect({
        game: { events: new GameEventBus(), map: { ...world.map, getObjectsOnTile: () => [] }, getWorld: () => ({ getAllObjects: () => [], onObjectSpawned: silent(), onObjectRemoved: silent() }) },
        theater: {}, renderableManager: { getRenderableByGameObject: () => undefined, lift: () => { } },
    } as unknown as MatchView);
    const { ground, ore } = system.ctx, view = { uTime: { value: 0 }, uPixel3: { value: 1 }, uView: { value: null }, uReach: { value: 1 }, uNearer: { value: 1 }, uClimate: { value: null } };
    const open = () => new Ground3D(module, ground, ore, view as any);
    let time = 1000;
    const run = (seconds: number, land?: Ground3D) => {
        for (let passed = 0; passed < seconds; passed += STEP) {
            system.update((time += STEP * 1000));
            land?.update({ focus: FOCUS } as ViewArea, STEP);
        }
    };
    const collapse = () => ground.reshape([10, 11, 12].flatMap((ry) => [0, 1, 2].map((step) =>
        Object.assign(world.getTile(20 + step, ry)!, { z: step + 1, terrainType: TerrainType.Rubble, landType: getLandType(TerrainType.Rubble) }))), BreachCause.Collapse);
    return { ground, open, run, collapse };
}
/** All triangles of the tops and of the walls, whatever their order. */
const readTriangles = (land: Ground3D) => (land as any).pieces.flatMap(({ tops, walls }: any) => [tops.geometry, walls.geometry].flatMap((geometry: THREE.BufferGeometry) => {
    const { position } = geometry.attributes, index = geometry.index!;
    return Array.from({ length: index.count / 3 }, (_, i) => [0, 1, 2].map((k) => { const v = index.getX(i * 3 + k); return [position.getX(v), position.getY(v), position.getZ(v)].map(Math.round).join(); }).join(' '));
})).sort();

describe('the land of the 3D view', () => {
    test('is after a collapse as if it had been built from the final ground', () => {
        const { ground, open, run, collapse } = createLand(), land = open(), before = readTriangles(land);
        run(0.2, land);
        collapse();
        run(2, land);
        expect(ground.motion.isMoving).toBe(false);
        const after = readTriangles(land);
        expect(after).not.toEqual(before);
        land.dispose();
        expect(readTriangles(open())).toEqual(after);
    });
    test('goes on to the end when the view is switched on in the middle of a collapse', () => {
        const { ground, open, run, collapse } = createLand(), first = open();
        run(0.2, first);
        collapse();
        run(0.6, first);
        first.dispose();
        run(0.1);
        expect(ground.motion.isMoving).toBe(true);
        const land = open(), onTheWay = readTriangles(land);
        run(2, land);
        expect(ground.motion.isMoving).toBe(false);
        const after = readTriangles(land);
        expect(after).not.toEqual(onTheWay);
        land.dispose();
        expect(readTriangles(open())).toEqual(after);
    });
});
