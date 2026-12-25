import { hash } from '../../things/hash';
import { clamp01, mix, noise2, smoothstep } from './placeNoise';
export const TILE = 256;
/** Corners in the order of `GroundModel.corners`: near (x, z+1), back (x, z), right (x+1, z), front (x+1, z+1). */
export const CORNERS = [[0, 1], [0, 0], [1, 0], [1, 1]] as const;
/** Sides of a cell in the order in which they go round it: the neighbour, the two corners from left to right as seen from there, and the same two of the neighbour. */
export const SIDES = [
    { dx: -1, dz: 0, from: 1, to: 0, otherFrom: 2, otherTo: 3 },
    { dx: 0, dz: 1, from: 0, to: 3, otherFrom: 1, otherTo: 2 },
    { dx: 1, dz: 0, from: 3, to: 2, otherFrom: 0, otherTo: 1 },
    { dx: 0, dz: -1, from: 2, to: 1, otherFrom: 3, otherTo: 0 },
] as const;
/**
 * The four cells around a corner of the map in the order in which they go round it, and which of their own corners it is. Each shares a
 * side with the next one: `along` and `nextAlong` are the corners of the two at its other end.
 */
const AROUND = [
    { dx: -1, dz: -1, corner: 3, along: 2, nextAlong: 1 }, { dx: 0, dz: -1, corner: 0, along: 3, nextAlong: 2 },
    { dx: 0, dz: 0, corner: 1, along: 0, nextAlong: 3 }, { dx: -1, dz: 0, corner: 2, along: 1, nextAlong: 0 },
] as const;
/** World units by which two heights have to differ to be a step. */
const STEP = 1;
/** A wall of this height moves as far in and out as a wall can. Lower ones do it less. */
const FULL_HEIGHT = 160;
/** The rounding of a corner ends in the middle of the sides. */
const HALF = TILE / 2;
/** How far a round corner moves in along both sides. */
const ROUND = 32;
/** Where more than two heights meet nothing may move, over this many units it does so more and more. */
const CALM = 72;
/** Places per world unit. */
const GRID = 64;
/** Points along the upper edge of a side. */
export const RIM_PARTS = 8;
/** Numbers per point of `RockRim.outline`. */
export const OUTLINE = 4;
/** What the walls have to know about the ground. */
export interface RockGround {
    readonly width: number;
    readonly height: number;
    contains(index: number): boolean;
    /** Heights of the corners at (x, z+1), (x, z), (x+1, z), (x+1, z+1) of a cell. */
    corners(index: number, target: number[]): void;
}
/** What else there is to know. */
export interface RockPlace {
    /** Something stands on the cell or a bridge begins there: its edge stays where it is. */
    isHeld(index: number): boolean;
    /** Heights of the corners as the map had them in the beginning. */
    firstCorners(index: number, target: number[]): void;
}
/** Where two sides of walls meet. */
interface Corner {
    /** 1 the high ground is a corner here, -1 the low ground is one, 0 the wall goes straight on. */
    readonly turn: number;
    /** False where more than two heights meet, now or a step further. Nothing moves there. */
    readonly isFree: boolean;
    /** Share of the rounding. */
    readonly round: number;
    readonly high: number;
    readonly low: number;
    /** 0 old .. 1 broken in the match. */
    readonly broken: number;
    /** Something stands above or below. */
    readonly isHeld: boolean;
    /** World units by which the upper edge lies further in. */
    readonly inward: number;
    /** Where the upper edge passes, for all walls and all cells that meet here. */
    readonly x: number;
    readonly z: number;
}
/** Here an old wall or a broken one runs out. If there is a step at the corner it belongs to other ground. */
const [OLD_END, BROKEN_END] = [0, 1].map((broken): Corner => ({ turn: 0, isFree: true, round: 0, high: 0, low: 0, broken, isHeld: false, inward: 0, x: 0, z: 0 }));
/** A side of a cell where the ground breaks off. */
export interface Wall {
    readonly index: number;
    readonly rx: number;
    readonly ry: number;
    /** Number in `SIDES`. */
    readonly side: number;
    /** Its left end as seen from outside, the way to the right one and the way out. */
    readonly x: number;
    readonly z: number;
    readonly alongX: number;
    readonly alongZ: number;
    readonly outX: number;
    readonly outZ: number;
    readonly highFrom: number;
    readonly highTo: number;
    readonly lowFrom: number;
    readonly lowTo: number;
    readonly left: Corner;
    readonly right: Corner;
    readonly broken: number;
    readonly isHeld: boolean;
    /** A gully that runs down the wall: middle, half its width, depth. */
    readonly gully?: { readonly at: number; readonly half: number; readonly deep: number };
}
/** The upper edge of a wall as the land and the wall both have it. */
export interface Rim {
    /** Units along the side. */
    readonly at: Float64Array;
    /** Units by which it lies further out, less than 0 further in. */
    readonly out: Float64Array;
    /** Edge of the wall: x, y, z of every point. */
    readonly edge: Float64Array;
    /** Edge of the land, which never leaves its cell. */
    readonly land: Float64Array;
}
export interface Place {
    x: number;
    z: number;
    /** Way out of the wall here, length 1. */
    outX: number;
    outZ: number;
}
/** On a fine grid two walls do not miss each other by the last digit. */
function snap(value: number): number {
    return Math.round(value * GRID) / GRID;
}
/** How strongly the relief shows at a place of the wall, 0..1. */
export function strengthAt(wall: Wall, along: number): number {
    const share = along / TILE, high = mix(wall.highFrom, wall.highTo, share) - mix(wall.lowFrom, wall.lowTo, share);
    let strength = clamp01(high / FULL_HEIGHT);
    strength *= wall.left.isFree ? 1 : smoothstep(0, CALM, along);
    return strength * (wall.right.isFree ? 1 : smoothstep(0, CALM, TILE - along));
}
/** How much of a wall is broken at a place. Along it the old part goes over into the new one. */
export function brokenAt(wall: Wall, along: number): number {
    return mix((along < HALF ? wall.left : wall.right).broken, wall.broken, ownShare(along));
}
/** How close the land at the upper end of a wall is to its edge: 1 at an old one, 2 at one that has broken in the match, less if it is low. */
function closenessAt(wall: Wall, along: number): number {
    const share = along / TILE, high = mix(wall.highFrom, wall.highTo, share) - mix(wall.lowFrom, wall.lowTo, share);
    return mix(closenessOf(along < HALF ? wall.left : wall.right), clamp01(high / FULL_HEIGHT) * (1 + wall.broken), ownShare(along));
}
function closenessOf({ high, low, broken }: Corner): number {
    return clamp01((high - low) / FULL_HEIGHT) * (1 + broken);
}
/** Room for stones at the foot of a wall, 1 as usual to 0.25 where something stands there. */
export function roomAt(wall: Wall, along: number): number {
    return 1 - 0.75 * mix(Number((along < HALF ? wall.left : wall.right).isHeld), Number(wall.isHeld), ownShare(along));
}
/** How much a place belongs to its own wall and not to the corner that others share. */
function ownShare(along: number): number {
    return smoothstep(0, HALF * 0.7, along < HALF ? along : TILE - along);
}
/**
 * A place of the wall. Two walls that meet at a corner find the same one there, whatever the rest of them looks like.
 * @param rise 0 at the foot to 1 at the upper edge
 * @param out Units out of the plane of the wall
 */
