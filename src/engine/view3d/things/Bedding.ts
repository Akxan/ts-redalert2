import * as THREE from 'three';
import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import { hash } from './hash';
const UP = new THREE.Vector3(0, 1, 0);
/** Seconds until something looks for new craters below it, times a number of its own. */
const LOOK_SECONDS = 0.35;
/** The ground below something that never moves on its own: shells dig it away. */
export class Bedding {
    /** How far it has gone down, never above 0. */
    level = 0;
    /** Turns something that lies flat so that it leans with the ground. */
    readonly lean = new THREE.Quaternion();
    private wait = 0;
    private readonly pause: number;
    private readonly normal = new THREE.Vector3();
    /**
     * @param x Middle of the thing in the world
     * @param reach World units from there to the places that tell how the ground leans, 0 for what stands upright
     */
    constructor(private readonly terrain: Pick<TerrainSurface, 'reliefAt'>, private readonly x: number, private readonly z: number, private readonly reach = 0) {
        this.pause = LOOK_SECONDS * (0.7 + 0.6 * hash(x, z));
    }
    /** Seconds until it looks again. */
    get rest(): number {
        return this.wait;
    }
    /** @returns Whether the thing has to be put down again */
    look(dt: number): boolean {
        this.wait -= dt;
        if (this.wait > 0) {
            return false;
        }
        this.wait = this.pause;
        const { x, z, reach, normal } = this, before = this.level, { x: leanX, z: leanZ } = normal;
        this.level = this.levelAt(x, z);
        if (reach > 0) {
            const left = this.levelAt(x - reach, z), right = this.levelAt(x + reach, z);
            const back = this.levelAt(x, z - reach), front = this.levelAt(x, z + reach);
            // Earth may cover a part of it, but nothing hovers over the wall of a crater.
            this.level = Math.min(this.level, (left + right) / 2, (back + front) / 2);
            normal.set((left - right) / (2 * reach), 1, (back - front) / (2 * reach)).normalize();
        }
        if (this.level === before && normal.x === leanX && normal.z === leanZ) {
            return false;
        }
        this.lean.setFromUnitVectors(UP, normal);
        return true;
    }
    private levelAt(x: number, z: number): number {
        return Math.min(0, this.terrain.reliefAt(x, z));
    }
}
/**
 * @param covered World units of somebody that a pool may cover
 * @returns Where he stands in a crater, compared to the map: on its bottom, unless the water is too deep for him
 */
export function wadeAt(terrain: Pick<TerrainSurface, 'reliefAt' | 'waterAt'>, x: number, z: number, covered: number): number {
    const relief = terrain.reliefAt(x, z);
    return Math.min(0, relief + Math.max(0, terrain.waterAt(x, z) - covered));
}
