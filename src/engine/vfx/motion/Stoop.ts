import type * as THREE from "three";
import type { WeatherPose } from "../core/WeatherPose";
import { PIXEL_DOWN, PIXEL_RIGHT } from "./Motion";
/** How somebody holds himself on a slope. */
export interface Gait {
    /** Lean of his head towards (x, z), in radians. */
    readonly leanX: number;
    readonly leanZ: number;
    /** Share of his height by which his knees give way. */
    readonly duck: number;
    /** For a body that is long instead of tall: how much its picture rises to the right, per world unit along x. */
    readonly pitch: number;
}
export const UPRIGHT: Gait = { leanX: 0, leanZ: 0, duck: 0, pitch: 0 };
/** Radians, share of the height and slope between two pictures. Finer steps would let the pixels crawl. */
const LEAN_STEP = 0.045;
const DUCK_STEP = 0.05;
const PITCH_STEP = 0.12;
/** Share of a step that must be passed before the picture takes the next one. */
const STICKY = 0.65;
/** Nobody leans further, whatever slope and storm do together. */
export const MOST_LEAN = 0.62;
/** What the weather and the ground make of the flat picture of somebody: his feet move by whole pixels, his head goes over or down. */
export class Stoop {
    private leanX = 0;
    private leanZ = 0;
    private duck = 0;
    private pitch = 0;
    /** Pixels to the right and down along the ground. */
    private right = 0;
    private down = 0;
    get isUpright(): boolean {
        return this.leanX === 0 && this.leanZ === 0 && this.duck === 0 && this.pitch === 0 && this.right === 0 && this.down === 0;
    }
    /**
     * Returns whether the picture has to change.
     * @param swing Radians he leans to the left on the screen on top of it
     */
    follow({ leanX, leanZ, duck, wayX, wayZ }: Readonly<WeatherPose>, swing: number, gait = UPRIGHT): boolean {
        const { leanX: oldX, leanZ: oldZ, duck: oldDuck, pitch: oldPitch, right, down } = this;
        this.leanX = takeStep(oldX, limit(leanX - swing + gait.leanX), LEAN_STEP);
        this.leanZ = takeStep(oldZ, limit(leanZ + swing + gait.leanZ), LEAN_STEP);
        this.duck = takeStep(oldDuck, duck + gait.duck, DUCK_STEP);
        this.pitch = takeStep(oldPitch, gait.pitch, PITCH_STEP);
        this.right = takeStep(right, (wayX - wayZ) / (2 * PIXEL_RIGHT), 1);
        this.down = takeStep(down, (wayX + wayZ) / (2 * PIXEL_DOWN), 1);
        return this.leanX !== oldX || this.leanZ !== oldZ || this.duck !== oldDuck || this.pitch !== oldPitch || this.right !== right || this.down !== down;
    }
    /**
     * Moves and bends something that belongs to him.
     * @param feet Height of his feet inside of it, in world units
     */
    apply({ position, matrix: { elements } }: THREE.Object3D, feet: number): void {
        const { leanX, leanZ, duck, pitch, right, down } = this;
        position.x += right * PIXEL_RIGHT + down * PIXEL_DOWN;
        position.z += down * PIXEL_DOWN - right * PIXEL_RIGHT;
        elements[1] = pitch;
        elements[4] = leanX;
        elements[5] = 1 - duck;
        elements[6] = leanZ;
        elements[9] = -pitch;
        elements[12] = position.x - leanX * feet;
        elements[13] = position.y + duck * feet;
        elements[14] = position.z - leanZ * feet;
    }
}
function limit(lean: number): number {
    return Math.min(MOST_LEAN, Math.max(-MOST_LEAN, lean));
}
function takeStep(shown: number, wanted: number, step: number): number {
    return Math.abs(wanted - shown) > step * STICKY ? Math.round(wanted / step) * step : shown;
}