export function placeOn(wall: Wall, along: number, rise: number, out: number, target: Place): void {
    const { x, z, alongX, alongZ, outX, outZ } = wall, isLeft = along < HALF, corner = isLeft ? wall.left : wall.right;
    const open = 1 - (isLeft ? along : TILE - along) / HALF, bent = open * open;
    let right = along, ahead = 0, nx = outX, nz = outZ;
    if (corner.turn) {
        // Seen from this side the wall turns away at a corner of the high ground, and comes nearer at one of the low ground.
        const move = ROUND * corner.round * bent * (corner.turn > 0 ? smoothstep(0, 0.42, rise) : 1), way = (isLeft ? -1 : 1) * corner.turn;
        right += isLeft ? move : -move;
        ahead = -corner.turn * move;
        nx += alongX * way * bent;
        nz += alongZ * way * bent;
        const length = Math.hypot(nx, nz);
        nx /= length;
        nz /= length;
    }
    target.x = snap(x + alongX * right + outX * ahead + nx * out);
    target.z = snap(z + alongZ * right + outZ * ahead + nz * out);
    target.outX = nx;
    target.outZ = nz;
}
/**
 * All places of the map where the ground breaks off, and the line along which it does so. The land and the walls take it from
 * here, so that there is never a gap between them. Everything follows from the place in the world.
 */
