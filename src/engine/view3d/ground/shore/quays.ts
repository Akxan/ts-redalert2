import { SHORE_SAMPLES, type ShoreField } from '@/engine/vfx/terrain/water/ShoreField';
/** Samples on each side of one that belong to its mean, which is taken twice. Swings of the coast shorter than that vanish in it. */
const REACH = 7;
/** World units on both sides of the coast that count, so that the ground far behind it has no say. */
const NEAR = 512;
/** What rises by 1 per world unit at a straight coast rises by so much in the mean. */
const SLOPE = 1 - (1 - NEAR * SHORE_SAMPLES / ((2 * REACH + 1) * 256)) ** 2;
/** Shares of paved ground from which on walls are straight, a bit less than what makes a town. */
const BUILT = [0.06, 0.1] as const;
/** World units by which the line may move. What would have to move farther is no swing but a basin or a pier, and stays as it is. */
const SWING = [105, 210] as const;
function ramp(value: number, from: number, to: number): number {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
}
/**
 * The coast follows the cells of the map and swings to and fro with them. Walls of a town are built straight: there the distance
 * to the line is a mean over the cells around, in which the swings vanish and the great bends stay.
 * @param towns Share of paved ground around every cell of the field
 */
export function straightenQuays(field: ShoreField, towns: Float32Array): ShoreField {
    if (!towns.some((share) => share > BUILT[0])) {
        return field;
    }
    const { columns, rows, distance } = field, width = columns * SHORE_SAMPLES, height = rows * SHORE_SAMPLES;
    const near = distance.map((way) => Math.max(-NEAR, Math.min(NEAR, way))), even = meanOf(meanOf(near, width, height), width, height), straight = distance.slice();
    for (let i = 0; i < distance.length; i++) {
        if (Math.abs(distance[i]) > NEAR) {
            continue;
        }
        const u = Math.min(columns - 1, Math.max(0, (i % width + 0.5) / SHORE_SAMPLES - 0.5)), v = Math.min(rows - 1, Math.max(0, (Math.floor(i / width) + 0.5) / SHORE_SAMPLES - 0.5));
        const column = Math.min(columns - 2, Math.floor(u)), row = Math.min(rows - 2, Math.floor(v)), at = column + row * columns, fx = u - column, fz = v - row;
        const town = (towns[at] * (1 - fx) + towns[at + 1] * fx) * (1 - fz) + (towns[at + columns] * (1 - fx) + towns[at + columns + 1] * fx) * fz;
        const change = even[i] / SLOPE - distance[i];
        straight[i] += change * ramp(town, ...BUILT) * (1 - ramp(Math.abs(distance[i]), NEAR * 0.5, NEAR)) * (1 - ramp(Math.abs(change), ...SWING));
    }
    return { ...field, distance: straight };
}
/** Mean over a square around every sample, the edge repeats. */
function meanOf(values: Float32Array, width: number, height: number): Float32Array {
    const rows = slide(values, width, height, 1, width), all = slide(rows, height, width, width, 1);
    return all;
}
/** Mean along lines of `count` samples that lie `step` apart. The lines begin `stride` apart. */
function slide(values: Float32Array, count: number, lines: number, step: number, stride: number): Float32Array {
    const result = new Float32Array(values.length), side = 2 * REACH + 1;
    for (let line = 0; line < lines; line++) {
        const first = line * stride, last = first + (count - 1) * step;
        let sum = values[first] * (REACH + 1);
        for (let k = 0; k < REACH; k++) {
            sum += values[Math.min(last, first + k * step)];
        }
        for (let k = 0; k < count; k++) {
            sum += values[Math.min(last, first + (k + REACH) * step)] - (k ? values[Math.max(first, first + (k - REACH - 1) * step)] : values[first]);
            result[first + k * step] = sum / side;
        }
    }
    return result;
}
