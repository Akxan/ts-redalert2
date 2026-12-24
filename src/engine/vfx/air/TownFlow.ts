import { soft } from "./shapes";
/** The parts of `GroundModel` that matter. */
export interface Land {
    readonly width: number;
    readonly height: number;
    /** Goes up when a building appears or falls. */
    readonly version: number;
    mapY(x: number, z: number): number;
    roofY(x: number, z: number): number;
}
const TILE = 256;
/** World units of a wall that hardly keeps the wind off, and of one that most of it has to go around. The rest finds its way over the roof. */
const LOW = 60;
const HIGH = 420;
const BLOCKED = 0.86;
/** Tiles whose air is moved on in one frame, times that every tile has its turn after a change, and tiles around it that feel it. */
const BUDGET = 5000;
const SWEEPS = 46;
const REACH = 12;
/** Tiles that are looked at for changes in one frame. */
const LOOKS = 6000;
/** Each step goes further than the equation asks for, so that it takes fewer of them (over-relaxation). */
const HASTE = 1.7;
/** Share of a wind along x and along z that blows along x and along z at a tile. */
export interface Turned {
    xx: number;
    xz: number;
    zx: number;
    zz: number;
}
/**
 * How houses lead the wind: around their corners, faster through the streets between them, hardly any in front of a wall. As in every
 * flow just as much air has to leave a tile as comes in. So this is the potential flow through a map of which houses let little
 * pass, worked out for a wind along x and one along z: both together give it for every direction. It changes only with the houses, and is done in small pieces.
 */
export class TownFlow {
    /** Goes up when something is different from before. */
    season = 0;
    private readonly open: Float32Array;
    private readonly alongX: Float32Array;
    private readonly alongZ: Float32Array;
    private version = -1;
    private look = Infinity;
    private sweeps = 0;
    private row = 0;
    private hasHouses = false;
    /** What has changed, in tiles. */
    private left = Infinity;
    private top = Infinity;
    private right = -1;
    private bottom = -1;
    constructor(private readonly land: Land) {
        const count = land.width * land.height;
        this.open = new Float32Array(count).fill(1);
        this.alongX = new Float32Array(count);
        this.alongZ = new Float32Array(count);
    }
    /** Is there still something to work out? */
    get isBusy(): boolean {
        return this.version !== this.land.version || this.look < this.open.length || this.sweeps > 0;
    }
    /** Does a small piece of the work. */
    update(budget = 1): void {
        const { land, open } = this;
        if (this.version !== land.version && this.look >= open.length) {
            this.version = land.version;
            this.look = 0;
        }
        if (this.look < open.length) {
            this.lookAround(LOOKS * budget);
        }
        else if (this.sweeps > 0) {
            this.relax(BUDGET * budget);
        }
    }
    /** The wind at a tile compared with that in the open. */
    read(column: number, row: number, target: Turned): void {
        const { land: { width, height }, open, alongX, alongZ } = this;
        target.xx = target.zz = 1;
        target.xz = target.zx = 0;
        if (!this.hasHouses || column < 1 || row < 1 || column >= width - 1 || row >= height - 1) {
            return;
        }
        const at = row * width + column, own = open[at];
        const east = meet(own, open[at + 1]) / 2, west = meet(own, open[at - 1]) / 2, south = meet(own, open[at + width]) / 2, north = meet(own, open[at - width]) / 2;
        target.xx = east * (1 + alongX[at + 1] - alongX[at]) + west * (1 + alongX[at] - alongX[at - 1]);
        target.xz = south * (alongX[at + width] - alongX[at]) + north * (alongX[at] - alongX[at - width]);
        target.zx = east * (alongZ[at + 1] - alongZ[at]) + west * (alongZ[at] - alongZ[at - 1]);
        target.zz = south * (1 + alongZ[at + width] - alongZ[at]) + north * (1 + alongZ[at] - alongZ[at - width]);
    }
    /** 0 = in the open, up to 1 = everything around is built up. */
    densityAt(column: number, row: number): number {
        const { land: { width, height }, open } = this;
        let sum = 0;
        if (this.hasHouses) {
            for (let z = row - 4; z <= row + 4; z += 2) {
                for (let x = column - 4; x <= column + 4; x += 2) {
                    sum += x >= 0 && z >= 0 && x < width && z < height ? 1 - open[z * width + x] : 0;
                }
            }
        }
        return Math.min(1, sum / 7);
    }
    private lookAround(count: number): void {
        const { land, open } = this, { width } = land, end = Math.min(open.length, this.look + count);
        for (let at = this.look; at < end; at++) {
            const column = at % width, row = (at / width) | 0, x = (column + 0.5) * TILE, z = (row + 0.5) * TILE;
            const passes = 1 - BLOCKED * soft(LOW, HIGH, land.roofY(x, z) - land.mapY(x, z));
            if (Math.abs(passes - open[at]) > 0.02) {
                open[at] = passes;
                this.hasHouses = true;
                this.left = Math.min(this.left, column);
                this.right = Math.max(this.right, column);
                this.top = Math.min(this.top, row);
                this.bottom = Math.max(this.bottom, row);
            }
        }
        this.look = end;
        if (end === open.length && this.right >= 0) {
            this.sweeps = SWEEPS;
            this.row = 0;
        }
    }
    private relax(count: number): void {
        const { land: { width, height }, open, alongX, alongZ } = this;
        const left = Math.max(1, this.left - REACH), right = Math.min(width - 2, this.right + REACH);
        const top = Math.max(1, this.top - REACH), bottom = Math.min(height - 2, this.bottom + REACH);
        for (let done = 0; done < count && this.sweeps > 0; done += right - left + 1) {
            const row = top + this.row;
            for (let at = row * width + left, end = row * width + right; at <= end; at++) {
                const own = open[at], east = meet(own, open[at + 1]), west = meet(own, open[at - 1]), south = meet(own, open[at + width]), north = meet(own, open[at - width]);
                const sum = east + west + south + north;
                alongX[at] += HASTE * ((east * alongX[at + 1] + west * alongX[at - 1] + south * alongX[at + width] + north * alongX[at - width] + east - west) / sum - alongX[at]);
                alongZ[at] += HASTE * ((east * alongZ[at + 1] + west * alongZ[at - 1] + south * alongZ[at + width] + north * alongZ[at - width] + south - north) / sum - alongZ[at]);
            }
            if (++this.row > bottom - top) {
                this.row = 0;
                if (!--this.sweeps) {
                    this.season++;
                    this.left = this.top = Infinity;
                    this.right = this.bottom = -1;
                }
            }
        }
    }
}
/** What passes from one tile to the next one. */
const meet = (one: number, other: number): number => (2 * one * other) / (one + other);
