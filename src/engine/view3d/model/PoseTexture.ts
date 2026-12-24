import * as THREE from 'three';
/** Parts side by side in one row of the texture. The vertex shader relies on it. */
export const PARTS_PER_ROW = 256;
export const FLOATS_PER_PART = 12;
/** The numbers of a figure take the place of two parts, and leave a little of it empty. */
export const PARTS_PER_FIGURE = 2;
const FLOATS_PER_ROW = PARTS_PER_ROW * FLOATS_PER_PART;
const FIRST_ROWS = 32;
/** Parts of a row that have changed, from the first to the one behind the last. */
interface Change {
    from: number;
    to: number;
}
/** The matrices of all parts of all figures, three texels each, for the vertex shader. */
export class PoseTexture {
    readonly uniform: THREE.IUniform<THREE.DataTexture>;
    private data = new Float32Array(FLOATS_PER_ROW * FIRST_ROWS);
    private rows = FIRST_ROWS;
    /** Released places by number of parts. */
    private readonly free = new Map<number, number[]>();
    private end = 0;
    /** By row: what is new since the last `flush()`, and what was handed over but has not arrived yet. */
    private readonly changed = new Map<number, Change>();
    private readonly sent = new Map<number, Change>();
    private isWhole = true;
    constructor() {
        this.uniform = { value: this.createTexture() };
    }
    /** The numbers themselves. Whoever writes them in place says so with `mark()`. */
    get values(): Float32Array {
        return this.data;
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
        this.mark(first, matrices.length / FLOATS_PER_PART);
    }
    /** These parts are different now. */
    mark(first: number, parts: number): void {
        const end = first + parts;
        for (let row = Math.floor(first / PARTS_PER_ROW); row * PARTS_PER_ROW < end; row++) {
            add(this.changed, row, Math.max(0, first - row * PARTS_PER_ROW), Math.min(PARTS_PER_ROW, end - row * PARTS_PER_ROW));
        }
    }
    /** Hands what has changed to the graphics card. */
    flush(): void {
        const { changed, sent } = this;
        if (!changed.size) {
            return;
        }
        // The last picture may not have been drawn, then the card does not have what was sent for it.
        changed.forEach(({ from, to }, row) => add(sent, row, from, to));
        changed.clear();
        const texture = this.uniform.value;
        texture.clearUpdateRanges();
        if (!this.isWhole) {
            sent.forEach(({ from, to }, row) => texture.addUpdateRange((row * PARTS_PER_ROW + from) * FLOATS_PER_PART, (to - from) * FLOATS_PER_PART));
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
            this.isWhole = false;
            this.sent.clear();
        };
        texture.needsUpdate = true;
        return texture;
    }
}
function add(changes: Map<number, Change>, row: number, from: number, to: number): void {
    const change = changes.get(row);
    if (change) {
        change.from = Math.min(change.from, from);
        change.to = Math.max(change.to, to);
    }
    else {
        changes.set(row, { from, to });
    }
}
