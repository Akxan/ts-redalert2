import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { findFallingWalls, type FallingWall, LEVEL } from '@/engine/vfx/breach/fall/findFallingWalls';
import { breakWall } from '@/engine/vfx/breach/fall/breakWall';
import { flingStones } from '@/engine/vfx/breach/fall/flingStones';
import { type FallDetail, RockFall } from '@/engine/vfx/breach/fall/RockFall';
import { Coat, weighStone } from '@/engine/vfx/breach/fall/Stone';
import { State } from '@/engine/vfx/breach/fall/StoneFall';
import { StoneGround } from '@/engine/vfx/breach/fall/StoneGround';
import type { SnowGauge } from '@/engine/vfx/breach/fall/StoneSnow';
import { clearanceAt } from '@/engine/vfx/breach/rubble/HeapField';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { createViewUniforms } from '@/engine/view3d/pipeline/ViewUniforms';
import { StoneField } from '@/engine/view3d/things/StoneField';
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
function fall(seed: number, { isLake = false, detail = DETAIL, loose = Loose.None, speed = 210, gauge = undefined as (() => SnowGauge) | undefined } = {}) {
    const { ground, walls } = collapse(isLake), shown = new Set<number>(), told = { loosened: 0, hit: 0, broke: 0, splashed: 0, settled: 0 }, released: number[] = [], packed: number[] = [];
    let made = 0;
    const count = (what: keyof typeof told) => () => void told[what]++;
    ground.looseOf = () => loose;
    const rocks = new RockFall(new StoneGround(ground), {
        add: (stones) => (made += stones.length) - stones.length, place: (stone) => shown.add(stone), hide: (stone) => shown.delete(stone), release: (first) => released.push(first),
        pack: (_, kept) => {
            const first = made;
            kept.forEach((stone, i) => shown.delete(stone) && shown.add(first + i));
            packed.push(kept.length);
            made += kept.length;
            return first;
        },
    }, new VfxRandom(seed), { loosened: count('loosened'), hit: count('hit'), broke: count('broke'), splashed: count('splashed'), settled: count('settled') }, gauge);
    const [wall] = walls, middle = wall.length / 2;
    rocks.breakWall(wall, Coat.Meadow, middle, { x: wall.x - wall.outZ * middle, y: 120, z: wall.z + wall.outX * middle, speed, reach: 260 }, detail);
    // Its blocks are made in the frames after the hit.
    rocks.update(1e-6);
    rocks.update(1e-6);
    return { rocks, ground, walls, shown, told, released, packed, count: () => made, run: (seconds: number) => { for (let i = 0; i < seconds * 60; i++) rocks.update(1 / 60); } };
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
    test('leaves stones of every size, many small ones and few large ones, and never a block without a piece', () => {
        const sizes: number[] = [];
        for (let seed = 1; seed <= 40; seed++) {
            const blocks = breakWall(collapse().walls[0] as FallingWall, Coat.Meadow, new VfxRandom(seed), DETAIL);
            expect(blocks.every(({ fragments }) => fragments.length > 0)).toBe(true);
            blocks.forEach(({ fragments }) => fragments.forEach((stone) => sizes.push(Math.cbrt(weighStone(stone).volume) / 51.2)));
        }
        const share = (from: number, to: number) => sizes.filter((size) => size >= from && size < to).length / sizes.length;
        // In metres: every class has fewer stones than the one below it.
        expect(share(0, 0.6)).toBeGreaterThan(share(0.6, 0.9));
        expect(share(0.6, 0.9)).toBeGreaterThan(share(1.2, 1.5));
        expect(share(1.2, 1.5)).toBeGreaterThan(share(1.8, 2.1));
        expect(share(1.8, 2.1)).toBeGreaterThan(0.01);
        expect(Math.max(...sizes)).toBeLessThan(3.4);
    });
    test('sorts its stones: the largest ones roll furthest', () => {
        const ways: [size: number, way: number][] = [];
        for (let seed = 1; seed <= 6; seed++) {
            const { rocks, run } = fall(seed, { detail: { ...DETAIL, stay: 60 }, loose: Loose.Rubble });
            run(9);
            rocks.stones.forEach(({ body }) => ways.push([Math.cbrt(body.volume), body.z - EDGE * TILE]));
        }
        const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length, wayOf = (from: number, to: number) => mean(ways.filter(([size]) => size >= from && size < to).map(([, way]) => way));
        expect(wayOf(85, 999)).toBeGreaterThan(wayOf(0, 45) + 20);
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
                let lowest = Infinity, below = -Infinity;
                for (let i = 0; i < body.corners.length; i += 3) {
                    lowest = Math.min(lowest, body.y + body.cornerY(i));
                    below = Math.max(below, ground.groundY(body.x + body.cornerX(i), body.z + body.cornerZ(i)));
                }
                const floor = ground.groundY(body.x, body.z);
                expect(body.y).toBeGreaterThan(floor - body.inner);
                // It lies on the ground, on the edge of the wall, or on a heap that is not higher than what fell.
                expect(lowest).toBeLessThan(below + 1.6 * 4 * LEVEL / 2);
                // Not inside of the walls that still stand beside it.
                const isBehind = body.z < (EDGE - 1) * TILE - 4, isBeside = body.z < EDGE * TILE - 4 && (body.x < FIRST * TILE - 4 || body.x > (LAST + 1) * TILE + 4);
                (isBehind || isBeside) && expect(body.y).toBeGreaterThan(4 * LEVEL - 2 * body.reach);
            }
        }
    });
    test('gets white from new snow where it lies, and bare again where it is moved', () => {
        const sky = { falls: 0 }, { rocks, run } = fall(2, { detail: { ...DETAIL, stay: 90 }, gauge: () => ({ snow: 0, update(dt: number) { this.snow = Math.max(0, this.snow + dt * sky.falls); } }) });
        run(12);
        expect(rocks.stones.every(({ body }) => body.snow === 0)).toBe(true);
        sky.falls = 0.05;
        run(12);
        const lying = rocks.stones.filter(({ state }) => state === State.Lying);
        expect(Math.min(...lying.map(({ body }) => body.snow))).toBeGreaterThan(0.5);
        const { x, z } = lying[0].body;
        rocks.shake({ x, y: 0, z, power: 3 });
        run(1);
        expect(rocks.stones.filter(({ state }) => state === State.Falling).every(({ body }) => body.snow === 0)).toBe(true);
        sky.falls = -0.2;
        run(20);
        expect(rocks.stones.every(({ body }) => body.snow < 0.1)).toBe(true);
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
        expect(released).toHaveLength(1);
    });
    test('leaves no block in a hull that stands there, and lets those beside it lie', () => {
        const { rocks, run } = fall(4, { detail: { ...DETAIL, stay: 60 } });
        run(9);
        const inner = rocks.stones.find(({ state }) => state === State.Lying)!, { x, y, z } = inner.body, lying = rocks.stones.filter(({ state }) => state === State.Lying).length;
        const isInside = ({ body }: typeof inner) => Math.abs(body.x - x) < 45 && Math.abs(body.z - z) < 80 && body.y - y < 90;
        rocks.meet({ x, y, z, dirX: 0, dirZ: 1, vx: 0, vz: 0 }, { front: 95, rear: 95, side: 60, top: 90 }, 40);
        run(0.1);
        expect(inner.state).toBe(State.Burying);
        expect(rocks.stones.filter(({ state }) => state === State.Lying).length).toBeGreaterThan(lying * 0.4);
        run(16);
        expect(rocks.stones.filter((stone) => stone.state === State.Settled && isInside(stone))).toHaveLength(0);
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
        const { rocks, ground, run, shown, packed, count } = fall(7, { detail: { ...DETAIL, settled: 12 }, loose: Loose.Rubble }), all = count();
        run(60);
        const outs = rocks.stones.map(({ body }) => body.y + body.top - ground.groundY(body.x, body.z));
        expect(rocks.stones).toHaveLength(12);
        expect(rocks.stones.every(({ state }) => state === State.Settled)).toBe(true);
        expect(Math.min(...outs)).toBeGreaterThan(5);
        expect(Math.max(...outs)).toBeLessThan(75);
        expect(Math.max(...outs)).toBeGreaterThan(1.5 * Math.min(...outs));
        // The others have made room, and everybody who is seen is known under the number that he has now.
        expect(packed[packed.length - 1]).toBeLessThan(all / 4);
        expect([...shown].sort((a, b) => a - b)).toEqual(rocks.stones.flatMap(({ body }) => body.parts.map(({ number }) => number)).sort((a, b) => a - b));
        rocks.shake({ x: rocks.stones[0].body.x + 20, y: 0, z: rocks.stones[0].body.z, power: 1.5 });
        expect(rocks.stones[0].state).toBe(State.Falling);
        run(60);
        expect(rocks.stones.every(({ state }) => state === State.Settled)).toBe(true);
    });
    test('leaves some stones on firm ground that nobody stumbles over, and none where something is built on them', () => {
        const { rocks, ground, run } = fall(7, { detail: { ...DETAIL, settled: 12 } });
        run(60);
        expect(rocks.stones).toHaveLength(12);
        for (const { body } of rocks.stones) expect(body.y + body.top - ground.groundY(body.x, body.z)).toBeLessThan(74);
        ground.roofY = () => 100;
        run(4);
        expect(rocks.isBusy).toBe(false);
    });
    test('leaves nothing on the edge of a wall that would hang in the air', () => {
        let above = 0;
        for (const seed of [1, 2, 3, 4, 5, 6]) {
            const { rocks, ground, walls: [wall] } = fall(seed, { detail: { ...DETAIL, stay: 3, settled: 500 } }), middle = wall.length / 2;
            // Thrown back on to the high ground.
            rocks.fling(() => flingStones({ x: wall.x - wall.outZ * middle, z: wall.z + wall.outX * middle, low: wall.top, high: wall.top + 200, outX: -wall.outX, outZ: -wall.outZ, wide: 700 }, 60, 2, new VfxRandom(seed)), { ...DETAIL, stay: 3, settled: 500 });
            for (let i = 0; i < 60 * 50; i++) rocks.update(1 / 60);
            for (const { state, body: { x, z, reach } } of rocks.stones) {
                if (state === State.Settled && ground.groundY(x, z) > 3 * LEVEL) {
                    above++;
                    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(ground.groundY(x + dx * reach, z + dz * reach)).toBeGreaterThan(3 * LEVEL);
                }
            }
        }
        expect(above).toBeGreaterThan(10);
    });
    test('gives up what lies among the rubble before it takes a stone out of the meadow', () => {
        const lying = (settled: number) => {
            const { rocks, ground, run } = fall(7, { detail: { ...DETAIL, stay: 3, settled } });
            ground.looseOf = (index) => (Math.floor(index / SIZE) <= EDGE ? Loose.Rubble : Loose.None);
            run(60);
            const all = rocks.stones.filter(({ state }) => state === State.Settled), open = all.filter(({ isInTheOpen }) => isInTheOpen);
            return { all: all.length, open: open.length };
        };
        const free = lying(1000), few = lying(Math.ceil(free.open * 1.2));
        expect(free.open).toBeGreaterThan(5);
        expect(free.all).toBeGreaterThan(1.3 * free.open);
        expect(few.all).toBeLessThanOrEqual(Math.ceil(free.open * 1.2));
        expect(few.open).toBeGreaterThanOrEqual(free.open);
    });
    test('leaves what it has thrown into a meadow on top of the grass', () => {
        const { ground, walls: [wall] } = collapse(), middle = wall.length / 2;
        const rocks = new RockFall(new StoneGround(ground), { add: () => 0, place: () => { }, hide: () => { }, release: () => { }, pack: (first) => first }, new VfxRandom(5), { loosened: () => { }, hit: () => { }, broke: () => { }, splashed: () => { }, settled: () => { } });
        const flights = flingStones({ x: wall.x - wall.outZ * middle, z: wall.z + wall.outX * middle, low: 0, high: 4 * LEVEL, outX: wall.outX, outZ: wall.outZ, wide: 200 }, 250, 1, new VfxRandom(3));
        rocks.fling(() => flights, { ...DETAIL, stay: 4, settled: 100 });
        for (let i = 0; i < 60 * 40; i++) rocks.update(1 / 60);
        const lying = rocks.stones.filter(({ state, body }) => state === State.Settled && ground.looseOf(ground.indexAt(body.x, body.z)) === Loose.None);
        expect(lying.length).toBeGreaterThan(flights.length * 0.6);
        const heights = lying.map(({ body }) => body.y + body.top - ground.groundY(body.x, body.z));
        // Blades of grass are up to 25 units high.
        expect(heights.filter((height) => height > 28).length).toBeGreaterThan(lying.length * 0.6);
        // Nobody stands in one of them up to his hips.
        lying.forEach(({ body }, i) => expect(heights[i]).toBeLessThan(Math.min(72, clearanceAt(body.x, body.z, body.reach)) + 1));
    });
    test('throws stones into the open, a bomb more of them and further than a tank', () => {
        const [wall] = collapse().walls, middle = wall.length / 2, source = { x: wall.x - wall.outZ * middle, z: wall.z + wall.outX * middle, low: 0, high: 4 * LEVEL, outX: wall.outX, outZ: wall.outZ, wide: 200 };
        const land = (power: number) => {
            const { rocks, run } = fall(5), known = new Set(rocks.stones);
            rocks.fling(() => flingStones(source, power, 1, new VfxRandom(3)), { ...DETAIL, stay: 60, settled: 100 });
            // They are made in the frames after the hit.
            run(0.05);
            const thrown = rocks.stones.filter((stone) => !known.has(stone));
            run(8);
            const ways = thrown.map(({ body }) => (body.z - source.z) / TILE).sort((a, b) => b - a);
            expect(ways.every((way) => way > -0.5)).toBe(true);
            return { count: thrown.length, furthest: ways[1] };
        };
        const tank = land(53), bomb = land(350);
        expect(bomb.count).toBeGreaterThan(1.5 * tank.count);
        expect(bomb.furthest).toBeGreaterThan(1.4 * tank.furthest);
        expect(tank.furthest).toBeGreaterThan(1);
        expect(bomb.furthest).toBeLessThan(9);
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
/** Falls on top of each other, with the stones that the graphics card gets. */
function storm(count: number, between: number, seconds: number) {
    const { ground, walls: [wall] } = collapse(), group = new THREE.Group(), field = new StoneField({ group, uniforms: createViewUniforms() });
    ground.looseOf = () => Loose.Rubble;
    const quiet = () => { }, stay = 22, rocks = new RockFall(new StoneGround(ground), field, new VfxRandom(5), { loosened: quiet, hit: quiet, broke: quiet, splashed: quiet, settled: quiet });
    const run = (time: number) => { for (let i = 0; i < time * 30; i++) rocks.update(1 / 30); }, made: number[] = [];
    for (let i = 0; i < count; i++) {
        const before = (rocks as any).batches.size;
        rocks.breakWall(wall, Coat.Meadow, 384, { x: wall.x, y: 100, z: wall.z, speed: 210, reach: 260 }, { ...DETAIL, stay, settled: 420 });
        rocks.update(1 / 30);
        rocks.update(1 / 30);
        made.push((rocks as any).batches.size - before);
        run(between);
    }
    run(seconds);
    return { rocks, field, group, made, run };
}
describe('the stones of many falls', () => {
    test('find room: twenty walls within a minute all break into blocks', () => {
        const { made } = storm(20, 3, 0);
        expect(Math.min(...made)).toBeGreaterThan(10);
    }, 30000);
    test('take only the room that they still need', () => {
        const { rocks, group } = storm(4, 1, 60), left = rocks.stones.flatMap(({ body }) => body.parts).length;
        const drawn = group.children.reduce((sum, { geometry }: any) => sum + new Set(Array.from({ length: geometry.drawRange.count }, (_, i) => geometry.attributes.aStone.array[i * 4] + geometry.attributes.aStone.array[i * 4 + 1] * 256)).size, 0);
        expect(left).toBeGreaterThan(10);
        // One corner belongs to the mesh that only has the shader built.
        expect(drawn - 1).toBeLessThan(left / 0.7);
    });
    test('look the same when they move together, and are inside of the ball that tells whether they are seen', () => {
        const { rocks, field, group } = storm(3, 1, 24), { data } = field as any;
        const spots = () => {
            const found: string[] = [];
            for (const { geometry } of group.children.slice(1) as THREE.Mesh[]) {
                const { aPlace, aStone, aRim } = geometry.attributes as Record<string, THREE.BufferAttribute>, { center, radius } = geometry.boundingSphere!;
                for (let i = 0; i < geometry.drawRange.count; i += 3) {
                    const at = (aStone.getX(i) + aStone.getY(i) * 256) * 8, turn = new THREE.Quaternion(data[at], data[at + 1], data[at + 2], data[at + 3]);
                    if (turn.length() < 0.7) continue;
                    const place = new THREE.Vector3().fromBufferAttribute(aPlace, i).applyQuaternion(turn).add(new THREE.Vector3(data[at + 4], data[at + 5], data[at + 6]));
                    expect(place.distanceTo(center)).toBeLessThan(radius + 1);
                    found.push([place.x, place.y, place.z, aRim.getX(i), aStone.getZ(i), aStone.getW(i)].map((value) => value.toFixed(1)).join());
                }
            }
            return found.sort();
        };
        const before = spots(), room = group.children.length;
        expect((rocks as any).tidy(true)).toBe(true);
        expect(group.children).toHaveLength(room);
        expect(before.length).toBeGreaterThan(1000);
        expect(spots()).toEqual(before);
    });
});
