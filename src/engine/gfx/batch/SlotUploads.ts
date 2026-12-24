import * as THREE from 'three';
/** Remembers which slots of a buffer have changed. Only those are sent to the graphics card. */
export class SlotUploads {
    private first = Infinity;
    private last = -1;
    private readonly range = { start: 0, count: 0 };
    constructor(private readonly buffer: THREE.BufferAttribute | THREE.InterleavedBuffer, private readonly slotSize: number) {
        buffer.setUsage(THREE.DynamicDrawUsage);
        buffer.onUpload(() => {
            this.first = Infinity;
            this.last = -1;
        });
    }
    touch(slot: number): void {
        this.first = Math.min(this.first, slot);
        this.last = Math.max(this.last, slot);
    }
    /** Tells whether anything has changed since the last upload. */
    flush(): boolean {
        if (this.last === -1) {
            return false;
        }
        const { buffer, range, slotSize } = this;
        range.start = this.first * slotSize;
        range.count = (this.last + 1 - this.first) * slotSize;
        buffer.updateRanges.length = 0;
        buffer.updateRanges.push(range);
        buffer.needsUpdate = true;
        return true;
    }
}
