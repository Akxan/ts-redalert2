import { describe, expect, test } from 'bun:test';
import type * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { GroundModel, Surface } from '@/engine/vfx/core/GroundModel';
import { COARSE_CLIFFS, createRock, createTurf, FINE_CLIFFS, Part } from '@/engine/view3d/ground/cliffs/cliffMesh';
import { countLayers, Profile } from '@/engine/view3d/ground/cliffs/cliffShape';
import { type CliffSide, End, findCliffSides, ROOM_AT_CORNER } from '@/engine/view3d/ground/cliffs/cliffSides';
import { BLOCK, blockAt, dice, noiseAt } from '@/engine/view3d/ground/cliffs/rockNoise';
import { createLandGeometry } from '@/engine/view3d/ground/groundMesh';
import { createMap, type TileSpec } from '../vfx/fixture';

const TILE = 256, SIZE = 14, LEVEL = 104.51;

function createGround(spec: (rx: number, ry: number) => TileSpec): GroundModel {
    return new GroundModel(createMap(SIZE, spec).map, TheaterType.Temperate);
}
/** An L of high ground with cliffs of four levels all around, rock at its foot. */
const isHigh = (rx: number, ry: number) => rx >= 4 && rx <= 9 && ry >= 4 && ry <= 9 && !(rx > 6 && ry > 6);
const nextToHigh = (rx: number, ry: number) => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => isHigh(rx + dx, ry + dy)));
const createPlateau = (height = 4) => createGround((rx, ry) => isHigh(rx, ry) ? { z: height } : nextToHigh(rx, ry) ? { terrainType: TerrainType.Cliff } : {});

interface Point {
    x: number;
    y: number;
    z: number;
    part: Part;
}
function readPoints(geometry: THREE.BufferGeometry): Point[] {
    const place = geometry.getAttribute('position'), where = geometry.getAttribute('aWhere');
    return Array.from({ length: place.count }, (_, i) => ({ x: place.getX(i), y: place.getY(i), z: place.getZ(i), part: (where ? where.getW(i) & 7 : 0) as Part }));
}
/** Sides at which only one triangle ends: the borders of a surface. */
function findOpenEdges(geometry: THREE.BufferGeometry, isWanted: (point: Point) => boolean): [Point, Point][] {
    const points = readPoints(geometry), index = geometry.index!, edges = new Map<string, [Point, Point, number]>();
    const keyOf = ({ x, y, z }: Point) => [x, y, z].map((value) => Math.round(value * 4)).join();
    for (let i = 0; i < index.count; i += 3) {
        const corners = [0, 1, 2].map((corner) => points[index.getX(i + corner)]), keys = corners.map(keyOf);
        // Where two walls meet in a corner some triangles have shrunk to a line.
        if (!corners.every(isWanted) || new Set(keys).size < 3) {
            continue;
        }
        for (let corner = 0; corner < 3; corner++) {
            const next = (corner + 1) % 3, key = [keys[corner], keys[next]].sort().join('|'), edge = edges.get(key);
            edge ? edge[2]++ : edges.set(key, [corners[corner], corners[next], 1]);
        }
    }
    return [...edges.values()].filter(([, , count]) => count === 1).map(([from, to]) => [from, to]);
}

/** High ground with a way up through the cliff, and a second storey on it. */
const createWayUp = () => createGround((rx, ry) => {
    if (ry >= 6 && ry <= 7 && rx >= 5 && rx <= 8) {
        return { z: rx - 5, rampType: 1 };
    }
    return rx > 8 ? { z: rx > 10 && ry > 4 && ry < 10 ? 8 : 4 } : rx > 4 ? { terrainType: TerrainType.Cliff } : {};
});
/** The L of high ground with a slope that leads almost up to it, and at its foot tiles of rock and tiles that somebody can walk on by turns. */
const isSlope = (rx: number, ry: number) => ry >= 6 && ry <= 7 && rx >= 1 && rx <= 3;
const createMixed = () => createGround((rx, ry) => {
    if (isSlope(rx, ry)) {
        return { z: rx - 1, rampType: 1 };
    }
    return isHigh(rx, ry) ? { z: 4 } : nextToHigh(rx, ry) && (rx + ry * 2) % 5 < 3 ? { terrainType: TerrainType.Cliff } : {};
});
/**
 * Looks at the ground from one side, pixel by pixel, and returns the places where something is drawn all around but nothing at them.
 * @param yaw Degrees, from where the viewer looks
 */
