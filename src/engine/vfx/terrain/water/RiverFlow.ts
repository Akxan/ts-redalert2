import { SHORE_SAMPLES, type ShoreField } from "./ShoreField";
const TILE = 256;
/** A stretch of water with fewer cells than this stands still. */
const LEAST_CELLS = 24;
/** A river is at least so many times as long as it is wide. Everything else is a lake. */
const SLENDER = 3.2;
/** Rounds in which the level of the water settles, and how far each of them goes beyond its goal. */
const ROUNDS = 140;
const HASTE = 1.88;
/** Nowhere it runs faster than this. */
const FASTEST = 2;
/** Cells around the end of a river that tell whether it is the mouth. */
const MOUTH = 6;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/**
 * Where the water of the map runs: from one end of a river to the other one, which is the wider of the two, fast in the
 * narrows, slowly where it is wide and hardly at all in its bays. Lakes and the sea stand still.
 */
export class RiverFlow {
    /** Way of the water along x and z in every cell of the field, 1 = the usual pace of a river. */
    readonly ways: Float32Array;
    /** Nothing flows on this map. */
    readonly isStill: boolean;
    private readonly water: Uint8Array;
    constructor(private readonly field: ShoreField) {
        const { columns, rows, distance } = field, count = columns * rows, stride = columns * SHORE_SAMPLES, middle = SHORE_SAMPLES / 2;
        this.ways = new Float32Array(count * 2);
        this.water = new Uint8Array(count);
        for (let i = 0; i < count; i++) {
            this.water[i] = distance[((i % columns) * SHORE_SAMPLES + middle) + (Math.floor(i / columns) * SHORE_SAMPLES + middle) * stride] > 0 ? 1 : 0;
        }
        const seen = new Uint8Array(count);
        let isStill = true;
        for (let i = 0; i < count; i++) {
            if (this.water[i] && !seen[i]) {
                const { cells } = this.spread(i);
                cells.forEach((cell) => (seen[cell] = 1));
                isStill = !(cells.length >= LEAST_CELLS && this.run(cells)) && isStill;
            }
        }
        this.isStill = isStill;
        this.wetBanks();
    }
    /** Way of the water at a place of the map. */
    at(x: number, z: number, target: { x: number; z: number }): void {
        const { field: { left, top, columns, rows }, ways } = this;
        const u = Math.min(columns - 1.001, Math.max(0, x / TILE - left - 0.5)), v = Math.min(rows - 1.001, Math.max(0, z / TILE - top - 0.5));
        const column = Math.floor(u), row = Math.floor(v), fx = u - column, fz = v - row, at = (column + row * columns) * 2, below = at + columns * 2;
        target.x = (ways[at] * (1 - fx) + ways[at + 2] * fx) * (1 - fz) + (ways[below] * (1 - fx) + ways[below + 2] * fx) * fz;
        target.z = (ways[at + 1] * (1 - fx) + ways[at + 3] * fx) * (1 - fz) + (ways[below + 1] * (1 - fx) + ways[below + 3] * fx) * fz;
    }
    /** Everything that water reaches from a cell, in the order of its distance, and that distance in cells. */
    private spread(from: number): { cells: number[]; far: Int32Array } {
        const { field: { columns, rows }, water } = this, far = new Int32Array(water.length).fill(-1), cells = [from];
        far[from] = 0;
        for (let k = 0; k < cells.length; k++) {
            const cell = cells[k], x = cell % columns, y = Math.floor(cell / columns);
            for (const [dx, dy] of SIDES) {
                const next = cell + dx + dy * columns;
                if (x + dx >= 0 && x + dx < columns && y + dy >= 0 && y + dy < rows && water[next] && far[next] < 0) {
                    far[next] = far[cell] + 1;
                    cells.push(next);
                }
            }
        }
        return { cells, far };
    }
    /** @returns False for a lake */
    private run(cells: number[]): boolean {
        const { field: { columns }, water, ways } = this;
        const last = (list: number[]) => list[list.length - 1];
        const first = last(this.spread(cells[0]).cells), one = this.spread(first), second = last(one.cells), other = this.spread(second);
        const length = one.far[second];
        if (length * length < SLENDER * cells.length) {
            return false;
        }
        const width = (far: Int32Array) => cells.reduce((sum, cell) => sum + Number(far[cell] <= MOUTH), 0);
        const [source, mouth] = width(one.far) <= width(other.far) ? [one.far, other.far] : [other.far, one.far];
        const level = new Float32Array(water.length);
        for (const cell of cells) {
            level[cell] = mouth[cell] / Math.max(1, source[cell] + mouth[cell]);
        }
        const inner = cells.filter((cell) => source[cell] > 1 && mouth[cell] > 1);
        for (let round = 0; round < ROUNDS; round++) {
            for (const cell of inner) {
                let sum = 0, count = 0;
                for (const [dx, dy] of SIDES) {
                    const next = cell + dx + dy * columns;
                    if (source[next] >= 0) {
                        sum += level[next];
                        count++;
                    }
                }
                level[cell] += (sum / count - level[cell]) * HASTE;
            }
        }
        const paces: number[] = [];
        for (const cell of cells) {
            const slope = (step: number) => {
                const before = source[cell - step] >= 0 ? level[cell - step] : level[cell], after = source[cell + step] >= 0 ? level[cell + step] : level[cell];
                return before - after;
            };
            ways[cell * 2] = slope(1);
            ways[cell * 2 + 1] = slope(columns);
            paces.push(Math.hypot(ways[cell * 2], ways[cell * 2 + 1]));
        }
        const usual = Math.max(1e-6, paces.sort((a, b) => a - b)[Math.floor(paces.length * 0.6)]);
        for (const cell of cells) {
            const pace = Math.hypot(ways[cell * 2], ways[cell * 2 + 1]) / usual, share = pace > 0 ? Math.min(FASTEST, pace) / pace / usual : 0;
            ways[cell * 2] *= share;
            ways[cell * 2 + 1] *= share;
        }
        return true;
    }
    /** Between a cell of water and one of land the way must not fade: the bank lies somewhere in there. */
    private wetBanks(): void {
        const { field: { columns, rows }, water, ways } = this;
        for (let i = 0; i < water.length; i++) {
            if (water[i]) {
                continue;
            }
            const x = i % columns, y = Math.floor(i / columns);
            let sumX = 0, sumZ = 0, count = 0;
            for (const [dx, dy] of SIDES) {
                const next = i + dx + dy * columns;
                if (x + dx >= 0 && x + dx < columns && y + dy >= 0 && y + dy < rows && water[next]) {
                    sumX += ways[next * 2];
                    sumZ += ways[next * 2 + 1];
                    count++;
                }
            }
            if (count) {
                ways[i * 2] = sumX / count;
                ways[i * 2 + 1] = sumZ / count;
            }
        }
    }
}
