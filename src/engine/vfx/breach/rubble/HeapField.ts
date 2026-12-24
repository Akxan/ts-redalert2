import { hash } from '@/engine/view3d/things/hash';
import type { Cut } from '@/game/breach/Cut';
import { Loose } from '@/game/breach/GroundPlan';
import { CORNERS, SIDES } from '@/game/breach/ramps';
import type { StoneSort } from './stoneShapes';
export const TILE = 256;
/** World units per level of the match. */
export const LEVEL = 104.5;
/** What is left of a single rock that was shot to pieces. The match does not know it: nothing of that is in anybody's way. */
export const CRUMBS = 4;
/** What lies on a cell: what the match says, or the rest of a rock. */
export type Bedding = Loose | typeof CRUMBS;
/** The land around a heap as its plan needs it. */
export interface HeapSite {
    looseOf(x: number, y: number): Bedding;
    /** Stones can lie there: land, and nothing stands on it. */
    isFree(x: number, y: number): boolean;
    /** Under water, also on the part of a beach that is. In world units. */
    isAwash(x: number, z: number): boolean;
    /** What has covered the ground around a cell and slides down with the stones: turf, the surface of a road, or nothing. */
    findSod(x: number, y: number): StoneSort | undefined;
    /** Heights of the corners like `GroundModel.corners`. False outside of the map. */
    readCorners(x: number, y: number, target: number[]): boolean;
    /** Cuts whose rubble may reach a cell. */
    readonly cuts: readonly Cut[];
    /** Height of the gravel that the land shows by itself where rock has broken. Only what is heaped up higher lies on it as a layer of its own. */
    readonly floor: number;
}
/** A wall as one sees it from below. */
interface Wall {
    x: number;
    z: number;
    /** Its two ends lie this far to both sides. */
    alongX: number;
    alongZ: number;
    /** Points away from the rock. */
    outX: number;
    outZ: number;
    height: number;
}
/** The way through a cut, in cells: from here to there along its direction, and so far to both sides of its middle. */
interface Lane {
    dirX: number;
    dirZ: number;
    from: number;
    to: number;
    middle: number;
    half: number;
    reach: number;
}
export interface NearWall {
    /** World units to the rock, Infinity if there is none. */
    distance: number;
    outX: number;
    outZ: number;
    height: number;
}
/** What a kind of ground lets lie on it. All heights in world units above the ground. */
interface Bed {
    /** Share of a full heap. */
    amount: number;
    /** The same for what has rolled and was thrown out of it. That stays there when the way is cleared. */
    spill: number;
    /** Highest stone on the way of units: people step over it, tracks roll over it. */
    knee: number;
    /** More than that beside the way. */
    beside: number;
    /** Highest stone where four cells meet. */
    corner: number;
    /** Highest stone at a wall, and how far from it the heap below the wall ends. */
    wall: number;
    foot: number;
}
const BEDS: Record<Bedding, Bed> = {
    [Loose.None]: { amount: 0, spill: 0, knee: 22, beside: 92, corner: 70, wall: 60, foot: 70 },
    [Loose.Rubble]: { amount: 1, spill: 1, knee: 26, beside: 70, corner: 58, wall: 130, foot: 140 },
    [Loose.Gravel]: { amount: 0.66, spill: 1.08, knee: 15, beside: 32, corner: 44, wall: 108, foot: 112 },
    [Loose.Cleared]: { amount: 0.3, spill: 1.02, knee: 6, beside: 16, corner: 16, wall: 74, foot: 84 },
    [CRUMBS]: { amount: 0.72, spill: 0.72, knee: 24, beside: 0, corner: 34, wall: 60, foot: 70 },
};
/** Steps up to this height are no walls. */
const STEP = 1.5 * LEVEL;
/** So far from the straight border of its cell the upper edge of a wall may have broken off. Whatever lay there would hang in the air. */
const RAGGED = 72;
/** Cells to both sides of the middle of a cut where units drive, for cuts of up to so many columns. */
const LANES: readonly (readonly [columns: number, half: number])[] = [[2, 0.42], [4, 0.6], [6, 0.85], [99, 1.2]];
/** Cells from the lane to where the largest stones may lie. */
const VERGE = 0.5;
/** Cells before the rubble in which its lane goes on. */
const RUN_OUT = 5;
/** Where four cells meet nobody drives over a stone that reaches so far. */
const CROSSING = 60;
/** Where soldiers stand in a cell, see `Infantry.SUB_CELLS`. Nobody ever stands in its fourth quarter. */
const STANDS: readonly (readonly [number, number])[] = [[0.75, 0.25], [0.75, 0.75], [0.25, 0.75]];
/** Highest stone that somebody may stand in: nobody sees that he does not stand on it. */
const STEPPED_ON = 34;
/** Share of a heap that has spilled over to the next cell, and to the one after that. */
const SPILLED = [0.42, 0.15] as const;
/** At the upper end of a slope only a few crumbs lie on the edge. */
const LEFT_ABOVE = [0.14, 0] as const;
const FAR = 1e6;
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
/** Soft noise 0..1 that is the same everywhere for everybody. */
export function noise(x: number, z: number, kind: number): number {
    const cx = Math.floor(x), cz = Math.floor(z), fx = x - cx, fz = z - cz, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const near = hash(cx, cz, kind) * (1 - sx) + hash(cx + 1, cz, kind) * sx, far = hash(cx, cz + 1, kind) * (1 - sx) + hash(cx + 1, cz + 1, kind) * sx;
    return near * (1 - sz) + far * sz;
}
/**
 * How much lies where after rock has fallen, and how high it may be: the match says on what units can drive, and nobody
 * shall walk through a block that is higher than his knees. Everything is worked out from the ground around a place, so
 * that a heap can be planned cell by cell.
 */
