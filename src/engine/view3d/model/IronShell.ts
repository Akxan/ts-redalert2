import * as THREE from 'three';
/** A plate may be so many edges of a plate later or earlier than its place in the row, see `closedBy` in the shader. */
const LAG = 1.1;
/** The light of the edges never goes out as long as there is a shell. */
const LEAST_SEAMS = 0.2;
/** It has risen no further than this when it has no plates, see `BARE` in the shader. */
const NO_PLATES = -10000;
/** Iron that covers a figure plate by plate. Belongs to whoever puts it on, see `Figure.iron`. */
export class IronShell {
    /** Height in the model up to which it has closed. */
    rise = 0;
    /** Share of the plates that have come off again. */
    shed = 0;
    /**
     * Height in the model up to which something is left of a figure that is iron through and through, and rusts away from its
     * upper end down. Undefined for a shell, which has the thing itself below it.
     */
    left?: number;
    /** Light of its seams and edges, 0..1, and how pale it is, 0 = dark red. */
    light = 0;
    pale = 0;
    /**
     * Where it was hit last, seen from the origin of the figure, and the share of its way that the wave has run. 1 = none.
     * Without plates: the middle of the ball in the coils, in the model, and how hot it is, 0..1.
     */
    readonly hit = new THREE.Vector3();
    wave = 1;
    /**
     * @param low Lowest and highest point of the model
     * @param plate Edge of a plate in world units
     */
    constructor(readonly low: number, readonly high: number, readonly plate: number) { }
    /** @param share Of the figure that iron covers, 0..1 */
    close(share: number): void {
        const { low, high, plate } = this, late = LAG * plate;
        this.rise = low - late - plate + (high - low + 2 * late + 5.5 * plate) * share;
    }
    /** No plates, only the edges of the thing glow and a ball in it: for a building that is full of the same force. */
    bare(light: number, heat: number): void {
        this.rise = NO_PLATES;
        this.light = light;
        this.wave = heat;
    }
    /** Has every plate closed and cooled down? */
    get isClosed(): boolean {
        return this.shed <= 0 && this.rise > this.high + LAG * this.plate;
    }
    write(values: Float32Array, at: number): void {
        const { hit, light, left, rise } = this, least = left === undefined && rise > NO_PLATES ? LEAST_SEAMS : 0;
        values[at] = rise;
        values[at + 1] = left === undefined ? this.shed : -1000 - left;
        values[at + 2] = least + (1 - least) * light;
        values[at + 3] = Math.floor(this.plate) + Math.min(0.98, this.pale);
        values[at + 4] = hit.x;
        values[at + 5] = hit.y;
        values[at + 6] = hit.z;
        values[at + 7] = this.wave;
    }
}
