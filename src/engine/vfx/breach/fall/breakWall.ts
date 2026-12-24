import type { VfxRandom } from '../../core/VfxRandom';
import type { FallingWall } from './findFallingWalls';
import { Coat, createStone, cutStone, splitStone, type Stone, weighStone } from './Stone';
/** World units between two upright joints and between two layers of the rock, on average. */
const COLUMN = 122, LAYER = 104;
/** How thick the front of the cliff is that comes down in slabs, and what lies behind it. */
const FRONT = [66, 112] as const, BACK = [78, 128] as const;
/** How far joints lean, in radians: along the wall and into it. */
const LEAN = 0.11, SKEW = 0.24;
/** Layers of the rock dip a little to one side, the same everywhere in a wall. */
const DIP = 0.07;
/** Stones above this volume hold together until they hit something hard. A cube of a metre has 134,000. */
const FRAGMENT = 420000;
/** Smaller splinters than this are not worth a stone. */
const LEAST = 9000;
/** How deep the corners are knocked off, in world units. */
const CHIP = [5, 17] as const;
/** What breaks out of a wall as a whole. Its fragments part when it hits the ground. */
export interface WallBlock {
    /** In the world, where they are in the wall before it breaks. */
    readonly fragments: Stone[];
    /** Middle of the block along the wall, from its left end. */
    readonly along: number;
    /** Number of its upright column. All blocks of a column lean out together. */
    readonly column: number;
    /** In front, or only visible once the front is gone. */
    readonly isFront: boolean;
}
export interface Breakage {
    /** How much coarser than usual the pieces are, 1 and more. */
    readonly coarse: number;
    /** Whether there is a second row of blocks behind the first one. */
    readonly isDeep: boolean;
    /** Whether blocks consist of fragments, and lose their corners. */
    readonly isFine: boolean;
}
/**
 * Breaks a piece of a cliff along its joints and layers. All pieces together are as large as it was and fit without a gap.
 * @param cover What lies on top of it
 */
