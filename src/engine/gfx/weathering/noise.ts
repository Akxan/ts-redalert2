/** Always the same number from 0 to 1 for the same place. */
export function hash(x: number, y: number, seed: number = 0): number {
    let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Soft lumps of the size 1, from 0 to 1. They repeat after `columns` and `rows`, if given. */
export function lumps(x: number, y: number, seed: number = 0, columns: number = 0, rows: number = columns): number {
    const left = Math.floor(x), top = Math.floor(y);
    const right = ease(x - left), down = ease(y - top);
    const x0 = wrap(left, columns), x1 = wrap(left + 1, columns), y0 = wrap(top, rows), y1 = wrap(top + 1, rows);
    const upper = hash(x0, y0, seed), lower = hash(x0, y1, seed);
    const above = upper + (hash(x1, y0, seed) - upper) * right;
    return above + (lower + (hash(x1, y1, seed) - lower) * right - above) * down;
}
function ease(share: number): number {
    return share * share * (3 - 2 * share);
}
function wrap(place: number, period: number): number {
    return period ? ((place % period) + period) % period : place;
}
const TILE = 128;
/** `lumps` for a `NoiseTile`: so many of them side by side in one tile, and so many one above the other. */
export function tileLumps(x: number, y: number, seed: number, columns: number, rows: number): number {
    return lumps((x * columns) / TILE, (y * rows) / TILE, seed, columns, rows);
}
/** A square of noise that repeats. It is measured once, reading it is much faster than `lumps`. */
export class NoiseTile {
    private readonly values = new Float32Array(TILE * TILE);
    /** @param measure Has to be the same again after `TILE` places in both directions */
    constructor(measure: (x: number, y: number) => number) {
        for (let y = 0, i = 0; y < TILE; y++) {
            for (let x = 0; x < TILE; x++, i++) {
                this.values[i] = measure(x, y);
            }
        }
    }
    /** For whole numbers, also negative ones */
    at(x: number, y: number): number {
        return this.values[(y & (TILE - 1)) * TILE + (x & (TILE - 1))];
    }
}