function findHoles(geometries: THREE.BufferGeometry[], yaw: number): string[] {
    const PIXEL = 5, MOST = 900, angle = (yaw * Math.PI) / 180, away = [-Math.sin(angle), -Math.cos(angle)], isSeen = new Uint8Array(MOST * MOST), holes: string[] = [];
    for (const geometry of geometries) {
        const points = readPoints(geometry), index = geometry.index!;
        const seen = points.map(({ x, y, z }) => [((x - 7 * TILE) * -away[1] + (z - 7 * TILE) * away[0]) / PIXEL + MOST / 2, (((x - 7 * TILE) * away[0] + (z - 7 * TILE) * away[1]) * 0.5 + y * 0.866) / PIXEL + MOST / 2]);
        for (let i = 0; i < index.count; i += 3) {
            const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)], [[ax, ay], [bx, by], [cx, cy]] = corners.map((corner) => seen[corner]);
            const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
            if (points[corners[0]].part > Part.Edge || Math.abs(area) < 1e-9) {
                continue;
            }
            for (let py = Math.max(0, Math.floor(Math.min(ay, by, cy))); py <= Math.min(MOST - 1, Math.max(ay, by, cy)); py++) {
                for (let px = Math.max(0, Math.floor(Math.min(ax, bx, cx))); px <= Math.min(MOST - 1, Math.max(ax, bx, cx)); px++) {
                    const x = px + 0.5, y = py + 0.5, b = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, c = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
                    if (b >= -1e-6 && c >= -1e-6 && b + c <= 1 + 1e-6) {
                        isSeen[px + py * MOST] = 1;
                    }
                }
            }
        }
    }
    const isDrawn = (px: number, py: number, dx: number, dy: number) => Array.from({ length: 30 }, (_, i) => isSeen[px + dx * (i + 1) + (py + dy * (i + 1)) * MOST]).some(Boolean);
    for (let py = 40; py < MOST - 40; py++) {
        for (let px = 40; px < MOST - 40; px++) {
            if (!isSeen[px + py * MOST] && isDrawn(px, py, 1, 0) && isDrawn(px, py, -1, 0) && isDrawn(px, py, 0, 1) && isDrawn(px, py, 0, -1)) {
                holes.push(`${yaw}: ${px},${py}`);
            }
        }
    }
    return holes;
}

