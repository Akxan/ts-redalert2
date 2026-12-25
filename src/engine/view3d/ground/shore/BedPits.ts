import * as THREE from 'three';
/** Holes that are known at the same time. */
export const MOST_PITS = 6;
/** Seconds until the waves have levelled a hole. */
const LEVELLED = 170;
/** World units: a hole of a small shell, and what every step of power adds. */
const LEAST_RADIUS = 34, WIDER = 21, MOST_POWER = 4;
/** Holes that shells have torn into the bottom close to a bank, where one can see them. They fill with water and mud at once. */
export class BedPits {
    /** x, z, radius, and what is left of it, 1 .. 0. The newest comes first. */
    readonly values = Array.from({ length: MOST_PITS }, () => new THREE.Vector4());
    dig(x: number, z: number, power: number): void {
        const pit = this.values.pop()!;
        pit.set(x, z, LEAST_RADIUS + WIDER * Math.min(MOST_POWER, Math.max(0, power)), 1);
        this.values.unshift(pit);
    }
    update(dt: number): void {
        const { values } = this;
        for (let i = 0; i < MOST_PITS; i++) {
            // The more newer ones there are the faster it goes, so that none is still seen when its place is taken.
            values[i].w = Math.max(0, values[i].w - dt * (1 + i * i * 0.6) / LEVELLED);
        }
    }
}
