import * as THREE from "three";
/** Values of one item: attribute name and number of components, in the order they are written. */
export type InstanceLayout = readonly (readonly [name: string, size: number])[];
/**
 * Any number of quads in one draw call. The corners of `position` run from -1 to 1, everything else comes from the item data.
 * Usage: `begin()`, then per item `next()` and write to `data` from the returned place on, at last `end()`.
 */
export class QuadInstances {
    readonly geometry = new THREE.InstancedBufferGeometry();
    data: Float32Array;
    private readonly stride: number;
    private buffer: THREE.InstancedInterleavedBuffer;
    private count = 0;
    constructor(private capacity: number, private readonly layout: InstanceLayout) {
        this.stride = layout.reduce((sum, [, size]) => sum + size, 0);
        this.data = new Float32Array(capacity * this.stride);
        this.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
        this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
        this.buffer = this.bindBuffer();
    }
    get itemCount(): number {
        return this.count;
    }
    private bindBuffer(): THREE.InstancedInterleavedBuffer {
        const buffer = new THREE.InstancedInterleavedBuffer(this.data, this.stride);
        buffer.setUsage(THREE.DynamicDrawUsage);
        let offset = 0;
        for (const [name, size] of this.layout) {
            this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, offset));
            offset += size;
        }
        return buffer;
    }
    begin(): void {
        this.count = 0;
    }
    /** Makes room for one item and returns the place of its first value in `data`. */
    next(): number {
        if (this.count === this.capacity) {
            this.grow();
        }
        return this.count++ * this.stride;
    }
    private grow(): void {
        const previous = this.data;
        this.capacity *= 2;
        this.data = new Float32Array(this.capacity * this.stride);
        this.data.set(previous);
        // A buffer cannot change its size on the GPU: drop the old one and start again with a larger one.
        this.geometry.dispose();
        this.buffer = this.bindBuffer();
    }
    end(): void {
        this.geometry.instanceCount = this.count;
        if (this.count > 0) {
            this.buffer.clearUpdateRanges();
            this.buffer.addUpdateRange(0, this.count * this.stride);
            this.buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.geometry.dispose();
    }
}