describe('the sides of the cliffs', () => {
    test('every step of the ground has one, and each knows how it goes on', () => {
        const sides = findCliffSides(createPlateau());
        // An L has as many sides as the square around it.
        expect(sides.length).toBe(24);
        const count = (kind: End) => sides.flatMap(({ ends }) => ends).filter((end) => end.kind === kind).length;
        expect([End.Convex, End.Concave, End.Free].map(count)).toEqual([10, 2, 0]);
        expect(sides.every(({ topKind, footKind }) => topKind === Surface.Grass && footKind === Surface.Rock)).toBe(true);
    });
    test('steps of a slope are no cliffs', () => {
        expect(findCliffSides(createGround(() => ({})))).toEqual([]);
        expect(findCliffSides(createGround((rx) => (rx === 5 ? { rampType: 1 } : rx > 5 ? { z: 1 } : {})))).toEqual([]);
    });
    test('a wall above a slope and the higher one beside it are one rock', () => {
        const ends = findCliffSides(createMixed()).filter(({ dx, x }) => dx === -1 && x[0] === 4 * TILE).flatMap(({ ends, z, low }) => ends.map((end, i) => ({ ...end, z: z[i] / TILE, low: low[i] })));
        const [above, beside] = [ends.filter(({ z, low }) => z === 6 && low > 100), ends.filter(({ z, low }) => z === 6 && low < 100)];
        expect(above).toHaveLength(1);
        expect(beside).toHaveLength(1);
        expect(above[0]).toMatchObject({ kind: End.Straight, base: 0 });
        expect(beside[0]).toMatchObject({ kind: End.Straight, base: 0, room: above[0].room });
    });
    test('where somebody can walk below it the rock keeps back', () => {
        const open = findCliffSides(createGround((rx, ry) => (isHigh(rx, ry) ? { z: 4 } : {})));
        expect(Math.max(...open.map(({ room }) => room))).toBeLessThan(30);
        expect(Math.min(...findCliffSides(createPlateau()).map(({ room }) => room))).toBeGreaterThan(100);
    });
});
describe('the shape of the rock', () => {
    const column = { x: 1024, z: 2048, ox: 1, oz: 0, high: 418, low: 0, base: 0, room: 205, strength: 1, corner: 0 };
    test('it leans back from its foot to its edge, and has layers down into the ground', () => {
        const count = countLayers(418), profile = new Profile(column, count);
        expect(profile.tops.length).toBe(count + 1);
        expect(profile.tops.every((top, i) => !i || top < profile.tops[i - 1])).toBe(true);
        expect(profile.tops[count]).toBeLessThan(20);
        expect(profile.outs[count - 1]).toBeGreaterThan(profile.outs[0]);
    });
    test('a low wall is thin, and one without height is none', () => {
        const thick = (high: number) => Math.max(...new Profile({ ...column, high }, 3).outs);
        expect(thick(100)).toBeLessThan(thick(300));
        expect(thick(0)).toBe(0);
    });
    test('the numbers are those of the shader', () => {
        // `scramble` counted by hand for one cell with a negative number in 32 bits.
        const mask = 0xffffffffn, wrap = (value: bigint) => value & mask;
        let n = wrap(BigInt(-7) * 73856093n) ^ wrap(12n * 19349663n);
        n = wrap((n ^ (n >> 15n)) * 2246822519n);
        n = wrap((n ^ (n >> 13n)) * 3266489917n);
        expect(dice(-7, 12)).toBe(Number(n ^ (n >> 16n)));
        const values = Array.from({ length: 2000 }, (_, i) => noiseAt(i * 37, i * 91, 1300, 1));
        expect(Math.min(...values)).toBeLessThan(0.15);
        expect(Math.max(...values)).toBeGreaterThan(0.85);
    });
    test('a layer is split into blocks of uneven width', () => {
        const widths: number[] = [];
        let last = blockAt(0, 0, 500, 2), start = 0;
        for (let x = 0; x < 6000; x += 4) {
            const own = blockAt(x, 0, 500, 2);
            if (own !== last) {
                widths.push(x - start);
                [last, start] = [own, x];
            }
        }
        expect(widths.length).toBeGreaterThan(6000 / (BLOCK[0] + BLOCK[1]) / 1.5);
        expect(Math.max(...widths)).toBeGreaterThan(Math.min(...widths) * 1.8);
    });
});
describe('the mesh of the cliffs', () => {
    const ground = createPlateau(), sides = findCliffSides(ground);
    for (const [name, detail] of [['fine', FINE_CLIFFS], ['coarse', COARSE_CLIFFS]] as const) {
        test(`${name}: the walls close around the plateau without a gap`, () => {
            const rock = createRock(ground, sides, detail), isFace = ({ part }: Point) => part === Part.Rock || part === Part.Edge;
            expect(rock.getAttribute('position').array.every(Number.isFinite)).toBe(true);
            // Only below the ground and under the turf the surface ends.
            const open = findOpenEdges(rock, isFace).filter(([from, to]) => from.y > 0 && to.y > 0 && !(from.y > 380 && to.y > 380));
            expect(open).toEqual([]);
        });
        test(`${name}: the turf closes as well`, () => {
            const turf = createTurf(sides, detail, ground.width), heights = readPoints(turf).map(({ y }) => y);
            expect(Math.max(...heights)).toBeCloseTo(4 * LEVEL, 1);
            expect(Math.min(...heights)).toBeGreaterThan(4 * LEVEL - 20);
            // One border lies on the land, the other one is its edge: both go round once.
            const open = findOpenEdges(turf, () => true), lengths = open.reduce((sum, [from, to]) => sum + Math.hypot(from.x - to.x, from.z - to.z), 0);
            expect(open.every(([from, to]) => Math.abs(from.y - to.y) < 8)).toBe(true);
            expect(lengths).toBeLessThan(2.6 * 24 * TILE);
        });
    }
    for (const [name, create] of [['a plateau', createPlateau], ['a way up and a second storey', createWayUp], ['a slope beside walls with a mixed foot', createMixed]] as const) {
        test(`${name}: no side shows a hole in the ground`, () => {
            const own = create(), walls = findCliffSides(own);
            const all = [createLandGeometry(own, 0, 0, SIZE).geometry, createTurf(walls, FINE_CLIFFS, SIZE), createRock(own, walls, FINE_CLIFFS)];
            expect([45, 135, 200, 225, 315].flatMap((yaw) => findHoles(all, yaw))).toEqual([]);
        });
    }
    test('nothing reaches over the tile at the foot, and nothing into the plateau', () => {
        const points = readPoints(createRock(ground, sides, FINE_CLIFFS));
        expect(points.filter(({ x, z }) => !nextToHigh(Math.floor(x / TILE), Math.floor(z / TILE)))).toEqual([]);
        const isInside = ({ x, z }: Point) => [-1, 1].every((dx) => [-1, 1].every((dz) => isHigh(Math.floor((x + dx * 20) / TILE), Math.floor((z + dz * 20) / TILE))));
        expect(points.filter((point) => point.part === Part.Rock && isInside(point))).toEqual([]);
    });
    test('where somebody can pass neither rock nor turf reaches far over the way', () => {
        const own = createMixed(), walls = findCliffSides(own), all = [createRock(own, walls, FINE_CLIFFS), createTurf(walls, FINE_CLIFFS, SIZE)].flatMap(readPoints);
        const reaches = [0, 0];
        all.filter(({ part }) => part <= Part.Edge).forEach(({ x, z }) => {
            const rx = Math.floor(x / TILE), ry = Math.floor(z / TILE), index = rx + ry * SIZE;
            if (isHigh(rx, ry) || own.surfaceOf(index) === Surface.Rock || !own.contains(index)) {
                return;
            }
            // Way to the nearest tile that stands higher or is rock. A tile that only touches a corner between rocks may lose a little more.
            const ways = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => {
                const nx = rx + dx, ny = ry + dy, isOther = isHigh(nx, ny) || isSlope(rx, ry) || isSlope(nx, ny) || own.surfaceOf(nx + ny * SIZE) === Surface.Rock;
                return isOther ? Math.hypot(Math.max(nx * TILE - x, 0, x - (nx + 1) * TILE), Math.max(ny * TILE - z, 0, z - (ny + 1) * TILE)) : Infinity;
            }));
            const isBeside = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => isHigh(rx + dx, ry + dy) || isSlope(rx + dx, ry + dy));
            reaches[isBeside ? 0 : 1] = Math.max(reaches[isBeside ? 0 : 1], Math.min(...ways));
        });
        expect(all.length).toBeGreaterThan(5000);
        expect(reaches[0]).toBeLessThan(26.5);
        expect(reaches[1]).toBeLessThan(ROOM_AT_CORNER * Math.SQRT1_2 + 0.5);
    });
    test('a corner that sticks out is round from its top to its foot', () => {
        const own = createMixed(), walls = findCliffSides(own).filter(({ ends }) => ends.some(({ kind, room }) => kind === End.Convex && room >= ROOM_AT_CORNER));
        expect(walls.length).toBeGreaterThan(0);
        for (const { x, z, ends, dx, dz, high, low } of walls) {
            const end = ends[1].kind === End.Convex && ends[1].room >= ROOM_AT_CORNER ? 1 : 0, side = end ? 1 : -1, ox = (dx + dz * side) * Math.SQRT1_2, oz = (dz - dx * side) * Math.SQRT1_2;
            const profile = new Profile({ x: x[end], z: z[end], ox, oz, high: high[end], low: low[end], base: ends[end].base, room: ends[end].room, strength: 1, corner: 1 }, countLayers(418));
            expect(Math.min(...profile.outs.map((_, layer) => profile.outAt(layer, profile.heightAt(layer, 0.5), 0)))).toBeGreaterThan(14);
        }
    });
    test('the surface of the rock runs on over the seams between walls', () => {
        const rock = createRock(ground, sides, FINE_CLIFFS), points = readPoints(rock), seed = rock.getAttribute('aSeed'), known = new Map<string, number>();
        // Corners of tiles at which it jumps.
        const jumps = new Set<string>();
        let met = 0;
        points.forEach(({ x, y, z, part }, i) => {
            const key = [x, y, z].map((value) => Math.round(value * 8)).join(), other = known.get(key);
            if (part > Part.Edge || other === undefined) {
                known.set(key, i);
                return;
            }
            met++;
            if (Math.abs(seed.getZ(i) - seed.getZ(other)) > 0.5 || Math.abs(seed.getW(i) - seed.getW(other)) > 0.5) {
                jumps.add([x, z].map((value) => Math.round(value / TILE)).join());
            }
        });
        expect(met).toBeGreaterThan(500);
        // A rock that closes around itself has to have one seam, and in the two inner corners the walls meet at an angle.
        expect(jumps.size).toBeLessThanOrEqual(3);
    });
    test('normals point away from the rock', () => {
        const rock = createRock(ground, sides, FINE_CLIFFS), normal = rock.getAttribute('normal');
        let outwards = 0, count = 0;
        readPoints(rock).forEach(({ x, y, z, part }, i) => {
            if (part === Part.Rock && y > 0 && x < 4 * TILE && z > 5 * TILE && z < 9 * TILE) {
                count++;
                outwards += normal.getX(i) < 0.05 ? 1 : 0;
            }
        });
        expect(count).toBeGreaterThan(500);
        expect(outwards / count).toBeGreaterThan(0.95);
    });
    test('the same map gives the same cliffs', () => {
        const once = createRock(ground, sides, COARSE_CLIFFS).getAttribute('position').array;
        expect(createRock(createPlateau(), findCliffSides(createPlateau()), COARSE_CLIFFS).getAttribute('position').array).toEqual(once);
    });
    test('250 walls take no longer than a moment', () => {
        const many = Array.from({ length: 10 }, () => sides).flat() as CliffSide[], start = performance.now();
        const rock = createRock(ground, many, FINE_CLIFFS), taken = performance.now() - start;
        console.log(`${many.length} walls: ${rock.getAttribute('position').count} vertices, ${rock.index!.count / 3} triangles, ${taken.toFixed(0)} ms`);
        expect(taken).toBeLessThan(2500);
    });
});
