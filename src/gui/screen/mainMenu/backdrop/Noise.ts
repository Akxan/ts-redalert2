import type { Random } from "./Random";
const smooth = (t: number): number => t * t * (3 - 2 * t);
const wrap = (value: number, size: number): number => ((value % size) + size) % size;
/** Value noise on a small repeating lattice. */
export class Noise {
    private readonly lattice: Float32Array;
    constructor(random: Random, private readonly cells: number = 64) {
        this.lattice = new Float32Array(cells * cells);
        for (let i = 0; i < this.lattice.length; i++) {
            this.lattice[i] = random.next();
        }
    }
    /** 0..1. With `period` the pattern repeats after that many cells in x. */
    at(x: number, y: number, period: number = this.cells): number {
        const n = this.cells;
        const xf = Math.floor(x);
        const yf = Math.floor(y);
        const tx = smooth(x - xf);
        const ty = smooth(y - yf);
        const x0 = wrap(wrap(xf, period), n);
        const x1 = wrap(wrap(xf + 1, period), n);
        const row0 = wrap(yf, n) * n;
        const row1 = wrap(yf + 1, n) * n;
        const a = this.lattice[row0 + x0];
        const b = this.lattice[row0 + x1];
        const c = this.lattice[row1 + x0];
        const d = this.lattice[row1 + x1];
        return a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty;
    }
    /** Sum of octaves, about 0..1. */
    fbm(x: number, y: number, octaves: number, period: number = this.cells): number {
        let sum = 0;
        let amplitude = 0.5;
        let total = 0;
        for (let i = 0; i < octaves; i++) {
            sum += this.at(x, y, period) * amplitude;
            total += amplitude;
            amplitude *= 0.5;
            x *= 2;
            y *= 2;
            period *= 2;
        }
        return sum / total;
    }
}