export class RockRim {
    /** By number, not known yet if undefined, null if all is level there. */
    private readonly corners: (Corner | null | undefined)[];
    private readonly rims = new Map<number, Rim>();
    private readonly heights = [0, 0, 0, 0];
    private readonly others = [0, 0, 0, 0];
    private readonly place: Place = { x: 0, z: 0, outX: 0, outZ: 0 };
    /** Corners of a cell where the ground breaks off, on this side or on the other one. */
    private readonly ring: (Corner | null)[] = [null, null, null, null];
    /** The four cells around a corner of the map, -1 where there is none, and the heights of their own corners. */
    private readonly cells = [-1, -1, -1, -1];
    private readonly meeting = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
    constructor(private readonly ground: RockGround, private readonly around: RockPlace) {
        this.corners = new Array((ground.width + 1) * (ground.height + 1)).fill(undefined);
    }
    /** Forgets what it knows about cells that have changed and those around them. */
    forget(cells: readonly number[]): void {
        const { width, height } = this.ground;
        for (const index of cells) {
            const rx = index % width, ry = Math.floor(index / width);
            for (let cz = Math.max(0, ry - 1); cz <= Math.min(height, ry + 2); cz++) {
                for (let cx = Math.max(0, rx - 1); cx <= Math.min(width, rx + 2); cx++) {
                    this.corners[cx + cz * (width + 1)] = undefined;
                }
            }
            for (let z = ry - 2; z <= ry + 2; z++) {
                for (let x = rx - 2; x <= rx + 2; x++) {
                    for (let side = 0; side < 4; side++) {
                        this.rims.delete((x + z * width) * 4 + side);
                    }
                }
            }
        }
    }
    /** The number of the cell at a place, -1 outside the map. */
    indexOf(rx: number, ry: number): number {
        const { ground } = this, index = rx + ry * ground.width;
        return rx < 0 || ry < 0 || rx >= ground.width || ry >= ground.height || !ground.contains(index) ? -1 : index;
    }
    /** The wall below a side of a cell, if there is one. */
    findWall(index: number, side: number): Wall | undefined {
        const { ground, heights, others } = this, { dx, dz, from, to, otherFrom, otherTo } = SIDES[side];
        const rx = index % ground.width, ry = Math.floor(index / ground.width), other = this.indexOf(rx + dx, ry + dz);
        if (other < 0) {
            return undefined;
        }
        ground.corners(index, heights);
        ground.corners(other, others);
        const highFrom = heights[from], highTo = heights[to], lowFrom = Math.min(others[otherFrom], highFrom), lowTo = Math.min(others[otherTo], highTo);
        if (highFrom - lowFrom < STEP && highTo - lowTo < STEP) {
            return undefined;
        }
        const broken = this.findBroken(index, other, side), [leftX, leftZ] = CORNERS[from], [rightX, rightZ] = CORNERS[to];
        const isHeld = this.around.isHeld(index) || this.around.isHeld(other);
        const end = broken ? BROKEN_END : OLD_END;
        const left = highFrom - lowFrom < STEP ? end : this.lookAt(rx + leftX, ry + leftZ) ?? end, right = highTo - lowTo < STEP ? end : this.lookAt(rx + rightX, ry + rightZ) ?? end;
        const wall = {
            index, rx, ry, side, x: (rx + leftX) * TILE, z: (ry + leftZ) * TILE, alongX: rightX - leftX, alongZ: rightZ - leftZ, outX: dx, outZ: dz,
            highFrom, highTo, lowFrom, lowTo, left, right, broken, isHeld,
        };
        const chance = hash(rx, ry, 600 + side), isWhole = Math.min(highFrom - lowFrom, highTo - lowTo) > FULL_HEIGHT;
        return isHeld || !isWhole || chance > 0.2 + 0.1 * broken ? wall : {
            ...wall, gully: { at: 80 + 96 * hash(rx, ry, 604 + side), half: 22 + 22 * hash(rx, ry, 608 + side), deep: 30 + 26 * hash(rx, ry, 612 + side) },
        };
    }
    /** Where the upper edge passes a corner of the map, for all walls that meet there. Nothing if all is level. */
    findEdgeAt(cx: number, cz: number): { readonly x: number; readonly z: number } | null {
        return this.lookAt(cx, cz);
    }
    /** The upper edge of a wall. */
    findRim(wall: Wall): Rim {
        const key = wall.index * 4 + wall.side, known = this.rims.get(key);
        if (known) {
            return known;
        }
        const count = RIM_PARTS + 1, at = new Float64Array(count), out = new Float64Array(count), edge = new Float64Array(3 * count), land = new Float64Array(3 * count);
        const { place, ground, heights } = this, { rx, ry, x, z, alongX, alongZ, outX, outZ } = wall;
        ground.corners(wall.index, heights);
        for (let i = 0; i < count; i++) {
            const isEnd = i === 0 || i === RIM_PARTS, corner = i ? wall.right : wall.left;
            const along = isEnd ? i / RIM_PARTS * TILE : (i + (hash(rx * 9 + i, ry, 620 + wall.side) - 0.5) * 0.6) / RIM_PARTS * TILE;
            at[i] = along;
            out[i] = (isEnd ? -corner.inward : -this.findInward(wall, along, i)) * strengthAt(wall, along);
            placeOn(wall, along, 1, out[i], place);
            // Where the wall runs out there is no corner. Heights that should be equal differ by the last digit.
            if (isEnd && corner !== OLD_END && corner !== BROKEN_END && strengthAt(wall, along) > 0) {
                place.x = corner.x;
                place.z = corner.z;
            }
            const ahead = (place.x - x) * outX + (place.z - z) * outZ, right = (place.x - x) * alongX + (place.z - z) * alongZ;
            // Rock that fills a corner of the low ground lies outside of the cell, the land ends at the border then.
            const isOutside = ahead > -0.01, share = isEnd ? along : Math.min(TILE, Math.max(0, right));
            const landX = isOutside ? x + alongX * share : place.x, landZ = isOutside ? z + alongZ * share : place.z;
            const y = isOutside ? mix(wall.highFrom, wall.highTo, share / TILE) : heightIn(heights, landX / TILE - rx, landZ / TILE - ry);
            edge.set([place.x, y, place.z], 3 * i);
            land.set([landX, y, landZ], 3 * i);
        }
        const rim = { at, out, edge, land };
        this.rims.set(key, rim);
        return rim;
    }
    /** Units out of the plane of the wall at any place of its upper edge. */
    static outAt({ at, out }: Rim, along: number): number {
        let i = 1;
        while (i < RIM_PARTS && at[i] < along) {
            i++;
        }
        return mix(out[i - 1], out[i], clamp01((along - at[i - 1]) / (at[i] - at[i - 1])));
    }
    /**
     * The outline of a cell as the land has it, back corner first and then round it by the near and the front one. Along a wall it follows
     * the rim, for the cell above and for the one below: that one goes on under the rock.
     * @param target `OUTLINE` numbers for every point: x, z, and how close it is to a wall. 0 far away, 1 at the edge of an old one,
     * 2 at one that has come up in the match, the same less than 0 at the foot. The last one is the number of its side, or 4 more than that
     * of the side which begins at this corner
     * @returns False if no wall comes near it: then these are its four corners
     */
    outline(index: number, target: number[]): boolean {
        const { ground, heights, ring } = this, rx = index % ground.width, ry = Math.floor(index / ground.width);
        let isNear = false;
        for (let side = 0; side < 4; side++) {
            const [cx, cz] = CORNERS[SIDES[side].from];
            ring[side] = this.lookAt(rx + cx, ry + cz);
            isNear ||= ring[side] !== null;
        }
        if (!isNear) {
            return false;
        }
        ground.corners(index, heights);
        const levels = [...heights];
        target.length = 0;
        const add = (x: number, z: number, near: number, place: number) => {
            const last = target.length - OUTLINE;
            if (last < 0 || target[last] !== x || target[last + 1] !== z) {
                target.push(x, z, near, place);
            }
        };
        for (let side = 0; side < 4; side++) {
            const corner = ring[side], next = ring[(side + 1) % 4], { dx, dz, from, to } = SIDES[side], [cx, cz] = CORNERS[from], [nextX, nextZ] = CORNERS[to];
            const isUpper = corner !== null && levels[from] >= corner.low + STEP, near = corner ? closenessOf(corner) * (isUpper ? 1 : -1) : 0;
            const own = corner || next ? this.findWall(index, side) : undefined;
            if (own) {
                const { land, at } = this.findRim(own);
                for (let i = 0; i < RIM_PARTS; i++) {
                    add(land[3 * i], land[3 * i + 2], closenessAt(own, at[i]), i ? side : side + 4);
                }
                continue;
            }
            // No wall below this side, but the corner can belong to one that ends here or goes on beside the cell.
            if (isUpper && corner!.isFree && corner!.turn >= 0) {
                add(corner!.x, corner!.z, near, side + 4);
            }
            else {
                add((rx + cx) * TILE, (ry + cz) * TILE, near, side + 4);
            }
            const other = corner || next ? this.indexOf(rx + dx, ry + dz) : -1, facing = other < 0 ? undefined : this.findWall(other, (side + 2) % 4);
            if (facing) {
                const { land, at } = this.findRim(facing);
                for (let i = RIM_PARTS; i >= 0; i--) {
                    add(land[3 * i], land[3 * i + 2], -closenessAt(facing, at[i]), side);
                }
            }
            else if (corner || next) {
                // Half way to the next corner the wall is far enough away. The cell beside this one has the same point.
                add((rx + (cx + nextX) / 2) * TILE, (ry + (cz + nextZ) / 2) * TILE, 0, side);
            }
        }
        // It may have come back to where it began.
        const last = target.length - OUTLINE;
        if (target[last] === target[0] && target[last + 1] === target[1]) {
            target.length = last;
        }
        return true;
    }
    private findInward(wall: Wall, along: number, i: number): number {
        const { rx, ry, side, gully } = wall, x = wall.x + wall.alongX * along, z = wall.z + wall.alongZ * along;
        const chance = hash(rx * 9 + i, ry, 630 + side), broken = brokenAt(wall, along);
        if (wall.isHeld) {
            return 1 + 3 * chance;
        }
        const old = 3 + 34 * clamp01(0.45 + 0.9 * noise2(x / 230, z / 230, 640)) + 18 * chance * chance;
        // What has broken off took bites of all sizes with it, larger ones than the weather does.
        const fresh = 8 + 58 * clamp01(0.45 + 0.95 * noise2(x / 190, z / 190, 641)) + 22 * chance;
        const bite = gully ? gully.deep * Math.max(0, 1 - Math.abs(along - gully.at) / gully.half / 1.3) : 0;
        // Half of a crater is left where a shell has hit the edge that fell.
        const isHit = wall.broken > 0 && hash(rx, ry, 616 + side) < 0.34, way = (along - 70 - 116 * hash(rx, ry, 620 + side)) / (46 + 22 * hash(rx, ry, 624 + side));
        const bowl = isHit ? 54 * Math.max(0, 1 - way * way) : 0;
        return Math.min(mix(60, 98, broken), mix(old, fresh, broken) + Math.max(bite * 0.8, bowl));
    }
    /** What meets at a corner of the map, nothing if all is level there. */
    private lookAt(cx: number, cz: number): Corner | null {
        const { ground, cells, meeting, corners } = this, key = cx + cz * (ground.width + 1), known = corners[key];
        if (known !== undefined) {
            return known;
        }
        let high = -Infinity, low = Infinity;
        for (let i = 0; i < 4; i++) {
            const { dx, dz, corner } = AROUND[i], index = cells[i] = this.indexOf(cx + dx, cz + dz);
            if (index >= 0) {
                ground.corners(index, meeting[i]);
                high = Math.max(high, meeting[i][corner]);
                low = Math.min(low, meeting[i][corner]);
            }
        }
        return corners[key] = high - low >= STEP ? this.findShape(cx, cz, high, low) : null;
    }
    private findShape(cx: number, cz: number, high: number, low: number): Corner {
        const { cells, meeting } = this, levels = AROUND.map(({ corner }, i) => (cells[i] < 0 ? NaN : meeting[i][corner]));
        const isHigh = levels.map((level) => high - level < STEP), count = isHigh.filter(Boolean).length;
        // High ground on two sides that only touch at this corner is not simple either.
        const isSimple = levels.every((level, i) => isHigh[i] || level - low < STEP) && !(count === 2 && isHigh[0] === isHigh[2]);
        // Where two cells of the high ground part further on, a wall begins here and has to find its corner.
        const isFree = isSimple && AROUND.every(({ along, nextAlong }, i) => {
            const next = (i + 1) % 4;
            return !isHigh[i] || !isHigh[next] || Math.abs(meeting[i][along] - meeting[next][nextAlong]) < STEP;
        });
        const turn = isFree ? count === 1 ? 1 : count === 3 ? -1 : 0 : 0, { broken, isHeld } = this.lookAtWalls(levels);
        const chance = hash(cx, cz, 650), inward = !isFree ? 0 : isHeld ? 1 + 2 * chance : turn < 0 ? 2 + 6 * chance : mix(4 + 12 * chance, turn ? 10 + 26 * chance : 10 + 62 * chance, broken);
        const round = 0.55 + 0.45 * hash(cx, cz, 651), back = inward * clamp01((high - low) / FULL_HEIGHT);
        // Which way the high ground lies, or the low one where it has only one cell here.
        let x = 0, z = 0;
        AROUND.forEach(({ dx, dz }, i) => {
            if (isHigh[i] === turn >= 0) {
                x += dx < 0 ? -1 : 1;
                z += dz < 0 ? -1 : 1;
            }
        });
        const way = !isFree ? 0 : turn > 0 ? ROUND * round + back * Math.SQRT1_2 : turn < 0 ? ROUND * round - back * Math.SQRT1_2 : back / 2;
        return { turn, isFree, round, high, low, broken, isHeld, inward, x: snap(cx * TILE + x * way), z: snap(cz * TILE + z * way) };
    }
    /** @param levels Heights of the four cells at the corner, NaN where the map ends */
    private lookAtWalls(levels: readonly number[]): { broken: number; isHeld: boolean } {
        const { around, cells } = this, numbers = [...cells];
        let broken = 0, isHeld = false;
        for (let i = 0; i < 4; i++) {
            const next = (i + 1) % 4;
            if (!(Math.abs(levels[i] - levels[next]) >= STEP)) {
                continue;
            }
            const [upper, lower] = levels[i] > levels[next] ? [i, next] : [next, i];
            const dx = AROUND[lower].dx - AROUND[upper].dx, dz = AROUND[lower].dz - AROUND[upper].dz;
            broken = Math.max(broken, this.findBroken(numbers[upper], numbers[lower], SIDES.findIndex((side) => side.dx === dx && side.dz === dz)));
            isHeld ||= around.isHeld(numbers[upper]) || around.isHeld(numbers[lower]);
        }
        return { broken, isHeld };
    }
    /** Whether the wall between two cells has only come up in the match. */
    private findBroken(upper: number, lower: number, side: number): number {
        const { ground, around } = this, { from, to, otherFrom, otherTo } = SIDES[side], above = [0, 0, 0, 0], below = [0, 0, 0, 0];
        const measure = () => Math.max(above[from] - below[otherFrom], above[to] - below[otherTo]);
        ground.corners(upper, above);
        ground.corners(lower, below);
        const high = measure();
        around.firstCorners(upper, above);
        around.firstCorners(lower, below);
        return measure() < 0.7 * high ? 1 : 0;
    }
}
/** Height at a place within a cell, 0..1 along both sides. It is folded from its back corner to its front one. */
export function heightIn([near, back, right, front]: readonly number[], fx: number, fz: number): number {
    return fz >= fx ? back + fz * (near - back) + fx * (front - near) : back + fx * (right - back) + fz * (front - right);
}
