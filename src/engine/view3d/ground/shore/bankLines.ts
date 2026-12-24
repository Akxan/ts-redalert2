import { SHORE_SAMPLES, shoreAt, type ShoreField } from '@/engine/vfx/terrain/water/ShoreField';
const SPACING = 256 / SHORE_SAMPLES;
/** Points nearer to each other than this become one, in world units. */
const LEAST_WAY = 12;
/** World units around a point over which the direction of the bank is measured. */
const LOOK = 24;
/** For every mix of land and water at the corners of a square: from which side to which one the bank runs, with the water on its left. */
const SIDE = { top: 0, right: 1, bottom: 2, left: 3 } as const;
const { top: T, right: R, bottom: B, left: L } = SIDE;
/** Bits: 1 back left, 2 back right, 4 front right, 8 front left corner lies in the water. */
const RUNS: readonly (readonly (readonly [number, number])[])[] = [
    [], [[L, T]], [[T, R]], [[L, R]], [[R, B]], [[L, T], [R, B]], [[T, B]], [[L, B]],
    [[B, L]], [[B, T]], [[T, R], [B, L]], [[B, R]], [[R, L]], [[R, T]], [[T, L]], [],
];
/** A stretch of the line between land and water. The water lies on the side of `nx, nz`. */
export interface BankLine {
    count: number;
    /** x, z of every point. */
    points: Float32Array;
    /** Unit vector from the land to the water at every point. */
    normals: Float32Array;
    /** World units from the first point along the line. */
    ways: Float32Array;
    isClosed: boolean;
}
/** Follows the line on which the shaders let the land end. */
export function traceBanks(field: ShoreField): BankLine[] {
    const { columns, rows, left, top, distance } = field, width = columns * SHORE_SAMPLES, height = rows * SHORE_SAMPLES;
    const next = new Map<number, number>(), hasPrevious = new Set<number>();
    /** Every side between two samples has a number: twice that of its first sample, and one more if it runs down. */
    const sideOf = (column: number, row: number, side: number) => {
        const at = (column + (side === R ? 1 : 0) + (row + (side === B ? 1 : 0)) * width) * 2;
        return side === L || side === R ? at + 1 : at;
    };
    for (let row = 0; row < height - 1; row++) {
        for (let column = 0; column < width - 1; column++) {
            const at = column + row * width;
            const mix = Number(distance[at] > 0) | Number(distance[at + 1] > 0) << 1 | Number(distance[at + width + 1] > 0) << 2 | Number(distance[at + width] > 0) << 3;
            for (const [from, to] of RUNS[mix]) {
                next.set(sideOf(column, row, from), sideOf(column, row, to));
                hasPrevious.add(sideOf(column, row, to));
            }
        }
    }
    const lines: BankLine[] = [];
    const follow = (first: number, isClosed: boolean) => {
        const points: number[] = [];
        for (let side: number | undefined = first; side !== undefined;) {
            const at = side >> 1, isDown = side & 1, other = at + (isDown ? width : 1), share = distance[at] / (distance[at] - distance[other]);
            const x = (left * SHORE_SAMPLES + at % width + 0.5 + (isDown ? 0 : share)) * SPACING, z = (top * SHORE_SAMPLES + Math.floor(at / width) + 0.5 + (isDown ? share : 0)) * SPACING;
            const count = points.length;
            if (!count || Math.hypot(x - points[count - 2], z - points[count - 1]) > LEAST_WAY) {
                points.push(x, z);
            }
            const following = next.get(side);
            next.delete(side);
            side = following;
        }
        if (points.length >= 4) {
            isClosed && points.push(points[0], points[1]);
            lines.push(measure(field, points, isClosed));
        }
    };
    [...next.keys()].filter((side) => !hasPrevious.has(side)).forEach((side) => follow(side, false));
    for (const side of [...next.keys()]) {
        next.has(side) && follow(side, true);
    }
    return lines;
}
function measure(field: ShoreField, list: number[], isClosed: boolean): BankLine {
    const count = list.length / 2, points = Float32Array.from(list), normals = new Float32Array(count * 2), ways = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const x = points[i * 2], z = points[i * 2 + 1];
        const nx = shoreAt(field, x + LOOK, z) - shoreAt(field, x - LOOK, z), nz = shoreAt(field, x, z + LOOK) - shoreAt(field, x, z - LOOK), length = Math.max(1e-3, Math.hypot(nx, nz));
        normals[i * 2] = nx / length;
        normals[i * 2 + 1] = nz / length;
        ways[i] = i ? ways[i - 1] + Math.hypot(x - points[i * 2 - 2], z - points[i * 2 - 1]) : 0;
    }
    return { count, points, normals, ways, isClosed };
}
