import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { findFallingWalls, type FallingWall, LEVEL } from '@/engine/vfx/breach/fall/findFallingWalls';
import { breakWall } from '@/engine/vfx/breach/fall/breakWall';
import { type FallDetail, RockFall } from '@/engine/vfx/breach/fall/RockFall';
import { Coat, weighStone } from '@/engine/vfx/breach/fall/Stone';
import { State } from '@/engine/vfx/breach/fall/StoneFall';
import { StoneGround } from '@/engine/vfx/breach/fall/StoneGround';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { CellChange } from '@/game/breach/groundTypes';
import { Loose } from '@/game/breach/GroundPlan';
import { createMap } from './fixture';
const TILE = 256, SIZE = 32, EDGE = 14, FIRST = 12, LAST = 14;
const DETAIL: FallDetail = { coarse: 1, isDeep: true, isFine: true, most: 80, crumbs: 1.6, stay: 3 };
/** High ground north of `EDGE`, of which three cells have come down to a slope, and low ground or a lake in front of it. */
function collapse(isLake = false) {
    const { map, getTile } = createMap(SIZE, (_rx, ry) => (ry < EDGE ? { z: 4 } : isLake ? { terrainType: TerrainType.Water } : {}));
    const ground = new GroundModel(map, TheaterType.Temperate), cells: CellChange[] = [];
    for (let rx = FIRST; rx <= LAST; rx++) {
        const tile = getTile(rx, EDGE - 1)! as any, before = { z: 4, rampType: 0, terrainType: tile.terrainType };
        tile.z = 0;
        cells.push({ tile, before, after: { ...before, z: 0 } } as unknown as CellChange);
    }
    ground.reshape(cells.map(({ tile }) => tile) as any);
    return { ground, walls: findFallingWalls(cells, ground) };
}
function fall(seed: number, { isLake = false, detail = DETAIL, loose = Loose.None, speed = 210 } = {}) {
    const { ground, walls } = collapse(isLake), shown = new Set<number>(), told = { loosened: 0, hit: 0, broke: 0, splashed: 0, settled: 0 }, released: number[] = [];
    let made = 0;
    const count = (what: keyof typeof told) => () => void told[what]++;
    ground.looseOf = () => loose;
    const rocks = new RockFall(new StoneGround(ground), {
        add: (stones) => (made += stones.length) - stones.length, place: (stone) => shown.add(stone), hide: (stone) => shown.delete(stone), release: (first) => released.push(first),
    }, new VfxRandom(seed), { loosened: count('loosened'), hit: count('hit'), broke: count('broke'), splashed: count('splashed'), settled: count('settled') });
    const [wall] = walls, middle = wall.length / 2;
    rocks.breakWall(wall, Coat.Meadow, middle, { x: wall.x - wall.outZ * middle, y: 120, z: wall.z + wall.outX * middle, speed, reach: 260 }, detail);
    return { rocks, ground, walls, shown, told, released, count: () => made, run: (seconds: number) => { for (let i = 0; i < seconds * 60; i++) rocks.update(1 / 60); } };
}
const volumeOf = (stones: readonly Parameters<typeof weighStone>[0][]) => stones.reduce((sum, stone) => sum + weighStone(stone).volume, 0);
describe('a cliff that falls', () => {
    test('is found as one wall as long and as high as what has gone', () => {
        const { walls } = collapse();
        expect(walls).toHaveLength(1);
        expect(walls[0]).toMatchObject({ outX: 0, outZ: 1, length: 3 * TILE, low: 0, top: 4 * LEVEL });
    });
    test('breaks into blocks that fill the wall, and never into the same ones', () => {
        const [wall] = collapse().walls, cut = (seed: number) => breakWall(wall as FallingWall, Coat.Meadow, new VfxRandom(seed), DETAIL);
        const one = cut(1), other = cut(2), front = one.filter(({ isFront }) => isFront).flatMap(({ fragments }) => fragments), depth = volumeOf(front) / (3 * TILE * 4 * LEVEL);
        expect(one.length).toBeGreaterThan(12);
        // Slabs of one to three metres.
        expect(depth).toBeGreaterThan(50);
        expect(depth).toBeLessThan(160);
        expect(volumeOf(one.flatMap(({ fragments }) => fragments))).not.toBeCloseTo(volumeOf(other.flatMap(({ fragments }) => fragments)), -2);
    });
    test('comes to rest on the ground: nothing hangs in the air, sticks in a wall or lies below the land', () => {
        for (const seed of [1, 2, 3, 4]) {
            const { rocks, ground, run, told } = fall(seed, { detail: { ...DETAIL, stay: 60 } });
            run(11);
            expect(told.hit).toBeGreaterThan(20);
            const lying = rocks.stones.filter(({ state }) => state === State.Lying);
            expect(lying.length).toBeGreaterThan(rocks.stones.length * 0.97);
            const heap = new StoneGround(ground);
            lying.forEach(({ body }) => heap.pile(body));
            for (const { body } of lying) {
                let lowest = Infinity;
                for (let i = 0; i < body.corners.length; i += 3) lowest = Math.min(lowest, body.y + body.cornerY(i));
                const floor = ground.groundY(body.x, body.z);
                expect(body.y).toBeGreaterThan(floor - body.inner);
                // It lies on the ground, or on a heap that is not higher than what fell.
                expect(lowest).toBeLessThan(floor + 1.6 * 4 * LEVEL / 2);
                // Not inside of the walls that still stand beside it.
                const isBehind = body.z < (EDGE - 1) * TILE - 4, isBeside = body.z < EDGE * TILE - 4 && (body.x < FIRST * TILE - 4 || body.x > (LAST + 1) * TILE + 4);
                (isBehind || isBeside) && expect(body.y).toBeGreaterThan(4 * LEVEL - 2 * body.reach);
            }
        }
    });
    test('goes the same way with the same numbers and another one with others', () => {
        const places = (seed: number) => {
            const { rocks, run } = fall(seed, { detail: { ...DETAIL, stay: 60 } });
            run(4);
            return rocks.stones.map(({ body: { x, y, z } }) => [x, y, z].map(Math.round).join());
        };
        expect(places(5)).toEqual(places(5));
        expect(places(6)).not.toEqual(places(5));
    });
    test('leaves nothing behind once the stones have gone into the rubble', () => {
        const { rocks, run, shown, released } = fall(7);
        expect(rocks.isBusy).toBe(true);
        // Falling, lying there and going down slowly, which takes a large block the longest.
        run(48);
        expect(rocks.isBusy).toBe(false);
        expect(shown.size).toBe(0);
        expect(released).toEqual([0]);
    });
    test('lets a heap go down as a whole: no block is left in the air when those below it have gone', () => {
        const { rocks, ground, run } = fall(3, { detail: { ...DETAIL, stay: 14 } });
        run(8);
        for (let second = 0; second < 30; second++) {
            run(1);
            const heap = new StoneGround(ground), piled = rocks.stones.filter(({ state }) => state === State.Lying || state === State.Burying).sort((a, b) => a.body.y - b.body.y);
            for (const { body, state } of piled) {
                let gap = Infinity;
                for (let i = 0; i < body.corners.length; i += 3) {
                    const y = body.y + body.cornerY(i);
                    gap = Math.min(gap, y - heap.floorAt(body.x + body.cornerX(i), body.z + body.cornerZ(i), y));
                }
                state === State.Lying && expect(gap).toBeLessThan(40);
                heap.pile(body);
            }
        }
    });
    test('leaves the tops of some blocks in the rubble, as unlike as the blocks, and only so many', () => {
        const { rocks, ground, run, shown, released } = fall(7, { detail: { ...DETAIL, settled: 12 }, loose: Loose.Rubble });
        run(60);
        const outs = rocks.stones.map(({ body }) => body.y + body.top - ground.groundY(body.x, body.z));
        expect(rocks.stones).toHaveLength(12);
        expect(rocks.stones.every(({ state }) => state === State.Settled)).toBe(true);
        expect(Math.min(...outs)).toBeGreaterThan(5);
        expect(Math.max(...outs)).toBeLessThan(75);
        expect(Math.max(...outs)).toBeGreaterThan(1.5 * Math.min(...outs));
        // They have a smaller place of their own now, and all others are free again.
        expect(released).toEqual([0]);
        expect([...shown].filter((stone) => stone >= Math.max(...released, 1)).length).toBeGreaterThanOrEqual(12);
        rocks.shake({ x: rocks.stones[0].body.x + 20, y: 0, z: rocks.stones[0].body.z, power: 1.5 });
        expect(rocks.stones[0].state).toBe(State.Falling);
        run(60);
        expect(rocks.stones.every(({ state }) => state === State.Settled)).toBe(true);
    });
    test('leaves nothing where the ground is firm', () => {
        const { rocks, run } = fall(7, { detail: { ...DETAIL, settled: 12 } });
        run(60);
        expect(rocks.isBusy).toBe(false);
    });
    test('is ground to fewer and smaller pieces by a nuclear strike', () => {
        const sizes = (speed: number) => {
            const { rocks, run } = fall(4, { detail: { ...DETAIL, stay: 60 }, speed });
            run(9);
            return rocks.stones.map(({ body }) => Math.cbrt(body.volume)).filter((size) => size > 30);
        };
        const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length, shell = sizes(210), nuke = sizes(527);
        const all = (values: number[]) => values.reduce((sum, value) => sum + value ** 3, 0);
        expect(all(nuke)).toBeLessThan(all(shell) * 0.65);
        expect(mean(nuke)).toBeLessThan(mean(shell) * 0.95);
        expect(Math.max(...nuke)).toBeLessThan(Math.max(...shell));
    });
    test('splashes into a lake and goes down in it', () => {
        const { run, told, rocks } = fall(8, { isLake: true });
        run(12);
        expect(told.splashed).toBeGreaterThan(4);
        expect(rocks.stones.every(({ state }) => state !== State.Falling)).toBe(true);
    });
    test('has fewer stones on weaker devices', () => {
        const low = fall(9, { detail: { coarse: 1.6, isDeep: false, isFine: false, most: 14, crumbs: 0.4, stay: 8 } }), high = fall(9);
        expect(low.count()).toBeLessThan(40);
        expect(high.count()).toBeGreaterThan(3 * low.count());
    });
});
