import * as THREE from 'three';
import { ramp } from './BankTraits';
/** Rings of waves that are on their way at the same time. */
export const MOST_SURGES = 14;
/** World units per second that they run, like the ripples that are seen on the water. */
const PACE = 165;
/** World units after which a ring has lost two thirds of its height, and in which it rises. */
const REACH = 380, RISE = 70;
/** What nobody sees any more, in world units along the bank. */
const LEAST = 1.5;
/** Waves of ships and shells on their way to the bank, where they push the wash up. Known on the processor, as the land has no texture unit left for the ripples. */
export class Surges {
    /** x, z, radius, world units that it pushes the water up a flat bank. The first one without a height ends the list. */
    readonly values = Array.from({ length: MOST_SURGES }, () => new THREE.Vector4());
    private readonly heights = new Float32Array(MOST_SURGES);
    private count = 0;
    add(x: number, z: number, height: number): void {
        const { values, heights } = this;
        let at = this.count;
        if (at < MOST_SURGES) {
            this.count++;
        }
        else {
            // The one that is nearly gone makes room.
            at = 0;
            for (let i = 1; i < MOST_SURGES; i++) {
                at = values[i].z > RISE && values[i].w < values[at].w ? i : at;
            }
            if (values[at].w > height) {
                return;
            }
        }
        heights[at] = height;
        values[at].set(x, z, 0, Number.MIN_VALUE);
    }
    update(dt: number): void {
        const { values, heights } = this;
        for (let i = 0; i < this.count; i++) {
            const ring = values[i];
            ring.z += PACE * dt;
            ring.w = Math.max(0.001, heights[i] * Math.exp(-ring.z / REACH) * ramp(ring.z, 0, RISE));
            if (ring.z > RISE && ring.w < LEAST) {
                // The last one takes its place.
                const last = --this.count;
                ring.copy(values[last]);
                heights[i--] = heights[last];
                values[last].set(0, 0, 0, 0);
            }
        }
    }
}
