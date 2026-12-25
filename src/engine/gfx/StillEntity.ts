import type * as THREE from 'three';
import type { BatchedMesh } from './batch/BatchedMesh';
const HIDDEN = -1;
/**
 * What a walk through the parts of an entity has found. As long as nobody touches one of them the next walk would find the same: most units of a
 * long match stand somewhere and wait, and it is much quicker to see that nothing has changed than to walk.
 */
export class StillEntity {
    /** Parts that a batch draws, and those that Three.js has to draw itself. */
    readonly batched: BatchedMesh[] = [];
    readonly loose: THREE.Object3D[] = [];
    private readonly parts: THREE.Object3D[] = [];
    private readonly parents: (THREE.Object3D | null)[] = [];
    /** How many children each part has, `HIDDEN` for one that is not seen: what hangs on it does not matter. */
    private readonly counts: number[] = [];
    constructor(entity: THREE.Object3D) {
        this.add(entity);
    }
    /** Whether all of it is as it was. */
    holds(): boolean {
        const { parts, parents, counts } = this;
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i], count = counts[i];
            if (part.parent !== parents[i] ||
                (count === HIDDEN ? part.visible : !part.visible || part.matrixWorldNeedsUpdate || part.children.length !== count)) {
                return false;
            }
        }
        return true;
    }
    private add(part: THREE.Object3D): void {
        const { children, visible } = part;
        this.parts.push(part);
        this.parents.push(part.parent);
        this.counts.push(visible ? children.length : HIDDEN);
        if (!visible) {
            return;
        }
        if (part.type !== 'Object3D' && part.type !== 'Group') {
            if ((part as BatchedMesh).isBatchedMesh) {
                this.batched.push(part as BatchedMesh);
            }
            else {
                this.loose.push(part);
            }
        }
        for (let i = 0; i < children.length; i++) {
            this.add(children[i]);
        }
    }
}
