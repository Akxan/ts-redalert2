import * as THREE from 'three';
import type { ModelDef } from '../model/ModelPack';
/** Cubes along the longest side of a thing. */
const CUBES = 13;
const SMALLEST = 5;
/** What the eye still sees of a thing where it is not any more. */
export interface AfterImage {
    readonly place: THREE.Vector3;
    readonly turn: THREE.Quaternion;
    /** 0..1, how many slices of it are left. */
    strength: number;
}
/**
 * A thing on its way through time: its model falls into cubes, from the outside in, and is put together from them again.
 * Belongs to whoever sets it, see `Figure.phase`.
 */
export class Phase {
    /** Share of the cubes that are gone: 0 = whole .. 1 = nothing left. */
    gone = 0;
    /** All 0..1: light in the seams of the rest, hoar frost on it, and glare of the cubes that leave next. */
    charge = 0;
    frost = 0;
    glare = 1;
    /** Two things of one kind do not fall apart alike. */
    readonly seed: number;
    /** Edge of a cube in the units of the model. */
    readonly cube: number;
    /** Middle and half the size of the model. */
    readonly core = new THREE.Vector3();
    readonly span = new THREE.Vector3();
    readonly images: AfterImage[] = [];
    constructor({ bounds: [x0, y0, z0, x1, y1, z1] }: ModelDef, seed: number) {
        this.seed = seed % 97 + 0.5;
        this.core.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        this.span.set((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2);
        this.cube = Math.max(SMALLEST, 2 * Math.max(this.span.x, this.span.y, this.span.z) / CUBES);
    }
    /** Nothing is left to see of it: its figure can do without. */
    get isOver(): boolean {
        return this.gone <= 0 && this.charge <= 0 && this.frost <= 0 && !this.images.length;
    }
}
