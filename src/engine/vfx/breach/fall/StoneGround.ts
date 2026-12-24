import { Loose } from '@/game/breach/GroundPlan';
import type { GroundModel } from '../../core/GroundModel';
import { clearanceAt } from '../rubble/HeapField';
import { MOST_CORNERS, type StoneBody } from './StoneBody';
const TILE = 256;
/** World units along a side of the squares in which heaps are measured, and how many of them a cell has along each side. */
const STEP = 32, STEPS = TILE / STEP;
/** Far below everything. */
const NOTHING = -1e5;
/** Of a stone that lies in a heap others can sink in so far before they touch it, in world units and as a share of its height: small stuff fills the gaps between them. */
const GIVE = 5, WEDGED = 0.24;
/** What is this deep in a heap has come from the side or was there before: the heap does not lift it up. */
const INSIDE = 30;
/** World units that a stone may look out for good where rubble lies, where it has been crushed, on a cleared way: people and vehicles go over it. On firm ground it lies in grass that is up to 25 units high, and nobody has to pass there. */
const ROOM: Record<Loose, number> = { [Loose.Rubble]: 52, [Loose.Gravel]: 30, [Loose.Cleared]: 24, [Loose.None]: 72 };
/** How soft the ground is that a stone falls on: firm land not at all, crushed rock a little, fresh rubble a lot. */
const SOFTNESS: Partial<Record<Loose, number>> = { [Loose.Rubble]: 1, [Loose.Gravel]: 0.55 };
/** World units by which the upper edge of a wall may have broken off, and from which drop on it is one. */
const RAGGED = 24, DROP = 120;
/** Working memory of `pile`: the corners of a stone as it is turned now. */
const spread = new Float32Array(3 * MOST_CORNERS);
export type FloorSource = Pick<GroundModel, 'groundY' | 'roofY' | 'isAwash' | 'indexAt' | 'surfaceAt' | 'looseOf'>;
/** The ground with the stones that lie on it already, so that they pile up. */
export class StoneGround {
    /** Height of the heaps by cell. */
    private heaps = new Map<number, Float32Array>();
    /** The same as it is being worked out anew. */
    private fresh?: Map<number, Float32Array>;
    private readonly spare: Float32Array[] = [];
    constructor(private readonly ground: FloorSource) { }
    /** From now on `pile` and `floorAt` can be asked for heaps without anything on them, while the old ones hold until `finishAnew`. */
    startAnew(): void {
        this.fresh = new Map();
    }
    finishAnew(): void {
        const { heaps, fresh } = this;
        if (fresh) {
            this.spare.push(...heaps.values());
            this.heaps = fresh;
            this.fresh = undefined;
        }
    }
    /**
     * What something at this height can touch there: the land, a roof or other stones.
     * @param sinks World units that it goes into fresh rubble by its weight
     */
    floorAt(x: number, z: number, y: number, isAnew = false, sinks = 0): number {
        const { ground } = this, index = ground.indexAt(x, z), heaps = isAnew && this.fresh || this.heaps, soft = sinks && index >= 0 ? sinks * (SOFTNESS[ground.looseOf(index)] ?? 0) : 0;
        const floor = Math.max(ground.groundY(x, z) - soft, ground.roofY(x, z));
        const heap = index < 0 || !heaps.size ? undefined : heaps.get(index);
        if (!heap) {
            return floor;
        }
        const top = heap[this.placeIn(x, z)];
        return top > floor && top < y + INSIDE ? top : floor;
    }
    /** 0 for firm land, 1 for fresh rubble. */
    softnessAt(x: number, z: number): number {
        const index = this.ground.indexAt(x, z);
        return index < 0 ? 0 : SOFTNESS[this.ground.looseOf(index)] ?? 0;
    }
    /** How much of a stone that reaches so far may stay there for good, nothing on a roof or a bridge. */
    roomAt(x: number, z: number, reach: number): number {
        const index = this.ground.indexAt(x, z);
        return index < 0 || this.isCovered(x, z) ? 0 : Math.min(ROOM[this.ground.looseOf(index)], this.isFirm(x, z) ? clearanceAt(x, z, reach) : Infinity);
    }
    /** Nothing has broken there. */
    isFirm(x: number, z: number): boolean {
        const index = this.ground.indexAt(x, z);
        return index >= 0 && this.ground.looseOf(index) === Loose.None;
    }
    /** The ground falls off steeply so near that a stone which reaches this far would hang in the air there. */
    isBrink(x: number, z: number, reach: number): boolean {
        const { ground } = this, far = reach + RAGGED, level = ground.groundY(x, z) - DROP;
        for (let i = 0; i < 8; i++) {
            const turn = i * Math.PI / 4;
            if (ground.groundY(x + Math.cos(turn) * far, z + Math.sin(turn) * far) < level) {
                return true;
            }
        }
        return false;
    }
    /** Something has been built there. */
    isCovered(x: number, z: number): boolean {
        return this.ground.roofY(x, z) > NOTHING;
    }
    isOutside(x: number, z: number): boolean {
        return this.ground.indexAt(x, z) < 0;
    }
    /** Height of the open water there, undefined on land. */
    waterAt(x: number, z: number): number | undefined {
        return this.ground.isAwash(x, z) && this.ground.roofY(x, z) < NOTHING ? this.ground.groundY(x, z) : undefined;
    }
    /** From now on others lie on this stone. @param isAnew It does already, only the heaps that are being worked out do not know it yet */
    pile(stone: StoneBody, isAnew = false): void {
        const { x, y, z, reach, corners } = stone, most = Math.ceil(reach / STEP);
        let top = NOTHING;
        for (let i = 0; i < corners.length; i += 3) {
            spread[i] = stone.cornerX(i);
            spread[i + 2] = stone.cornerZ(i);
            top = Math.max(top, stone.cornerY(i));
        }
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
                if (far > reach) {
                    continue;
                }
                let wide = 0;
                for (let i = 0; i < corners.length; i += 3) {
                    const cx = spread[i], cz = spread[i + 2], along = far > 1 ? (cx * (px - x) + cz * (pz - z)) / far : Math.hypot(cx, cz);
                    wide = Math.max(wide, along);
                }
                if (far < wide) {
                    const high = y + top * ((1 - WEDGED) * Math.sqrt(1 - (far / wide) ** 2 * 0.75)) - GIVE, at = this.placeIn(px, pz);
                    if (!isAnew) {
                        this.raise(this.heaps, index, at, high);
                    }
                    if (this.fresh) {
                        this.raise(this.fresh, index, at, high);
                    }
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
        this.fresh = undefined;
        [...this.heaps.keys()].forEach((index) => this.clear(index));
    }
    private raise(heaps: Map<number, Float32Array>, index: number, at: number, high: number): void {
        let heap = heaps.get(index);
        if (!heap) {
            heap = (this.spare.pop() ?? new Float32Array(STEPS * STEPS)).fill(NOTHING);
            heaps.set(index, heap);
        }
        heap[at] = Math.max(heap[at], high);
    }
    private placeIn(x: number, z: number): number {
        return (Math.floor(x / STEP) & (STEPS - 1)) + (Math.floor(z / STEP) & (STEPS - 1)) * STEPS;
    }
}
