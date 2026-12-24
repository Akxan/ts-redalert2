import * as THREE from "three";
/** What the war leaves at a place. */
export enum Trace {
    /** Fights right now: smoke and dust in the air. */
    Heat = 0,
    /** Burnt and churned ground. */
    Burn = 1,
    /** Grey dust that came down after fires. */
    Ash = 2,
    /** Cartridge cases, splinters and stones. */
    Litter = 3
}
/** World units along the side of a cell, two tiles. */
export const CELL = 512;
/** Cells along the side of an area, for those who only want to know where there is anything at all. */
export const AREA = 8;
const TRACES = 4;
/** Seconds until about a third is left. */
const FADE_SECONDS = [32, 420, 300, 360];
/** Rain washes ash away and beats down dust, as a factor of the speed. */
const RAIN_FADE = [2, 1.5, 9, 0.4];
/** All cells are looked at once in this time, some rows per frame. */
const SWEEP_SECONDS = 0.4;
const LEAST = 0.004;
/** Sum of everything that happened after which the war counts as a long one. */
const LONG_WAR = 42;
/**
 * Where the war is, was, and how bad it is. One texel per cell with a byte for each `Trace`.
 * Values run from 0 to 1 and get closer to 1 the slower the higher they are.
 */
export class WarMap {
    readonly texture: THREE.DataTexture;
    readonly columns: number;
    readonly rows: number;
    readonly areaColumns: number;
    /** 1 where the war has left something on the ground, see `AREA`. */
    readonly areas: Uint8Array;
    /** Goes up when `areas` was worked out again. */
    version = 0;
    /** The hottest place of the map. */
    peak = 0;
    private values: Float32Array;
    private bytes: Uint8Array;
    /** The `areas` of the pass that is running. */
    private found: Uint8Array;
    private row = 0;
    private clock = 0;
    /** Share of each trace that is left after the last pass over the map. */
    private keep = [1, 1, 1, 1];
    private isEmpty = true;
    /** Whether this pass has found or got anything. */
    private isUsed = false;
    private highest = 0;
    private sum = 0;
    constructor(tilesX: number, tilesZ: number) {
        this.columns = Math.max(1, Math.ceil((tilesX * 256) / CELL));
        this.rows = Math.max(1, Math.ceil((tilesZ * 256) / CELL));
        this.areaColumns = Math.ceil(this.columns / AREA);
        this.areas = new Uint8Array(this.areaColumns * Math.ceil(this.rows / AREA));
        this.found = new Uint8Array(this.areas.length);
        const count = this.columns * this.rows * TRACES;
        this.values = new Float32Array(count);
        this.bytes = new Uint8Array(count);
        this.texture = new THREE.DataTexture(this.bytes, this.columns, this.rows, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.generateMipmaps = false;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.texture.needsUpdate = true;
    }
    /** 0 to 1, how long and hard the war has been so far. */
    get tension(): number {
        return 1 - Math.exp(-this.sum / LONG_WAR);
    }
    /** @param radius World units around the place that take some of it */
    add(trace: Trace, x: number, z: number, amount: number, radius: number): void {
        const { values, columns, rows } = this;
        const reach = Math.max(1, radius / CELL);
        const cx = x / CELL - 0.5;
        const cz = z / CELL - 0.5;
        for (let row = Math.max(0, Math.ceil(cz - reach)); row <= Math.min(rows - 1, cz + reach); row++) {
            for (let column = Math.max(0, Math.ceil(cx - reach)); column <= Math.min(columns - 1, cx + reach); column++) {
                const nearness = 1 - ((column - cx) ** 2 + (row - cz) ** 2) / (reach * reach);
                if (nearness > 0) {
                    const at = (column + row * columns) * TRACES + trace;
                    values[at] += (1 - values[at]) * Math.min(1, amount * nearness);
                }
            }
        }
        this.isEmpty = false;
        this.isUsed = true;
        if (trace === Trace.Heat) {
            this.sum += amount;
        }
    }
    /** Value at a place, blended between the cells. */
    at(trace: Trace, x: number, z: number): number {
        const cx = Math.min(this.columns - 1, Math.max(0, x / CELL - 0.5));
        const cz = Math.min(this.rows - 1, Math.max(0, z / CELL - 0.5));
        const column = Math.min(this.columns - 2, Math.floor(cx));
        const row = Math.min(this.rows - 2, Math.floor(cz));
        if (column < 0 || row < 0) {
            return this.values[trace] ?? 0;
        }
        const fx = cx - column;
        const fz = cz - row;
        const at = (column + row * this.columns) * TRACES + trace;
        const below = at + this.columns * TRACES;
        const { values } = this;
        return (values[at] * (1 - fx) + values[at + TRACES] * fx) * (1 - fz) + (values[below] * (1 - fx) + values[below + TRACES] * fx) * fz;
    }
    update(dt: number, rain: number): void {
        if (this.isEmpty) {
            return;
        }
        this.clock += dt;
        const { rows, columns, values, bytes, keep } = this;
        const end = Math.min(rows, this.row + Math.ceil((rows * dt) / SWEEP_SECONDS));
        for (let i = this.row * columns * TRACES; i < end * columns * TRACES; i++) {
            const trace = i % TRACES;
            const value = values[i] * keep[trace];
            values[i] = value < LEAST ? 0 : value;
            bytes[i] = value * 255;
            if (value < LEAST) {
                continue;
            }
            this.isUsed = true;
            if (trace === Trace.Heat) {
                this.highest = Math.max(this.highest, value);
            }
            else {
                const cell = Math.floor(i / TRACES);
                this.found[Math.floor((cell % columns) / AREA) + Math.floor(cell / columns / AREA) * this.areaColumns] = 1;
            }
        }
        this.row = end;
        if (end === rows) {
            this.texture.needsUpdate = true;
            for (let trace = 0; trace < TRACES; trace++) {
                keep[trace] = Math.exp((-this.clock * (1 + rain * RAIN_FADE[trace])) / FADE_SECONDS[trace]);
            }
            this.row = this.clock = 0;
            this.isEmpty = !this.isUsed;
            this.isUsed = false;
            this.peak = this.highest;
            this.highest = 0;
            this.areas.set(this.found);
            this.found.fill(0);
            this.version++;
        }
    }
    dispose(): void {
        this.texture.dispose();
    }
}
