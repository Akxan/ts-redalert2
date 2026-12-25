import { describe, expect, test } from 'bun:test';
import { BreachCause } from '@/game/breach/groundTypes';
import { EventType } from '@/game/event/EventType';
import { getLandType } from '@/game/type/LandType';
import { BeaconFxHandler } from '@/engine/renderable/fx/handler/BeaconFxHandler';
import { PipOverlay } from '@/engine/renderable/entity/PipOverlay';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { BodyType } from '@/engine/vfx/core/BodyPool';
import { GroundModel, type GroundObject } from '@/engine/vfx/core/GroundModel';
import { LightGrid } from '@/engine/vfx/core/LightGrid';
import { ViewWindow } from '@/engine/vfx/core/ViewWindow';
import { CELL_SIZE, GrassField } from '@/engine/vfx/fire/grass/GrassField';
import { GroundTiles } from '@/engine/vfx/weather/GroundTiles';
import { HillRims } from '@/engine/vfx/weather/HillRims';
import { TileMap } from '@/engine/vfx/weather/TileMap';
import { Bedding } from '@/engine/view3d/things/Bedding';
import { createLighting, createMap, createPools, createScene } from './fixture';

const STEP = 1 / 30, SIZE = 40, TILE = 256, LEVELS = 4;
type Cell = [rx: number, ry: number, z: number, terrainType?: TerrainType, rampType?: number];
/** High ground from the tenth column on. */
const PLATEAU = (rx: number) => ({ z: rx < 10 ? 0 : LEVELS });
/** What the match does to its tiles before it tells about it. */
function breakUp({ ground, getTile }: { ground: GroundModel; getTile: ReturnType<typeof createMap>['getTile'] }, cells: Cell[], cause?: BreachCause) {
    ground.reshape(cells.map(([rx, ry, z, terrainType, rampType = 0]) =>
        Object.assign(getTile(rx, ry)!, { z, rampType }, terrainType && { terrainType, landType: getLandType(terrainType) })), cause);
}
/** A cell that turns to rubble, and one behind it that only sinks. */
const FALL: Cell[] = [[10, 5, 1, TerrainType.Rubble, 1], [11, 5, 3]];
const BROKEN = { x: 10.4 * TILE, z: 5.6 * TILE }, SUNK = { x: 11.4 * TILE, z: 5.6 * TILE };
describe('things on breaking ground', () => {
    const create = () => {
        const pools = createPools(SIZE, PLATEAU), { ground, decals, bodies, sprite } = pools;
        /** One frame after the other, as `VfxSystem` does it. */
        const run = (seconds: number, look: () => void = () => { }) => {
            for (let time = 0; time < seconds; time += STEP) {
                ground.motion.advance(STEP);
                bodies.update(STEP);
                decals.update(STEP);
                look();
            }
        };
        const mark = ({ x, z }: typeof BROKEN, more = {}) => decals.add({ sprite, image: 0, palette: 0, x, y: ground.groundY(x, z), z, ...more });
        return { ...pools, run, mark };
    };
    const decalAt = (pool: any, index: number) => pool.decals[index];
    test('marks go down with their ground in every frame', () => {
        const pools = create(), index = pools.mark(SUNK), seen = new Set<number>();
        const start = decalAt(pools.decals, index).y;
        breakUp(pools, FALL, BreachCause.Collapse);
        pools.run(2, () => {
            const { y } = decalAt(pools.decals, index);
            expect(y).toBeCloseTo(pools.ground.groundY(SUNK.x, SUNK.z), 2);
            seen.add(Math.round(y));
        });
        expect(seen.size).toBeGreaterThan(5);
        expect(decalAt(pools.decals, index).y).toBeCloseTo((start * 3) / LEVELS, 2);
        expect(decalAt(pools.decals, index).alive).toBe(true);
    });
    test('marks are gone with the surface on which they were, not before', () => {
        const pools = create(), index = pools.mark(BROKEN);
        breakUp(pools, FALL, BreachCause.Collapse);
        pools.run(0.3);
        expect(decalAt(pools.decals, index).alive).toBe(true);
        pools.run(1);
        expect(decalAt(pools.decals, index).alive).toBe(false);
    });
    test('loose things on it tumble and come to rest on the rubble', () => {
        const pools = create(), type = new BodyType({ sprite: pools.sprite, palette: 0, radius: 8, after: 'vanish', rest: 60 });
        const fallen: BodyType[] = [], loose = new BodyType({ sprite: pools.sprite, palette: 0, radius: 8 });
        pools.decals.onFall = (thrown) => void fallen.push(thrown);
        pools.mark(BROKEN, { loose });
        pools.bodies.spawn(type, BROKEN.x, pools.ground.groundY(BROKEN.x, BROKEN.z) + 1, BROKEN.z, 0, 0, 0);
        pools.run(2);
        const { ground, bodies } = pools, body = bodies as any;
        breakUp(pools, FALL, BreachCause.Collapse);
        pools.run(4, () => {
            expect(body.y[0]).toBeGreaterThan(ground.groundY(body.x[0], body.z[0]) - 1);
            expect(body.y[0]).toBeLessThan(ground.groundY(body.x[0], body.z[0]) + 90);
        });
        expect(fallen).toEqual([loose]);
        expect(body.y[0]).toBeLessThan(ground.groundY(body.x[0], body.z[0]) + 12);
        expect(body.y[0]).toBeLessThan(ground.levelY(SUNK.x, SUNK.z));
    });
    test('whatever lies on a bridge above it stays there', () => {
        const pools = create(), bridge: GroundObject = {
            isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => true, rules: {}, art: {}, tile: pools.getTile(11, 5), tileElevation: 4,
        };
        pools.place(bridge, [[10, 5], [11, 5]], true);
        const deck = pools.ground.floorY(SUNK.x, SUNK.z, 1e5), place = { ...SUNK, y: deck + 1 }, below = { ...SUNK, y: pools.ground.groundY(SUNK.x, SUNK.z) + 5 };
        breakUp(pools, FALL, BreachCause.Collapse);
        const before = below.y;
        pools.run(2, () => {
            pools.ground.carry(place);
            pools.ground.carry(below);
        });
        expect(place.y).toBe(deck + 1);
        expect(below.y).toBeCloseTo((before - 5) * 0.75 + 5, 2);
    });
    test('trees and ore go along, and ore leans with the slope', () => {
        const pools = create(), terrain = { reliefAt: () => 0 }, x = 10.5 * TILE, z = 5.5 * TILE;
        const tree = new Bedding(terrain, x, z, 0, pools.ground), heap = new Bedding(terrain, x, z, 90, pools.ground);
        heap.look(1);
        expect(heap.lean.w).toBe(1);
        breakUp(pools, [[10, 5, 3, undefined, 1]], BreachCause.Collapse);
        let moves = 0;
        pools.run(2, () => {
            moves += Number(tree.look(0));
            expect(heap.look(0)).toBe(tree.look(0));
        });
        expect(moves).toBeGreaterThan(5);
        expect(tree.mapY(0)).toBe(pools.ground.levelY(x, z));
        expect(heap.lean.w).toBeLessThan(0.99);
        // Without a ground it stays where the match has it.
        expect(new Bedding(terrain, x, z).mapY(123)).toBe(123);
    });
});
describe('grass on breaking ground', () => {
    test('does not burn any more and leaves no ash, but only on the tile that broke', () => {
        const field = new GrassField(SIZE, SIZE), cells = [[10, 5], [11, 5]].map(([rx, ry]) => field.cellAt(rx * TILE + CELL_SIZE * 2, ry * TILE + CELL_SIZE * 3));
        cells.forEach((cell) => field.burnDown(cell, 100));
        field.setFlames(cells[0] + 1, 1);
        field.wipe(10.9 * TILE, 5.1 * TILE);
        expect(cells.map((cell) => field.isGreen(cell))).toEqual([true, false]);
        expect(field.isGreen(cells[0] + 1)).toBe(true);
        // It does not come back when the others heal.
        field.update(1);
        expect(field.isGreen(cells[0])).toBe(true);
    });
});
describe('what the weather knows about the ground', () => {
    const create = () => {
        const world = createMap(SIZE, PLATEAU), ground = new GroundModel(world.map, TheaterType.Temperate);
        const light = new LightGrid(SIZE, SIZE, world.map.tiles, createLighting().source), view = new ViewWindow(createScene());
        return { ...world, ground, makeTiles: () => new GroundTiles(ground, light, view, 60), makeMap: () => new TileMap(ground, { reliefAt: () => 0 } as any, view) };
    };
    const read = (texture: { image: { data: unknown } }) => [...texture.image.data as Uint8Array];
    const heights = (map: TileMap) => read(map.texture).filter((_, i) => i % 4 > 1);
    test('follows it, and is at the end the same as if it had always been so', () => {
        const world = create(), { ground } = world, tiles = world.makeTiles(), map = world.makeMap();
        const before = [read(tiles.uniforms.uCorners.value), heights(map)];
        breakUp(world, [...FALL, [30, 38, 0, TerrainType.Dirt]], BreachCause.Collapse);
        const shapes = new Set<string>();
        for (let i = 0; i < 60; i++) {
            ground.motion.advance(STEP);
            tiles.update(STEP);
            map.update(STEP, false);
            shapes.add(read(tiles.uniforms.uCorners.value).slice((10 + 5 * SIZE) * 4, (11 + 5 * SIZE) * 4).join());
        }
        expect(shapes.size).toBeGreaterThan(8);
        const fresh = world.makeTiles();
        fresh.update(STEP);
        expect(read(tiles.uniforms.uCorners.value)).toEqual(read(fresh.uniforms.uCorners.value));
        const codes = (all: GroundTiles) => read(all.uniforms.uFaces.value).filter((_, i) => i % 4 === 3);
        expect(codes(tiles)).toEqual(codes(fresh));
        expect(heights(map)).toEqual(heights(world.makeMap()));
        expect(read(tiles.uniforms.uCorners.value)).not.toEqual(before[0]);
        expect(heights(map)).not.toEqual(before[1]);
    });
    test('finds the new edges of the hills when it has come to rest', () => {
        const world = create(), { ground } = world, tiles = world.makeTiles();
        breakUp(world, [[20, 20, 0, TerrainType.Dirt]], BreachCause.Advance);
        const count = () => read(tiles.uniforms.uRims.value).filter((value) => value).length;
        const before = count();
        ground.motion.advance(0.7);
        tiles.update(STEP);
        expect(count()).toBe(before);
        ground.motion.advance(1);
        tiles.update(STEP);
        ground.motion.advance(STEP);
        tiles.update(STEP);
        expect(read(tiles.uniforms.uRims.value)).toEqual(read(new HillRims(ground).uniforms.uRims.value));
        expect(count()).toBeGreaterThan(before);
    });
    test('takes the beacon of a player along', () => {
        const { getTile } = createMap(SIZE, PLATEAU), tile = getTile(10, 5)!, player = { isObserver: false }, places: number[] = [];
        const calls: Record<string, (...args: any[]) => void> = {}, anim: any = new Proxy({ setPosition: ({ y }: { y: number }) => places.push(y) }, { get: (own: any, key) => own[key] ?? (() => { }) });
        const beacons = new BeaconFxHandler({
            events: { subscribe: (event: EventType, call: any) => { calls[event] = call; return { dispose() { } }; } },
        } as any, { value: player as any }, { createTransientAnim: (_: string, setUp: any) => { setUp(anim); return anim; } }, {
            onFrame: { subscribe: (call: any) => { calls.frame = call; }, unsubscribe() { } },
        } as any, { playEffect() { } });
        beacons.init();
        calls[EventType.PingLocation]({ player, tile });
        calls.frame(100);
        calls.frame(200);
        expect(places).toHaveLength(1);
        Object.assign(tile, { z: 1 });
        calls.frame(300);
        calls.frame(400);
        expect(places).toHaveLength(2);
        expect(places[1]).toBeCloseTo(places[0] / LEVELS, 3);
    });
    test('ends the line to a rally point on the ground that is there now', () => {
        const { getTile } = createMap(SIZE, PLATEAU), tile = getTile(10, 5)!, line: any = {};
        const overlay = Object.assign(Object.create(PipOverlay.prototype), {
            rallyLine: line, isHiddenFromViewer: () => false,
            gameObject: { position: { worldPosition: {} }, rallyTrait: { getRallyPoint: () => tile } },
        });
        overlay.updateRallyLine(1);
        const { y } = line.targetPos;
        line.needsUpdate = false;
        overlay.updateRallyLine(1);
        expect(line.needsUpdate).toBe(false);
        Object.assign(tile, { z: 1 });
        overlay.updateRallyLine(1);
        expect(line.needsUpdate).toBe(true);
        expect(line.targetPos.y).toBeCloseTo(y / LEVELS, 3);
    });
});