export function breakWall(wall: FallingWall, cover: Coat, random: VfxRandom, { coarse, isDeep, isFine }: Breakage): WallBlock[] {
    const { length, low, top } = wall, blocks: WallBlock[] = [];
    const front = random.range(...FRONT) * Math.sqrt(coarse), back = isDeep ? random.range(...BACK) : 0;
    const whole = createStone({ x0: 0, x1: length, y0: low, y1: top + 1, z0: 0, z1: front + back }, [Coat.Fresh, Coat.Fresh, Coat.Fresh, cover, Coat.Old, Coat.Fresh]);
    const dip = random.spread(DIP), joints = placeJoints(length, COLUMN * coarse, random);
    const layers = placeJoints(top - low, LAYER * coarse, random);
    let rest: Stone | undefined = whole;
    joints.forEach((at, column) => {
        let slab = rest;
        if (column < joints.length - 1) {
            const lean = random.spread(LEAN), skew = random.spread(SKEW), nx = Math.cos(lean) * Math.cos(skew), ny = Math.sin(lean), nz = Math.cos(lean) * Math.sin(skew);
            const distance = nx * at + ny * (low + top) / 2 + nz * front / 2;
            slab = rest && cutStone(rest, nx, ny, nz, distance, Coat.Fresh);
            rest = rest && cutStone(rest, -nx, -ny, -nz, -distance, Coat.Fresh);
        }
        if (!slab) {
            return;
        }
        // The upper edge may rise or fall along the wall.
        const from = column ? joints[column - 1] : 0, rise = wall.topAt(at) - wall.topAt(from), slant = Math.hypot(rise, at - from);
        slab = cutStone(slab, -rise / slant, (at - from) / slant, 0, (wall.topAt(from) * (at - from) - rise * from) / slant, cover) ?? slab;
        const depth = random.range(-0.12, 0.12), [ahead, behind] = isDeep ? halve(slab, 0, Math.sin(depth), Math.cos(depth), front) : [slab, undefined];
        for (const [part, isFront] of [[ahead, true], [behind, false]] as const) {
            part && breakColumn(part, isFront);
        }
        function breakColumn(part: Stone, isFront: boolean): void {
            let left: Stone | undefined = part;
            for (let i = 0; i < layers.length && left; i++) {
                let block = left;
                if (i < layers.length - 1) {
                    // Every column has slipped a little against its neighbours.
                    const tilt = dip + random.spread(0.05), slope = random.spread(0.09), size = Math.hypot(tilt, 1, slope);
                    const height = low + layers[i] + random.spread(LAYER * 0.2) + (at - length / 2) * -dip;
                    const [below, above] = halve(left, tilt / size, 1 / size, slope / size, (tilt * at + height + slope * front / 2) / size);
                    left = above;
                    if (!below) {
                        continue;
                    }
                    block = below;
                }
                const { volume, x, y } = weighStone(block);
                if (volume < LEAST || y < wall.floorAt(x) - LAYER * 0.55) {
                    continue;
                }
                const fragments = (isFine ? crumble(block, random, FRAGMENT * coarse) : [block]).map((stone) => (isFine ? knock(stone, random) : stone));
                blocks.push({ fragments: fragments.map((stone) => placeStone(stone, wall)), along: x, column, isFront });
            }
        }
    });
    return blocks;
}
/** Splits a stone and hands back what is behind the plane and what is in front of it. */
function halve(stone: Stone, nx: number, ny: number, nz: number, distance: number): [Stone | undefined, Stone | undefined] {
    return [cutStone(stone, nx, ny, nz, distance, Coat.Fresh), cutStone(stone, -nx, -ny, -nz, -distance, Coat.Fresh)];
}
/** Places along a line at uneven distances, some of them twice as far apart as others. The last one is its end. */
function placeJoints(length: number, usual: number, random: VfxRandom): number[] {
    const count = Math.max(1, Math.round(length / usual)), sizes = Array.from({ length: count }, () => (random.chance(0.4) ? random.range(1.15, 1.75) : random.range(0.6, 1.05)));
    const share = length / sizes.reduce((sum, size) => sum + size, 0);
    let at = 0;
    return sizes.map((size, i) => (i < count - 1 ? (at += size * share) : length));
}
/** Fissures right through a block, so that it falls apart when it hits the ground. */
export function crumble(block: Stone, random: VfxRandom, largest: number): Stone[] {
    let parts = [block];
    for (let i = 0; i < 3; i++) {
        parts = parts.flatMap((part) => {
            const { volume, x, y, z } = weighStone(part);
            if (volume < largest * random.range(0.6, 1.5)) {
                return [part];
            }
            // Mostly upright and across, seldom flat.
            const turn = random.range(0, Math.PI), lift = random.spread(0.55), nx = Math.cos(turn) * Math.cos(lift), ny = Math.sin(lift), nz = Math.sin(turn) * Math.cos(lift);
            const reach = Math.cbrt(volume) * 0.14;
            return splitStone(part, nx, ny, nz, nx * (x + random.spread(reach)) + ny * (y + random.spread(reach)) + nz * (z + random.spread(reach)));
        });
    }
    return parts.filter((part) => weighStone(part).volume > LEAST);
}
/** Knocks some corners off. */
export function knock(stone: Stone, random: VfxRandom, count = 3): Stone {
    const { volume, x, y, z } = weighStone(stone), size = Math.cbrt(volume);
    let left = stone;
    for (let i = 0; i < count; i++) {
        const { points } = random.pick(left), at = random.int(0, points.length / 3 - 1) * 3;
        const nx = points[at] - x + random.spread(size * 0.3), ny = points[at + 1] - y + random.spread(size * 0.3), nz = points[at + 2] - z + random.spread(size * 0.3);
        const length = Math.hypot(nx, ny, nz) || 1, depth = Math.min(size * 0.16, random.range(...CHIP));
        const distance = (points[at] * nx + points[at + 1] * ny + points[at + 2] * nz) / length - depth;
        left = cutStone(left, nx / length, ny / length, nz / length, distance, Coat.Fresh) ?? left;
    }
    return left;
}
/** From the axes of the wall (along it, up, into it) to those of the world. */
function placeStone(stone: Stone, { x, z, outX, outZ }: FallingWall): Stone {
    return stone.map((facet) => {
        const points: number[] = [];
        for (let i = 0; i < facet.points.length; i += 3) {
            const along = facet.points[i], deep = facet.points[i + 2];
            points.push(x - outZ * along - outX * deep, facet.points[i + 1], z + outX * along - outZ * deep);
        }
        return { points, nx: -outZ * facet.nx - outX * facet.nz, ny: facet.ny, nz: outX * facet.nx - outZ * facet.nz, coat: facet.coat };
    });
}
/** A loose stone of about this size around a place. */
export function createPebble(x: number, y: number, z: number, size: number, random: VfxRandom, corners = 6): Stone {
    const half = size / 2, wide = half * random.range(0.8, 1.2), high = half * random.range(0.55, 0.9), deep = half * random.range(0.7, 1.1);
    let stone = createStone({ x0: x - wide, x1: x + wide, y0: y - high, y1: y + high, z0: z - deep, z1: z + deep }, Array(6).fill(Coat.Fresh));
    for (let i = 0; i < corners; i++) {
        const turn = random.range(0, 2 * Math.PI), lift = Math.asin(random.spread(0.95));
        const nx = Math.cos(turn) * Math.cos(lift), ny = Math.sin(lift), nz = Math.sin(turn) * Math.cos(lift);
        const reach = Math.abs(nx) * wide + Math.abs(ny) * high + Math.abs(nz) * deep;
        stone = cutStone(stone, nx, ny, nz, x * nx + y * ny + z * nz + reach * random.range(0.58, 0.86), Coat.Fresh) ?? stone;
    }
    return stone;
}
