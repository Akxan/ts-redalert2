import type { CellChange } from '@/game/breach/groundTypes';
import { type Corners, readCorners, SIDES } from '@/game/breach/ramps';
import type { GroundModel } from '../../core/GroundModel';
const TILE = 256;
/** World units of a level of the map. */
export const LEVEL = 104.5;
/** Levels from which on a step between two cells is a wall of rock, and by which its upper edge has to sink on average to count as fallen. */
const WALL = 1.5, SUNK = 0.4;
/** A straight piece of a cliff that has just come down, as it stood before. */
export interface FallingWall {
    /** Its end on the map, on the left of whoever stands below and looks at it. It runs along (-outZ, outX). */
    readonly x: number;
    readonly z: number;
    /** Out of the wall, towards the lower ground. */
    readonly outX: number;
    readonly outZ: number;
    readonly length: number;
    /** Height of its lowest and highest place. */
    readonly low: number;
    readonly top: number;
    /** Height of the upper edge. @param along World units from the end */
    topAt(along: number): number;
    /** Height of the ground at the line of the wall once everything has moved. */
    floorAt(along: number): number;
}
interface WallSide {
    /** Along the wall, in cells. */
    at: number;
    line: number;
    x: number;
    z: number;
    outX: number;
    outZ: number;
    low: number;
    /** At both ends: the edge before, and the ground afterwards. */
    tops: readonly [number, number];
    floors: readonly [number, number];
}
type Ground = Pick<GroundModel, 'width' | 'height' | 'contains' | 'corners'>;
/** @param ground With the new heights */
export function findFallingWalls(cells: readonly CellChange[], ground: Ground): FallingWall[] {
    const { width } = ground, old = new Map<number, Corners>();
    for (const { tile: { rx, ry }, before } of cells) {
        old.set(rx + ry * width, readCorners(before).map((level) => level * LEVEL) as Corners);
    }
    const sides: WallSide[] = [], after = [0, 0, 0, 0], beside = [0, 0, 0, 0];
    for (const { tile: { rx, ry } } of cells) {
        const index = rx + ry * width, before = old.get(index)!;
        ground.corners(index, after);
        for (const { dx, dy, own, other } of SIDES) {
            const x = rx + dx, y = ry + dy, neighbour = x + y * width;
            if (x < 0 || y < 0 || x >= width || y >= ground.height || !ground.contains(neighbour)) {
                continue;
            }
            ground.corners(neighbour, beside);
            const lower = old.get(neighbour) ?? beside;
            const step = (before[own[0]] - lower[other[0]] + before[own[1]] - lower[other[1]]) / 2, sunk = (before[own[0]] - after[own[0]] + before[own[1]] - after[own[1]]) / 2;
            if (step < WALL * LEVEL || sunk < SUNK * LEVEL) {
                continue;
            }
            // Along the wall, which may be against the axis of the map.
            const alongX = -dy, alongZ = dx, [from, to] = alongX + alongZ > 0 ? own : [own[1], own[0]];
            const startX = rx + 0.5 + (dx - alongX) / 2, startZ = ry + 0.5 + (dy - alongZ) / 2;
            sides.push({
                at: startX * alongX + startZ * alongZ, line: startX * dx + startZ * dy, x: startX, z: startZ, outX: dx, outZ: dy, low: Math.min(lower[other[0]], lower[other[1]]),
                tops: [before[from], before[to]], floors: [after[from], after[to]],
            });
        }
    }
    sides.sort((a, b) => a.outX - b.outX || a.outZ - b.outZ || a.line - b.line || a.at - b.at);
    const walls: FallingWall[] = [];
    for (let first = 0, i = 1; i <= sides.length; i++) {
        const next = sides[i], last = sides[i - 1];
        if (next && next.outX === last.outX && next.outZ === last.outZ && next.line === last.line && next.at === last.at + 1) {
            continue;
        }
        walls.push(joinSides(sides.slice(first, i)));
        first = i;
    }
    return walls;
}
function joinSides(sides: readonly WallSide[]): FallingWall {
    const { x, z, outX, outZ } = sides[0];
    const read = (key: 'tops' | 'floors') => (along: number) => {
        const at = Math.min(sides.length - 0.001, Math.max(0, along / TILE)), side = sides[Math.floor(at)], share = at % 1;
        return side[key][0] * (1 - share) + side[key][1] * share;
    };
    return {
        x: x * TILE, z: z * TILE, outX, outZ, length: sides.length * TILE, low: Math.min(...sides.map(({ low }) => low)), top: Math.max(...sides.flatMap(({ tops }) => tops)),
        topAt: read('tops'), floorAt: read('floors'),
    };
}
