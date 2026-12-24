/** Random number from 0 to 1 that belongs to a cell of a grid: the same for everybody and in every match. */
export function chanceAt(column: number, row: number, seed: number): number {
    let n = Math.imul(column, 73856093) ^ Math.imul(row, 19349663) ^ Math.imul(seed, 83492791);
    n = Math.imul(n ^ (n >>> 15), 2246822519);
    n = Math.imul(n ^ (n >>> 13), 3266489917);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise from 0 to 1 with hills of about `size` world units. Its grid stands askew to the map, or one would see rows of hills. */
export function hillsAt(x: number, z: number, size: number, seed: number): number {
    const u = (x * 0.87 + z * 0.49) / size, v = (z * 0.87 - x * 0.49) / size;
    const column = Math.floor(u), row = Math.floor(v), fx = ease(u - column), fz = ease(v - row);
    const a = chanceAt(column, row, seed), b = chanceAt(column + 1, row, seed), c = chanceAt(column, row + 1, seed), d = chanceAt(column + 1, row + 1, seed);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
/**
 * The same for whoever goes from place to place: it remembers the corners of the square of its grid in which it was last asked. A page
 * of the terrain asks for thirty kinds of it in four thousand places.
 */
export class Hills {
    private column = NaN;
    private row = NaN;
    private a = 0;
    private b = 0;
    private c = 0;
    private d = 0;
    /** @param size Of a hill in world units */
    constructor(private readonly size: number, private readonly seed: number) { }
    at(x: number, z: number): number {
        const u = (x * 0.87 + z * 0.49) / this.size, v = (z * 0.87 - x * 0.49) / this.size, column = Math.floor(u), row = Math.floor(v);
        if (column !== this.column || row !== this.row) {
            this.column = column;
            this.row = row;
            this.a = chanceAt(column, row, this.seed);
            this.b = chanceAt(column + 1, row, this.seed) - this.a;
            this.c = chanceAt(column, row + 1, this.seed) - this.a;
            this.d = chanceAt(column + 1, row + 1, this.seed) - this.a - this.b - this.c;
        }
        const fx = ease(u - column), fz = ease(v - row);
        return this.a + this.b * fx + this.c * fz + this.d * fx * fz;
    }
}
/** The same along a line. */
export function wavesAt(way: number, size: number, seed: number): number {
    const u = way / size, step = Math.floor(u), from = chanceAt(step, 0, seed);
    return from + (chanceAt(step + 1, 0, seed) - from) * ease(u - step);
}
/** 0 up to `from`, 1 beyond `to`, soft in between. Also the other way round. */
export function between(from: number, to: number, value: number): number {
    return ease(Math.min(1, Math.max(0, (value - from) / (to - from))));
}
function ease(share: number): number {
    return share * share * (3 - 2 * share);
}
