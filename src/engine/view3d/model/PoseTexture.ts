import * as THREE from 'three';
/** Parts side by side in one row of the texture. The vertex shader relies on it. */
export const PARTS_PER_ROW = 256;
const FLOATS_PER_PART = 12;
const FLOATS_PER_ROW = PARTS_PER_ROW * FLOATS_PER_PART;
const FIRST_ROWS = 32;
/** The matrices of all parts of all figures, three texels each, for the vertex shader. */
export class PoseTexture {
    readonly uniform: THREE.IUniform<THREE.DataTexture>;
    private data = new Float32Array(FLOATS_PER_ROW * FIRST_ROWS);
    private rows = FIRST_ROWS;
    /** Released places by number of parts. */
    private readonly free = new Map<number, number[]>();
    private end = 0;
    private readonly changed = new Set<number>();
    private isWhole = true;
    constructor() {
        this.uniform = { value: this.createTexture() };
    }
    /** @returns The number of the first part */
    allocate(parts: number): number {
        const released = this.free.get(parts)?.pop();
        if (released !== undefined) {
            return released;
        }
        const first = this.end;
        this.end += parts;
        if (this.end > this.rows * PARTS_PER_ROW) {
            this.grow();
        }
        return first;
    }
    release(first: number, parts: number): void {
        const places = this.free.get(parts);
        if (places) {
            places.push(first);
        }
        else {
            this.free.set(parts, [first]);
        }
    }
    write(first: number, matrices: Float32Array): void {
        this.data.set(matrices, first * FLOATS_PER_PART);
        const last = Math.floor((first + matrices.length / FLOATS_PER_PART - 1) / PARTS_PER_ROW);
        for (let row = Math.floor(first / PARTS_PER_ROW); row <= last; row++) {
            this.changed.add(row);
        }
    }
    /** Hands the rows that have changed to the graphics card. */
    flush(): void {
        if (!this.changed.size) {
            return;
        }
        const texture = this.uniform.value;
        texture.clearUpdateRanges();
        if (!this.isWhole) {
            for (const row of this.changed) {
                texture.addUpdateRange(row * FLOATS_PER_ROW, FLOATS_PER_ROW);
            }
        }
        texture.needsUpdate = true;
    }
    /** The graphics card has lost everything. */
    invalidate(): void {
        this.isWhole = true;
        this.uniform.value.clearUpdateRanges();
        this.uniform.value.needsUpdate = true;
    }
    dispose(): void {
        this.uniform.value.dispose();
    }
    private grow(): void {
        while (this.end > this.rows * PARTS_PER_ROW) {
            this.rows *= 2;
        }
        const data = new Float32Array(FLOATS_PER_ROW * this.rows);
        data.set(this.data);
        this.data = data;
        this.uniform.value.dispose();
        this.uniform.value = this.createTexture();
    }
    private createTexture(): THREE.DataTexture {
        const texture = new THREE.DataTexture(this.data, PARTS_PER_ROW * 3, this.rows, THREE.RGBAFormat, THREE.FloatType);
        this.isWhole = true;
        texture.onUpdate = () => {
            // Not before: a frame that was never drawn has handed over nothing.
            this.isWhole = false;
            this.changed.clear();
        };
        texture.needsUpdate = true;
        return texture;
    }
}
