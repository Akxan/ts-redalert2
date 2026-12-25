import { describe, expect, test } from 'bun:test';
import { Coords } from '@/game/Coords';
import { BreachCause } from '@/game/breach/groundTypes';
import { TerrainType } from '@/engine/type/TerrainType';
import { Loose } from '@/game/breach/GroundPlan';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { createLandGeometry, createWallGeometry, createWaterGeometry, moveLand } from '@/engine/view3d/ground/groundMesh';
import { createMap } from './fixture';

const LEVEL = Coords.tileHeightToWorld(1), FRAME = 1 / 60, SIZE = 12;
function createCliff() {
    const world = createMap(SIZE, (rx) => ({ z: rx >= 6 ? 4 : 0 }));
    const ground = new GroundModel(world.map, TheaterType.Temperate);
    const change = (cells: [rx: number, ry: number, z: number][], cause?: BreachCause) => {
        const tiles = cells.map(([rx, ry, z]) => Object.assign(world.getTile(rx, ry)!, { z }));
        ground.reshape(tiles, cause);
    };
    const wait = (seconds: number) => {
        for (let i = 0; i < Math.round(seconds / FRAME); i++) {
            ground.motion.advance(FRAME);
        }
    };
    return { ground, change, wait };
}
type Quad = { cell: [number, number]; out: [number, number]; top: [number, number]; foot: [number, number] };
/** Walls as they are drawn: the vertex shader adds the way that is left. */
function readWalls(ground: GroundModel, left = 0, top = 0, size = SIZE): Quad[] {
    const { attributes: { position, aOut, aCell, aHigh } } = createWallGeometry(ground, left, top, size), { motion } = ground, quads: Quad[] = [];
    const heightOf = (i: number) => {
        const cell = [aCell.getX(i), aCell.getY(i)], out = [aOut.getX(i), aOut.getZ(i)];
        const lag = (rx: number, ry: number) => rx < 0 || ry < 0 || rx >= SIZE || ry >= SIZE ? 0
            : motion.lagOf(rx + ry * SIZE, Math.min(1, Math.max(0, position.getX(i) / 256 - rx)), Math.min(1, Math.max(0, position.getZ(i) / 256 - ry)));
        const high = aHigh.getX(i);
        return position.getY(i) + high * lag(cell[0], cell[1]) + (1 - high) * lag(cell[0] + out[0], cell[1] + out[1]);
    };
    for (let i = 0; i < position.count; i += 4) {
        quads.push({ cell: [aCell.getX(i), aCell.getY(i)], out: [aOut.getX(i), aOut.getZ(i)], top: [heightOf(i), heightOf(i + 2)], foot: [heightOf(i + 1), heightOf(i + 3)] });
    }
    return quads;
}
/** Every step between two cells that one can see right now has to be closed by a wall of just that height. */
function findGaps(ground: GroundModel): string[] {
    const walls = readWalls(ground), gaps: string[] = [], own = [0, 0, 0, 0], other = [0, 0, 0, 0];
    const SIDES = [[-1, 0, 1, 0, 2, 3], [1, 0, 3, 2, 0, 1], [0, -1, 2, 1, 3, 0], [0, 1, 0, 3, 1, 2]];
    for (let ry = 0; ry < SIZE; ry++) {
        for (let rx = 0; rx < SIZE; rx++) {
            ground.shownCorners(rx + ry * SIZE, own);
            for (const [dx, dz, from, to, otherFrom, otherTo] of SIDES) {
                const x = rx + dx, z = ry + dz;
                if (x < 0 || z < 0 || x >= SIZE || z >= SIZE) {
                    continue;
                }
                ground.shownCorners(x + z * SIZE, other);
                if (own[from] - other[otherFrom] < 1 && own[to] - other[otherTo] < 1) {
                    continue;
                }
                const wall = walls.find(({ cell, out }) => cell[0] === rx && cell[1] === ry && out[0] === dx && out[1] === dz);
                const fits = wall && Math.abs(wall.top[0] - own[from]) < 0.1 && Math.abs(wall.top[1] - own[to]) < 0.1 &&
                    wall.foot[0] < other[otherFrom] + 0.1 && wall.foot[1] < other[otherTo] + 0.1;
                if (!fits) {
                    gaps.push(`${rx},${ry} to ${x},${z}: ${JSON.stringify(wall)} ${own} ${other}`);
                }
            }
        }
    }
    return gaps;
}
describe('land mesh', () => {
    test('moves some cells in place and sends only them', () => {
        const { ground, change, wait } = createCliff(), land = createLandGeometry(ground, 0, 0, SIZE);
        const { position } = land.geometry.attributes, first = land.corners.get(6 + 5 * SIZE)!, before = position.array.slice();
        (position as any).clearUpdateRanges();
        change([[6, 5, 0]], BreachCause.Collapse);
        wait(0.7);
        moveLand(land, ground, [6 + 5 * SIZE]);
        expect(position.getY(first)).toBeCloseTo(ground.mapY(6.01 * 256, 5.99 * 256), 1);
        expect((position as any).updateRanges).toEqual([{ start: first * 3, count: 12 }]);
        for (let i = 0; i < position.array.length; i++) {
            if (i < first * 3 || i >= first * 3 + 12) {
                expect(position.array[i]).toBe(before[i]);
            }
        }
        wait(1);
        moveLand(land, ground, [6 + 5 * SIZE]);
        const fresh = createLandGeometry(ground, 0, 0, SIZE).geometry.attributes;
        expect([...position.array]).toEqual([...fresh.position.array]);
    });
    test('the shade of the neighbours comes along', () => {
        const { ground, change } = createCliff(), land = createLandGeometry(ground, 0, 0, SIZE);
        change([[2, 5, 1], [3, 5, 1]]);
        const near: number[] = [];
        for (let ry = 4; ry <= 6; ry++) {
            for (let rx = 1; rx <= 4; rx++) {
                near.push(rx + ry * SIZE);
            }
        }
        moveLand(land, ground, near);
        expect([...land.geometry.attributes.aSlope.array]).toEqual([...createLandGeometry(ground, 0, 0, SIZE).geometry.attributes.aSlope.array]);
    });
    test('has no gap at any time of a collapse, and nothing too much in the end', () => {
        const { ground, change, wait } = createCliff();
        expect(findGaps(ground)).toEqual([]);
        // A slope of single steps, dug into the high ground, with a heap before it.
        change([[4, 5, 1], [5, 5, 2], [6, 5, 2], [7, 5, 3], [4, 6, 1], [5, 6, 2], [6, 6, 2], [7, 6, 3]], BreachCause.Collapse);
        for (let i = 0; i < 90; i++) {
            expect(findGaps(ground)).toEqual([]);
            wait(FRAME);
        }
        expect(ground.motion.isMoving).toBe(false);
        const walls = readWalls(ground).filter(({ cell: [rx, ry], out: [dx, dz] }) => rx + dx >= 0 && rx + dx < SIZE && ry + dz >= 0 && ry + dz < SIZE);
        expect(walls.every(({ top, foot }) => Math.max(top[0] - foot[0], top[1] - foot[1]) > LEVEL * 0.9)).toBe(true);
    });
    test('walls that vanish stay until the ground lies still', () => {
        const { ground, change, wait } = createCliff();
        change([[5, 5, 4]], BreachCause.Collapse);
        const hasOld = () => readWalls(ground).some(({ cell, out }) => cell[0] === 6 && cell[1] === 5 && out[0] === -1);
        expect(hasOld()).toBe(true);
        wait(0.5);
        expect(hasOld()).toBe(true);
        wait(1.5);
        expect(hasOld()).toBe(false);
        expect(findGaps(ground)).toEqual([]);
    });
    test('squares of the map have all walls once', () => {
        const { ground } = createCliff(), all = readWalls(ground).length;
        let parts = 0;
        for (const top of [0, 5, 10]) {
            for (const left of [0, 5, 10]) {
                parts += readWalls(ground, left, top, 5).length;
            }
        }
        expect(parts).toBe(all);
    });
});
describe('water beside rubble', () => {
    test('goes on below it as level as it is, and not below land that has always been there', () => {
        const wet = (rx: number, ry: number) => rx < 5 && ry > 3, { map, getTile } = createMap(SIZE, (rx, ry) => ({ z: 0, terrainType: wet(rx, ry) ? TerrainType.Water : TerrainType.Clear }));
        const ground = new GroundModel(map, TheaterType.Temperate), fallen = [[3, 6, 0], [4, 6, 1], [5, 6, 2]] as const;
        ground.reshape(fallen.map(([rx, ry, z]) => Object.assign(getTile(rx, ry)!, { z, rampType: 1, terrainType: TerrainType.Rubble })));
        const isWater = (index: number) => wet(index % SIZE, Math.floor(index / SIZE)) && ground.looseOf(index) === Loose.None;
        const { position } = createWaterGeometry(ground, 0, 0, SIZE, isWater, 9, () => ({ distance: 9999, softness: 0, below: 0 })).attributes, cells = new Map<string, number[]>();
        for (let i = 0; i < position.count; i += 4) {
            cells.set(`${position.getX(i) / 256},${position.getZ(i) / 256}`, [0, 1, 2, 3].map((k) => position.getY(i + k)));
        }
        fallen.forEach(([rx, ry]) => expect(cells.get(`${rx},${ry}`)).toEqual([-9, -9, -9, -9]));
        expect(cells.get('2,6')).toEqual([-9, -9, -9, -9]);
        expect(cells.has('5,5')).toBe(false);
        expect(cells.has('6,6')).toBe(false);
    });
    test('goes on below a high bank as deep as beside it, and up a gentle one with the land', () => {
        const wet = (rx: number) => rx < 5, { map } = createMap(SIZE, (rx, ry) => ({ z: wet(rx) || ry < 6 ? 0 : 4, rampType: rx === 5 && ry < 6 ? 1 : 0, terrainType: wet(rx) ? TerrainType.Water : TerrainType.Clear }));
        const ground = new GroundModel(map, TheaterType.Temperate), corners = [0, 0, 0, 0], levels = (cell: string) => cells.get(cell);
        const { position } = createWaterGeometry(ground, 0, 0, SIZE, (index) => index % SIZE < 6, 9, () => ({ distance: 9999, softness: 0, below: 0 })).attributes, cells = new Map<string, number[]>();
        for (let i = 0; i < position.count; i += 4) {
            cells.set(`${position.getX(i) / 256},${position.getZ(i) / 256}`, [0, 1, 2, 3].map((k) => position.getY(i + k)));
        }
        expect(levels('5,8')).toEqual([-9, -9, -9, -9]);
        expect(levels('4,8')).toEqual([-9, -9, -9, -9]);
        ground.corners(5 + 2 * SIZE, corners);
        expect(Math.max(...corners)).toBeGreaterThan(50);
        expect(Math.max(...levels('5,2')!)).toBeCloseTo(Math.max(...corners) - 9, 3);
    });
});
