import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { findFallingWalls } from '@/engine/vfx/breach/fall/findFallingWalls';
import { RockFall } from '@/engine/vfx/breach/fall/RockFall';
import { Coat } from '@/engine/vfx/breach/fall/Stone';
import { State } from '@/engine/vfx/breach/fall/StoneFall';
import { StoneGround } from '@/engine/vfx/breach/fall/StoneGround';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { CellChange } from '@/game/breach/groundTypes';
import { createMap } from './fixture';
const TILE = 256, EDGE = 14, FIRST = 12, LAST = 14, HULL = { front: 110, rear: 110, side: 62, top: 90 }, TANK = 45;
/** The blocks of a wall three cells long, which lie before it. */
function createHeap(seed: number) {
    const { map, getTile } = createMap(32, (_rx, ry) => (ry < EDGE ? { z: 4 } : {})), ground = new GroundModel(map, TheaterType.Temperate), cells: CellChange[] = [];
    for (let rx = FIRST; rx <= LAST; rx++) {
        const tile = getTile(rx, EDGE - 1)! as any, before = { z: 4, rampType: 0, terrainType: tile.terrainType };
        tile.z = 0;
        cells.push({ tile, before, after: { ...before, z: 0 } } as unknown as CellChange);
    }
    ground.reshape(cells.map(({ tile }) => tile) as any);
    const [wall] = findFallingWalls(cells, ground), middle = wall.length / 2, told = { hit: 0 };
    let made = 0;
    const rocks = new RockFall(new StoneGround(ground), { add: (stones) => (made += stones.length) - stones.length, place: () => { }, hide: () => { }, release: () => { }, pack: (_first, kept) => (made += kept.length) - kept.length }, new VfxRandom(seed),
        { loosened: () => { }, hit: () => void told.hit++, broke: () => { }, splashed: () => { }, settled: () => { } });
    rocks.breakWall(wall, Coat.Meadow, middle, { x: wall.x - wall.outZ * middle, y: 120, z: wall.z + wall.outX * middle, speed: 210, reach: 260 }, { coarse: 1, isDeep: true, isFine: true, most: 80, crumbs: 1.6, stay: 60 });
    const run = (seconds: number, each = (_dt: number) => { }) => { for (let i = 0; i < seconds * 60; i++) { each(1 / 60); rocks.update(1 / 60); } };
    run(11);
    return { rocks, ground, told, run };
}
/** Drives along the foot of the wall that has fallen. @returns How far the blocks have gone the same way */
function drive({ rocks, run }: ReturnType<typeof createHeap>, speed: number) {
    const from = new Map(rocks.stones.map((stone) => [stone, stone.body.x])), z = (EDGE + 0.1) * TILE;
    let x = (FIRST - 4) * TILE, highest = 0;
    run(((LAST - FIRST + 9) * TILE) / speed, (dt) => {
        rocks.meet({ x: x += speed * dt, y: 0, z, dirX: 1, dirZ: 0, vx: speed, vz: 0 }, HULL, TANK);
        // Those that lie below the middle of the tank by now. Others may lie or fall on its roof.
        for (const { body, state } of rocks.stones) {
            if (state !== State.Falling && body.y < HULL.top && Math.abs(body.x - x) < 40 && Math.abs(body.z - z) < 25) {
                highest = Math.max(highest, body.y + body.top);
            }
        }
    });
    run(3);
    return { carried: rocks.stones.filter((stone) => from.has(stone)).map((stone) => stone.body.x - from.get(stone)!), highest };
}
describe('blocks that a tank meets', () => {
    test('are not swept along by a fast one', () => {
        for (const seed of [1, 2, 3]) {
            const { carried } = drive(createHeap(seed), 640);
            expect(carried.length).toBeGreaterThan(20);
            expect(Math.max(...carried)).toBeLessThan(1.5 * TILE);
            expect(carried.filter((way) => way > TILE).length).toBeLessThan(carried.length * 0.08);
        }
    });
    test('go into the ground below it and do not stand in its hull', () => {
        for (const seed of [1, 2, 3]) {
            expect(drive(createHeap(seed), 300).highest).toBeLessThan(HULL.top);
        }
    });
    test('stay where they are when a soldier passes', () => {
        const heap = createHeap(1), from = heap.rocks.stones.map(({ body }) => [body.x, body.y, body.z]);
        heap.rocks.meet({ x: (FIRST + 1) * TILE, y: 0, z: (EDGE + 0.1) * TILE, dirX: 1, dirZ: 0, vx: 90, vz: 0 }, { front: 20, rear: 20, side: 20, top: 90 }, 1);
        expect(heap.rocks.stones.map(({ body }) => [body.x, body.y, body.z])).toEqual(from);
    });
});
