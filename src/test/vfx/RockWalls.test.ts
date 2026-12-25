import { describe, expect, test } from 'bun:test';
import { rampHeights } from '@/game/theater/rampHeights';
import { createLandGeometry } from '@/engine/view3d/ground/groundMesh';
import { Face, FaceBuffer, MARKS } from '@/engine/view3d/ground/rock/FaceBuffer';
import { heightIn, OUTLINE, RockRim, SIDES, TILE, type Wall } from '@/engine/view3d/ground/rock/RockRim';
import { type RockDetail, WallBuilder } from '@/engine/view3d/ground/rock/WallBuilder';
import { hash } from '@/engine/view3d/things/hash';

const LEVEL = 104.5, SIZE = 14;
const FINE: RockDetail = { layer: 62, folds: 8, extras: 1, hasLayers: true, hasFringe: true };
const COARSE: RockDetail = { layer: 150, folds: 4, extras: 0, hasLayers: false, hasFringe: false };
type Shape = (x: number, y: number) => { z: number; ramp?: number };
class Ground {
    readonly width = SIZE;
    readonly height = SIZE;
    readonly held = new Set<number>();
    constructor(readonly shape: Shape, readonly before: Shape = shape) {
    }
    contains = () => true;
    corners = (index: number, target: number[]) => this.read(this.shape, index, target);
    shownCorners = this.corners;
    readonly motion = { isMoving: false };
    firstCorners = (index: number, target: number[]) => this.read(this.before, index, target);
    isHeld = (index: number) => this.held.has(index);
    private read(shape: Shape, index: number, target: number[]): void {
        const { z, ramp = 0 } = shape(index % SIZE, Math.floor(index / SIZE));
        // Heights that should be the same differ by the last digit in the real ground, too.
        rampHeights[ramp].forEach((rise, corner) => (target[corner] = (z + rise) * LEVEL + 2e-5 * hash(index, corner, 3)));
    }
}
interface Built {
    readonly wall: Wall;
    readonly buffer: FaceBuffer;
}
function build(ground: Ground, detail: RockDetail): { rim: RockRim; walls: Built[] } {
    const rim = new RockRim(ground, ground), walls: Built[] = [];
    for (let index = 0; index < SIZE * SIZE; index++) {
        for (let side = 0; side < SIDES.length; side++) {
            const wall = rim.findWall(index, side);
            if (wall) {
                const buffer = new FaceBuffer();
                new WallBuilder(ground, rim, buffer).build(wall, detail);
                walls.push({ wall, buffer });
            }
        }
    }
    return { rim, walls };
}
type Point = readonly [number, number, number];
const pointOf = ({ positions }: FaceBuffer, i: number): Point => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
/** Edges of the rock and the earth of a wall that only one of its triangles has. */
function findOpenEdges({ buffer }: Built): [Point, Point][] {
    const { indices, indexCount, marks, vertexCount } = buffer, names = new Map<string, number>(), edges = new Map<number, [number, number]>();
    // Points at the same place count as one.
    const places = Array.from({ length: vertexCount }, (_, i) => {
        const name = pointOf(buffer, i).map((value) => value.toFixed(2)).join();
        return names.get(name) ?? (names.set(name, i), i);
    });
    for (let t = 0; t < indexCount; t += 3) {
        if (marks[MARKS * indices[t] + 2] > Face.Soil) {
            continue;
        }
        for (let k = 0; k < 3; k++) {
            const a = places[indices[t + k]], b = places[indices[t + (k + 1) % 3]], back = b * vertexCount + a;
            edges.has(back) ? edges.delete(back) : edges.set(a * vertexCount + b, [a, b]);
        }
    }
    return [...edges.values()].map(([a, b]) => [pointOf(buffer, a), pointOf(buffer, b)]);
}
function distanceTo([a, b]: [Point, Point], p: Point): number {
    const way = b.map((value, k) => value - a[k]), length = way.reduce((sum, value) => sum + value * value, 0);
    const share = length ? Math.min(1, Math.max(0, way.reduce((sum, value, k) => sum + value * (p[k] - a[k]), 0) / length)) : 0;
    return Math.hypot(...p.map((value, k) => value - a[k] - way[k] * share));
}
/** Largest distance from the open side of a wall to the next wall there. */
function findWidestGap(walls: Built[]): number {
    const corners = new Map<string, { edges: [Point, Point][]; low: number; wall: Wall }[]>();
    for (const built of walls) {
        const { wall } = built, open = findOpenEdges(built);
        for (const [along, corner, low] of [[0, wall.left, wall.lowFrom], [TILE, wall.right, wall.lowTo]] as const) {
            const x = wall.x + wall.alongX * along, z = wall.z + wall.alongZ * along, way = along ? 1 : -1;
            if (x <= 0 || z <= 0 || x >= SIZE * TILE || z >= SIZE * TILE || corner.high - corner.low < 1) {
                continue;
            }
            // Both ends of such an edge lie in the upright plane that all walls share at this corner.
            const [nx, nz] = corner.turn ? [Math.sign(wall.outX + wall.alongX * way * corner.turn), Math.sign(wall.outZ + wall.alongZ * way * corner.turn)] : [wall.outX, wall.outZ];
            const edges = open.filter((edge) => edge.every(([px, , pz]) => Math.abs((px - x) * nz - (pz - z) * nx) < 0.1 && Math.hypot(px - x, pz - z) < 120));
            const key = `${x},${z}`;
            corners.set(key, [...corners.get(key) ?? [], { edges, low, wall }]);
        }
    }
    let widest = 0;
    for (const meeting of corners.values()) {
        for (const { edges, low, wall } of meeting) {
            const beside = meeting.filter((other) => other.wall !== wall).flatMap((other) => other.edges);
            for (const edge of edges) {
                for (const share of [0, 0.5, 1]) {
                    const p = edge[0].map((value, k) => value + (edge[1][k] - value) * share) as unknown as Point;
                    // What lies in the ground may end where it likes.
                    widest = Math.max(widest, p[1] < low + 0.1 ? 0 : Math.min(...beside.map((other) => distanceTo(other, p))));
                }
            }
        }
    }
    return widest;
}
/** A hill with corners of both kinds, straight walls and steps. */
const hill: Shape = (x, y) => ({ z: x >= 3 && x < 11 && y >= 3 && y < 11 && !(x < 6 && y < 5) && !(x > 8 && y > 7) && !(x === 7 && y === 10) ? 4 : 0 });
/** Anything next to anything: more than two heights at most corners. */
const chaos = (seed: number): Shape => (x, y) => ({ z: [0, 0, 4, 4, 8, 2][Math.floor(hash(x, y, seed) * 6)], ramp: hash(x, y, seed + 1) < 0.3 ? 1 + Math.floor(hash(x, y, seed + 2) * 12) : 0 });
const cut: Shape = (x, y) => (y >= 5 && y < 8 && x >= 3 && x < 7 ? { z: x - 3, ramp: 1 } : hill(x, y));
describe('RockWalls', () => {
    test('walls close around corners and from cell to cell', () => {
        for (const detail of [FINE, COARSE]) {
            expect(findWidestGap(build(new Ground(hill), detail).walls)).toBeLessThan(0.2);
        }
    }, 60000);
    test('walls close where the ground has broken in the match, next to old ones', () => {
        const { walls } = build(new Ground(cut, hill), FINE);
        expect(walls.some(({ wall }) => wall.broken === 1)).toBe(true);
        expect(walls.some(({ wall }) => wall.broken === 0)).toBe(true);
        expect(findWidestGap(walls)).toBeLessThan(0.2);
    }, 60000);
    test('walls close where many heights meet', () => {
        for (let seed = 1; seed <= 3; seed++) {
            expect(findWidestGap(build(new Ground(chaos(seed * 10)), FINE).walls)).toBeLessThan(0.2);
        }
    }, 60000);
    test('the land ends where the wall begins, above it and below it, and the upper ground never leaves its cell', () => {
        for (const ground of [new Ground(hill), new Ground(cut, hill), new Ground(chaos(3))]) {
            const { rim, walls } = build(ground, FINE), ring: number[] = [];
            const readRing = (index: number) => {
                rim.outline(index, ring);
                return new Set(Array.from({ length: ring.length / OUTLINE }, (_, i) => `${ring[OUTLINE * i]},${ring[OUTLINE * i + 1]}`));
            };
            for (const { wall } of walls) {
                const { edge, land } = rim.findRim(wall), above = readRing(wall.index), below = readRing(wall.index + wall.outX + wall.outZ * SIZE);
                const isCrossed = rim.findWall(wall.index + wall.outX + wall.outZ * SIZE, (wall.side + 2) % 4) !== undefined;
                for (let i = 0; i < land.length; i += 3) {
                    expect(above.has(`${land[i]},${land[i + 2]}`)).toBe(true);
                    expect(isCrossed || below.has(`${land[i]},${land[i + 2]}`)).toBe(true);
                    const [x, z] = [land[i] / TILE - wall.rx, land[i + 2] / TILE - wall.ry];
                    expect(Math.min(x, z, 1 - x, 1 - z)).toBeGreaterThan(-0.001);
                    expect(Math.hypot(edge[i] - land[i], edge[i + 2] - land[i + 2])).toBeLessThan(46);
                }
            }
        }
    }, 60000);
    test('seen from above the land has no hole and covers nothing twice', () => {
        for (const ground of [new Ground(hill), new Ground(cut, hill)]) {
            const { geometry } = createLandGeometry(ground as any, 0, 0, SIZE, new RockRim(ground, ground)), { position } = geometry.attributes, index = geometry.index!;
            const nameOf = (i: number) => `${position.getX(i).toFixed(3)},${position.getZ(i).toFixed(3)}`, edges = new Map<string, number>();
            let area = 0;
            for (let t = 0; t < index.count; t += 3) {
                const [a, b, c] = [0, 1, 2].map((k) => index.getX(t + k));
                const own = ((position.getZ(b) - position.getZ(a)) * (position.getX(c) - position.getX(a)) - (position.getX(b) - position.getX(a)) * (position.getZ(c) - position.getZ(a))) / 2;
                // A small fold in a corner does not show: it lies in one plane and is painted by its place.
                expect(own).toBeGreaterThan(-1200);
                area += own;
                [[a, b], [b, c], [c, a]].forEach(([from, to]) => edges.set(`${nameOf(from)}|${nameOf(to)}`, (edges.get(`${nameOf(from)}|${nameOf(to)}`) ?? 0) + 1));
            }
            expect(Math.abs(area - (SIZE * TILE) ** 2)).toBeLessThan(1);
            const alone = [...edges.keys()].filter((name) => !edges.has(name.split('|').reverse().join('|')));
            const isBorder = (name: string) => [0, 1].some((k) => {
                const [a, b] = name.split('|').map((point) => Number(point.split(',')[k]));
                return a === b && (a === 0 || a === SIZE * TILE);
            });
            expect(alone.filter((name) => !isBorder(name))).toEqual([]);
            expect([...edges.values()].every((count) => count === 1)).toBe(true);
        }
    }, 60000);
    test('stones at the foot stay within a quarter of a cell, rock stays below the ground above', () => {
        for (const ground of [new Ground(hill), new Ground(cut, hill), new Ground(chaos(5))]) {
            const heights = [0, 0, 0, 0], below = [0, 0, 0, 0];
            for (const { wall, buffer } of build(ground, FINE).walls) {
                ground.corners(wall.index, heights);
                for (let i = 0; i < buffer.vertexCount; i++) {
                    const [x, y, z] = pointOf(buffer, i), face = buffer.marks[MARKS * i + 2], fx = x / TILE - wall.rx, fz = z / TILE - wall.ry;
                    const isAbove = fx > 0 && fz > 0 && fx < 1 && fz < 1;
                    if (face <= Face.Soil && isAbove) {
                        expect(y).toBeLessThan(heightIn(heights, fx, fz) + 0.1);
                    }
                    const rx = Math.floor(x / TILE), ry = Math.floor(z / TILE);
                    if (face === Face.Scree && rx >= 0 && ry >= 0 && rx < SIZE && ry < SIZE) {
                        ground.corners(rx + ry * SIZE, below);
                        if (y > heightIn(below, x / TILE - rx, z / TILE - ry)) {
                            expect(Math.max(-fx, -fz, fx - 1, fz - 1) * TILE).toBeLessThan(65);
                        }
                    }
                }
            }
        }
    }, 60000);
    test('no point of a wall is far away from its cells', () => {
        for (const ground of [new Ground(hill), new Ground(cut, hill), new Ground(chaos(7))]) {
            for (const { wall, buffer } of build(ground, FINE).walls) {
                for (let i = 0; i < buffer.vertexCount; i++) {
                    const [x, y, z] = pointOf(buffer, i);
                    expect(Math.max(Math.abs(x / TILE - wall.rx - 0.5), Math.abs(z / TILE - wall.ry - 0.5))).toBeLessThan(1.05);
                    expect(y).toBeGreaterThan(Math.min(wall.lowFrom, wall.lowTo) - 9 * LEVEL);
                    expect(y).toBeLessThan(Math.max(wall.highFrom, wall.highTo) + LEVEL);
                }
            }
        }
    }, 60000);
    test('nobody who stands at the foot stands in the rock', () => {
        for (const ground of [new Ground(hill), new Ground(cut, hill)]) {
            for (const { wall, buffer } of build(ground, FINE).walls) {
                for (let i = 0; i < buffer.vertexCount; i++) {
                    const [x, y, z] = pointOf(buffer, i), low = Math.max(wall.lowFrom, wall.lowTo), face = buffer.marks[MARKS * i + 2];
                    if (y > low && y < low + 2 * LEVEL && face <= Face.Soil) {
                        expect((x - wall.x) * wall.outX + (z - wall.z) * wall.outZ).toBeLessThan(65);
                    }
                }
            }
        }
    }, 60000);
    test('everything is the same every time', () => {
        const [a, b] = [0, 1].map(() => build(new Ground(cut, hill), FINE).walls.map(({ buffer }) => [...buffer.positions.slice(0, 3 * buffer.vertexCount)]));
        expect(a).toEqual(b);
    }, 60000);
    test('the edge stays where it is where something stands', () => {
        const ground = new Ground(hill), free = build(ground, FINE), index = 7 + 3 * SIZE, wall = free.rim.findWall(index, 3)!;
        const reach = (rim: RockRim) => Math.max(...rim.findRim(rim.findWall(index, 3)!).out.map((value) => -value));
        expect(wall.broken).toBe(0);
        const before = reach(free.rim);
        ground.held.add(index);
        free.rim.forget([index]);
        expect(reach(free.rim)).toBeLessThan(5);
        expect(before).toBeGreaterThan(5);
    }, 60000);
});
