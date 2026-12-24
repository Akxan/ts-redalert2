
import { rampHeights } from '@/game/theater/rampHeights';
import { Face, FaceBuffer, MARKS } from '@/engine/view3d/ground/rock/FaceBuffer';
import { FrayedCells } from '@/engine/view3d/ground/rock/FrayedCells';
import { heightIn, RockRim, SIDES, TILE, type Wall } from '@/engine/view3d/ground/rock/RockRim';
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
    firstCorners = (index: number, target: number[]) => this.read(this.before, index, target);
    isHeld = (index: number) => this.held.has(index);
    private read(shape: Shape, index: number, target: number[]): void {
        const { z, ramp = 0 } = shape(index % SIZE, Math.floor(index / SIZE));
        rampHeights[ramp].forEach((rise, corner) => (target[corner] = (z + rise) * LEVEL));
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
    const edges = new Map<string, [number, number]>(), { indices, indexCount, marks } = buffer;
    const name = (i: number) => pointOf(buffer, i).map((value) => value.toFixed(2)).join();
    for (let t = 0; t < indexCount; t += 3) {
        if (marks[MARKS * indices[t] + 2] > Face.Soil) {
            continue;
        }
        for (let k = 0; k < 3; k++) {
            const a = indices[t + k], b = indices[t + (k + 1) % 3], back = `${name(b)}|${name(a)}`;
            edges.has(back) ? edges.delete(back) : edges.set(`${name(a)}|${name(b)}`, [a, b]);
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
    let widest = 0; const found: any[] = [];
    for (const meeting of corners.values()) {
        for (const { edges, low, wall } of meeting) {
            const beside = meeting.filter((other) => other.wall !== wall).flatMap((other) => other.edges);
            for (const edge of edges) {
                for (const share of [0, 0.5, 1]) {
                    const p = edge[0].map((value, k) => value + (edge[1][k] - value) * share) as unknown as Point;
                    // What lies in the ground may end where it likes.
                    { const gap = p[1] < low + 0.1 ? 0 : Math.min(...beside.map((other) => distanceTo(other, p))); widest = Math.max(widest, gap); if (gap > 0.2) found.push({ gap, p, low, wall, count: meeting.length }); }
                }
            }
        }
    }
    (globalThis as any).found = found; return widest;
}
/** A hill with corners of both kinds, straight walls and steps. */
const hill: Shape = (x, y) => ({ z: x >= 3 && x < 11 && y >= 3 && y < 11 && !(x < 6 && y < 5) && !(x > 8 && y > 7) && !(x === 7 && y === 10) ? 4 : 0 });
/** Anything next to anything: more than two heights at most corners. */
const chaos = (seed: number): Shape => (x, y) => ({ z: [0, 0, 4, 4, 8, 2][Math.floor(hash(x, y, seed) * 6)], ramp: hash(x, y, seed + 1) < 0.3 ? 1 + Math.floor(hash(x, y, seed + 2) * 12) : 0 });
const cut: Shape = (x, y) => (y >= 5 && y < 8 && x >= 3 && x < 7 ? { z: x - 3, ramp: 1 } : hill(x, y));

const show = (name: string, ground: Ground, detail: RockDetail) => {
    const { rim, walls } = build(ground, detail);
    console.log(name, 'widest', findWidestGap(walls).toFixed(2), 'walls', walls.length);
    const found = (globalThis as any).found.sort((a: any, b: any) => b.gap - a.gap).slice(0, 8);
    for (const { gap, p, low, wall, count } of found) {
        const c = (k: any) => ['turn ' + k.turn, 'free ' + k.isFree, k.high + '/' + k.low, 'b' + k.broken, 'in ' + k.inward.toFixed(0)].join(' ');
        console.log(' gap', gap.toFixed(1), 'at', p.map((v: number) => v.toFixed(1)).join(','), 'low', low, 'cell', wall.rx, wall.ry, 'side', wall.side, 'high', wall.highFrom, wall.highTo, 'low', wall.lowFrom, wall.lowTo, 'b', wall.broken, '| left', c(wall.left), '| right', c(wall.right), 'walls there', count);
    }
    const ring: number[] = []; let missing = 0;
    for (const { wall } of walls) {
        const { edge, land } = rim.findRim(wall);
        rim.outline(wall.index, ring);
        const points = new Set<string>();
        for (let i = 0; i < ring.length; i += 4) points.add(ring.slice(i, i + 3).join());
        for (let i = 0; i < land.length; i += 3) {
            if (!points.has([land[i], land[i + 1], land[i + 2]].join()) && missing++ < 6) {
                console.log(' missing', land[i], land[i + 1], land[i + 2], 'point', i / 3, 'cell', wall.rx, wall.ry, 'side', wall.side, 'left', JSON.stringify(wall.left), 'right', JSON.stringify(wall.right), 'ring', ring.map((v) => v.toFixed(1)).join(' '));
            }
        }
    }
    console.log(' missing points', missing);
};
for (let seed = 1; seed <= 3; seed++) show('chaos ' + seed, new Ground(chaos(seed * 10)), FINE);