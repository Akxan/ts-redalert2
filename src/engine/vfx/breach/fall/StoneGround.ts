import type { GroundModel } from '../../core/GroundModel';
import type { StoneBody } from './StoneBody';
const TILE = 256;
/** World units along a side of the squares in which heaps are measured, and how many of them a cell has along each side. */
const STEP = 32, STEPS = TILE / STEP;
/** Far below everything. */
const NOTHING = -1e5;
/** Of a stone that lies in a heap others can sink in so far before they touch it, in world units. */
const GIVE = 5;
/** What is this deep in a heap has come from the side or was there before: the heap does not lift it up. */
const INSIDE = 30;
export type FloorSource = Pick<GroundModel, 'groundY' | 'roofY' | 'isAwash' | 'indexAt' | 'surfaceAt'>;
/** The ground with the stones that lie on it already, so that they pile up. */
export class StoneGround {
    /** Height of the heaps by cell. */
    private readonly heaps = new Map<number, Float32Array>();
    private readonly spare: Float32Array[] = [];
    constructor(private readonly ground: FloorSource) { }
    /** What something at this height can touch there: the land, a roof or other stones. */
    floorAt(x: number, z: number, y: number): number {
        const { ground } = this, index = ground.indexAt(x, z), floor = Math.max(ground.groundY(x, z), ground.roofY(x, z));
        const heap = index < 0 || !this.heaps.size ? undefined : this.heaps.get(index);
        if (!heap) {
            return floor;
        }
        const top = heap[this.placeIn(x, z)];
        return top > floor && top < y + INSIDE ? top : floor;
    }
    isOutside(x: number, z: number): boolean {
        return this.ground.indexAt(x, z) < 0;
    }
    /** Height of the open water there, undefined on land. */
    waterAt(x: number, z: number): number | undefined {
        return this.ground.isAwash(x, z) && this.ground.roofY(x, z) < NOTHING ? this.ground.groundY(x, z) : undefined;
    }
    /** From now on others lie on this stone. */
    pile(stone: StoneBody): void {
        const { x, y, z, reach, corners } = stone, most = Math.ceil(reach / STEP);
        const middleX = Math.floor(x / STEP), middleZ = Math.floor(z / STEP);
        // How far the stone goes in every direction on the map, measured at its corners.
        for (let gz = middleZ - most; gz <= middleZ + most; gz++) {
            for (let gx = middleX - most; gx <= middleX + most; gx++) {
                const px = (gx + 0.5) * STEP, pz = (gz + 0.5) * STEP, index = this.ground.indexAt(px, pz);
                if (index < 0) {
                    continue;
                }
                // The nearer a place is to the middle, the more of the height it has. Rough, but no two heaps look alike anyway.
                const far = Math.hypot(px - x, pz - z);
                let top = NOTHING, wide = 0;
                for (let i = 0; i < corners.length; i += 3) {
                    const cx = stone.cornerX(i), cz = stone.cornerZ(i), along = far > 1 ? (cx * (px - x) + cz * (pz - z)) / far : Math.hypot(cx, cz);
                    wide = Math.max(wide, along);
                    top = Math.max(top, stone.cornerY(i));
                }
                if (far < wide) {
                    const heap = this.heapAt(index), at = this.placeIn(px, pz);
                    heap[at] = Math.max(heap[at], y + top * Math.sqrt(1 - (far / wide) ** 2 * 0.75) - GIVE);
                }
            }
        }
    }
    /** The stones of these cells are gone or lie somewhere else. */
    clear(index: number): void {
        const heap = this.heaps.get(index);
        if (heap) {
            this.heaps.delete(index);
            this.spare.push(heap);
        }
    }
    clearAll(): void {
        [...this.heaps.keys()].forEach((index) => this.clear(index));
    }
    private heapAt(index: number): Float32Array {
        let heap = this.heaps.get(index);
        if (!heap) {
            heap = (this.spare.pop() ?? new Float32Array(STEPS * STEPS)).fill(NOTHING);
            this.heaps.set(index, heap);
        }
        return heap;
    }
    private placeIn(x: number, z: number): number {
        return (Math.floor(x / STEP) & (STEPS - 1)) + (Math.floor(z / STEP) & (STEPS - 1)) * STEPS;
    }
}