export class HeapField {
    private readonly lanes: readonly Lane[];
    private readonly walls = new Map<number, readonly Wall[]>();
    private readonly brinks = new Map<number, number>();
    private readonly amounts = new Map<number, number>();
    private readonly found: NearWall = { distance: FAR, outX: 0, outZ: 0, height: 0 };
    constructor(readonly site: HeapSite) {
        this.lanes = site.cuts.map(({ direction, column, edges, ends }) => {
            const columns = edges.length;
            return {
                dirX: direction.x, dirZ: direction.y, from: Math.min(...edges) - RUN_OUT, to: Math.max(...ends) + 1,
                middle: column + columns / 2, half: LANES.find(([most]) => columns <= most)[1], reach: columns / 2 + RUN_OUT,
            };
        });
    }
    /** Share of a full heap that lies at a place, 0..1. It gets less from cell to cell without an edge. */
    amountAt(x: number, z: number): number {
        const u = x / TILE - 0.5, v = z / TILE - 0.5, cx = Math.floor(u), cz = Math.floor(v), fx = u - cx, fz = v - cz;
        return (this.amountOf(cx, cz) * (1 - fx) + this.amountOf(cx + 1, cz) * fx) * (1 - fz)
            + (this.amountOf(cx, cz + 1) * (1 - fx) + this.amountOf(cx + 1, cz + 1) * fx) * fz;
    }
    /** Cells between a place and the way that units take through a heap, below 0 on it, large where there is no way at all. */
    laneAt(x: number, z: number): number {
        let nearest = FAR;
        for (const { dirX, dirZ, from, to, middle, half, reach } of this.lanes) {
            const along = (dirX * x + dirZ * z) / TILE, beside = Math.abs((dirX ? z : x) / TILE - middle);
            if (along > from && along < to && beside < reach) {
                nearest = Math.min(nearest, beside - half);
            }
        }
        return nearest;
    }
    /** The nearest wall above a place. The result is only good until the next call. */
    wallAt(x: number, z: number): Readonly<NearWall> {
        const { found } = this, cx = Math.floor(x / TILE), cz = Math.floor(z / TILE);
        found.distance = FAR;
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (const wall of this.wallsOf(cx + dx, cz + dz)) {
                    const wayX = x - wall.x, wayZ = z - wall.z, out = wayX * wall.outX + wayZ * wall.outZ;
                    if (out < -1) {
                        continue;
                    }
                    const side = Math.max(0, Math.abs(wayX * wall.alongX + wayZ * wall.alongZ) / (TILE / 2) - TILE / 2), distance = Math.hypot(Math.max(0, out), side);
                    if (distance < found.distance) {
                        found.distance = distance;
                        found.outX = wall.outX;
                        found.outZ = wall.outZ;
                        found.height = wall.height;
                    }
                }
            }
        }
        return found;
    }
    /** How high a stone may stand above the ground at a place without being in anybody's way. */
    roomAt(x: number, z: number): number {
        const bed = BEDS[this.site.looseOf(Math.floor(x / TILE), Math.floor(z / TILE))], verge = clamp01(this.laneAt(x, z) / VERGE);
        let room = bed.knee + bed.beside * verge;
        const crossX = x - Math.round(x / TILE) * TILE, crossZ = z - Math.round(z / TILE) * TILE, crossing = Math.hypot(crossX, crossZ) / CROSSING;
        // Who walks aslant comes over the corners of the way as well.
        room = Math.max(room, bed.corner * (0.66 + 0.34 * verge) * (1 - crossing * crossing));
        const wall = this.wallAt(x, z);
        return wall.distance < bed.foot ? Math.max(room, bed.wall * this.heightShare(wall) * (1 - wall.distance / bed.foot)) : room;
    }
    /** Nothing can stay lying there: water, or the edge of a wall. */
    isNoPlace(x: number, z: number): boolean {
        return this.isOnBrink(x, z) || this.site.isAwash(x, z);
    }
    /** Above a wall, and so close to its edge that the ground may be gone there. */
    private isOnBrink(x: number, z: number): boolean {
        const cx = Math.floor(x / TILE), cz = Math.floor(z / TILE), sides = this.brinksOf(cx, cz);
        return sides !== 0 && SIDES.some(({ dx, dy }, i) => (sides & 1 << i) !== 0 && RAGGED > (dx ? (dx > 0 ? (cx + 1) * TILE - x : x - cx * TILE) : dy > 0 ? (cz + 1) * TILE - z : z - cz * TILE));
    }
    /** How high a stone may be that reaches this far around a place, so that no soldier ever stands in it up to his hips. */
    clearanceAt(x: number, z: number, reach: number): number {
        let nearest = FAR;
        for (const [standX, standZ] of STANDS) {
            nearest = Math.min(nearest, Math.hypot(wrap(x / TILE - standX), wrap(z / TILE - standZ)) * TILE);
        }
        const share = nearest / reach;
        return share < 1 ? STEPPED_ON / Math.sqrt(1 - share * share) : FAR;
    }
    /**
     * Height of the gravel and grit that fills the gaps, below 0 where the ground shows. It lies high at the walls, thin
     * on the way and runs out in tongues.
     */
    gritAt(x: number, z: number): number {
        const amount = this.amountAt(x, z);
        if (amount <= 0.01 || this.isNoPlace(x, z)) {
            return -20;
        }
        const bed = BEDS[this.site.looseOf(Math.floor(x / TILE), Math.floor(z / TILE))];
        const broad = noise(x / 74, z / 74, 71), fine = noise(x / 29 + 7, z / 29, 72), rough = broad * 0.65 + fine * 0.35;
        const wall = this.wallAt(x, z), foot = wall.distance < bed.foot ? 1 - wall.distance / bed.foot : 0;
        // Half a heap covers half of the ground. On the way it is so thin that feet and tracks show.
        const verge = clamp01(this.laneAt(x, z) / VERGE + 0.3), most = (9 + 15 * verge) * (0.25 + 1.05 * noise(x / 47, z / 47, 73));
        const lies = Math.min((amount - 1 + rough * 1.15) * 30 - 2, most);
        return lies + foot * Math.sqrt(foot) * bed.wall * 0.46 * this.heightShare(wall) * (0.55 + 0.9 * rough) - this.site.floor;
    }
    /** Walls that stand around a cell and are higher than a step. */
    wallsOf(cx: number, cz: number): readonly Wall[] {
        const key = keyOf(cx, cz);
        let walls = this.walls.get(key);
        if (!walls) {
            walls = this.findWalls(cx, cz);
            this.walls.set(key, walls);
        }
        return walls;
    }
    /** Sides of a cell where the ground falls off, one bit for each of `SIDES`. */
    private brinksOf(cx: number, cz: number): number {
        const key = keyOf(cx, cz);
        let sides = this.brinks.get(key);
        if (sides === undefined) {
            const { site } = this, own: number[] = [0, 0, 0, 0], other: number[] = [0, 0, 0, 0], isThere = site.readCorners(cx, cz, own);
            sides = 0;
            for (const [i, side] of SIDES.entries()) {
                const isFalling = isThere && site.readCorners(cx + side.dx, cz + side.dy, other) && side.own.some((corner, n) => own[corner] - other[side.other[n]] > STEP);
                sides |= isFalling ? 1 << i : 0;
            }
            this.brinks.set(key, sides);
        }
        return sides;
    }
    private heightShare({ height }: NearWall): number {
        return Math.min(1, 0.35 + 0.65 * height / (3.5 * LEVEL));
    }
    private findWalls(cx: number, cz: number): Wall[] {
        const { site } = this, own: number[] = [0, 0, 0, 0], other: number[] = [0, 0, 0, 0], walls: Wall[] = [];
        if (!site.readCorners(cx, cz, own)) {
            return walls;
        }
        for (const side of SIDES) {
            if (!site.readCorners(cx + side.dx, cz + side.dy, other)) {
                continue;
            }
            const rises = side.own.map((corner, i) => other[side.other[i]] - own[corner]), height = Math.max(...rises);
            if (height > STEP) {
                const [from, to] = side.own.map((corner) => CORNERS[corner]);
                walls.push({
                    x: (cx + (from[0] + to[0]) / 2) * TILE, z: (cz + (from[1] + to[1]) / 2) * TILE,
                    alongX: (to[0] - from[0]) * TILE / 2, alongZ: (to[1] - from[1]) * TILE / 2, outX: -side.dx, outZ: -side.dy, height,
                });
            }
        }
        return walls;
    }
    private amountOf(cx: number, cz: number): number {
        const key = keyOf(cx, cz);
        let amount = this.amounts.get(key);
        if (amount === undefined) {
            const loose = this.site.looseOf(cx, cz);
            amount = loose ? BEDS[loose].amount : this.findSpilled(cx, cz);
            this.amounts.set(key, amount);
        }
        return amount;
    }
    /** Stones roll on to lower and level ground beside a heap, but neither up nor through a wall. */
    private findSpilled(cx: number, cz: number): number {
        const { site } = this, own: number[] = [0, 0, 0, 0];
        if (!site.readCorners(cx, cz, own) || !site.isFree(cx, cz)) {
            return 0;
        }
        const level = Math.max(...own), around: number[] = [0, 0, 0, 0];
        let most = 0;
        for (let dz = -2; dz <= 2; dz++) {
            for (let dx = -2; dx <= 2; dx++) {
                const loose: Bedding = dx || dz ? site.looseOf(cx + dx, cz + dz) : Loose.None, ring = Math.max(Math.abs(dx), Math.abs(dz)) - 1;
                if (!loose || !site.readCorners(cx + dx, cz + dz, around)) {
                    continue;
                }
                const low = Math.min(...around), high = Math.max(...around), isReached = level <= high + 1 && low <= level + LEVEL / 2;
                most = isReached ? Math.max(most, BEDS[loose].spill * (level > low + 1 ? LEFT_ABOVE : SPILLED)[ring]) : most;
            }
        }
        return most;
    }
}
/** Way to the nearest whole number. */
const wrap = (value: number): number => value - Math.round(value);
const keyOf = (cx: number, cz: number): number => (cx + 8) * 4096 + cz + 8;
