import * as THREE from 'three';
import { Coords } from '@/game/Coords';
interface Point {
    x: number;
    y: number;
}
/** World units per pixel of the map, measured on the plane of the screen. */
export const PIXEL_IN_WORLD = Coords.ISO_WORLD_SCALE * Math.SQRT1_2;
/** Rise in world units that moves something one pixel up in the classic view. */
export const PIXEL_RISE = PIXEL_IN_WORLD / Math.cos(Coords.ISO_CAMERA_ALPHA);
export const CLASSIC_PITCH = Coords.ISO_CAMERA_ALPHA;
export const LOWEST_PITCH = THREE.MathUtils.degToRad(18);
export const HIGHEST_PITCH = THREE.MathUtils.degToRad(72);
/** Pixels of the classic view per world unit along x and z. */
const ACROSS = Coords.ISO_TILE_SIZE / Coords.LEPTONS_PER_TILE;
const FULL_TURN = Math.PI * 2;
/** Time in which about two thirds of a turn are done, in milliseconds. */
const EASING = 55;
const LONGEST_FRAME = 100;
const ARRIVED = 0.0004;
const euler = new THREE.Euler(0, 0, 0, 'YXZ');
const FROM_CLASSIC = new THREE.Quaternion().setFromEuler(new THREE.Euler(-CLASSIC_PITCH, Coords.ISO_CAMERA_BETA, 0, 'YXZ')).invert();
/**
 * Where the camera looks from. The pan of the view keeps the meaning it has always had: pixels of the classic
 * view, counted from the origin of the world. It names a place on the ground, and the camera turns around that place.
 */
export class ViewRig {
    /** Turn around the vertical axis in radians, 0 is the classic view. Grows when the camera walks counter-clockwise around its goal, seen from above. */
    yaw = 0;
    /** Angle between the line of sight and flat ground. */
    pitch = CLASSIC_PITCH;
    /** Height of the ground in the middle of the view. Makes no difference in the classic view. */
    focusHeight = 0;
    /** Axes of the screen in the world. */
    readonly right = new THREE.Vector3();
    readonly up = new THREE.Vector3();
    /** From the ground to the viewer. */
    readonly back = new THREE.Vector3();
    /** Turns what was made to face the viewer of the classic view, so that it faces the viewer of this one. */
    readonly facing = new THREE.Quaternion();
    /** Goes up with every change of the direction. */
    version = 0;
    private targetYaw = 0;
    private targetPitch = CLASSIC_PITCH;
    private lastTime?: number;
    constructor() {
        this.refresh();
    }
    get isClassic(): boolean {
        return this.yaw === 0 && this.pitch === CLASSIC_PITCH;
    }
    get isTurning(): boolean {
        return this.yaw !== this.targetYaw || this.pitch !== this.targetPitch;
    }
    /** Turns smoothly by so many radians. */
    turnBy(yaw: number, pitch: number): void {
        this.targetYaw += yaw;
        this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + pitch, LOWEST_PITCH, HIGHEST_PITCH);
    }
    /** Turns back to the classic view the short way round. */
    reset(): void {
        this.targetYaw = Math.round(this.targetYaw / FULL_TURN) * FULL_TURN;
        this.targetPitch = CLASSIC_PITCH;
    }
    /** The point of the ground in the middle of the view is the one the camera turns around. The picture stays the same. */
    focusOn({ x, y, z }: THREE.Vector3): Point {
        this.focusHeight = y;
        return this.worldToPan(x, y, z);
    }
    /** Jumps to a direction. */
    look(yaw: number, pitch: number = CLASSIC_PITCH): void {
        this.yaw = this.targetYaw = yaw;
        this.pitch = this.targetPitch = THREE.MathUtils.clamp(pitch, LOWEST_PITCH, HIGHEST_PITCH);
        this.refresh();
    }
    /**
     * @param time Milliseconds
     * @returns True if the direction has changed
     */
    update(time: number): boolean {
        const elapsed = Math.min(LONGEST_FRAME, Math.max(0, time - (this.lastTime ?? time)));
        this.lastTime = time;
        if (!this.isTurning) {
            return false;
        }
        const step = 1 - Math.exp(-elapsed / EASING);
        this.yaw = approach(this.yaw, this.targetYaw, step);
        this.pitch = approach(this.pitch, this.targetPitch, step);
        if (!this.isTurning) {
            // Whole turns do not add up, so that the classic view is exactly the classic view again.
            this.yaw = this.targetYaw = this.yaw - Math.round(this.yaw / FULL_TURN) * FULL_TURN;
            if (Math.abs(this.yaw) < ARRIVED) {
                this.yaw = this.targetYaw = 0;
            }
        }
        this.refresh();
        return true;
    }
    /** The place on the ground that a pan names. */
    panToWorld(pan: Point, target: THREE.Vector3): THREE.Vector3 {
        const across = pan.x / ACROSS;
        const down = (pan.y + this.focusHeight / PIXEL_RISE) * 2 / ACROSS;
        return target.set((down + across) / 2, this.focusHeight, (down - across) / 2);
    }
    worldToPan(x: number, y: number, z: number): Point {
        return { x: (x - z) * ACROSS, y: (x + z) * ACROSS / 2 - y / PIXEL_RISE };
    }
    /** Turns a way on the screen into the change of the pan that moves the view by it. Pixels of the map, y down. */
    screenToPan(dx: number, dy: number): Point {
        if (this.isClassic) {
            return { x: dx, y: dy };
        }
        const turn = Coords.ISO_CAMERA_BETA + this.yaw;
        const sin = Math.sin(turn), cos = Math.cos(turn);
        const along = dx * PIXEL_IN_WORLD, towards = dy * PIXEL_IN_WORLD / Math.sin(this.pitch);
        const x = cos * along + sin * towards, z = -sin * along + cos * towards;
        return { x: (x - z) * ACROSS, y: (x + z) * ACROSS / 2 };
    }
    /** The other way round: how far a change of the pan moves the view across the screen. */
    panToScreen(x: number, y: number): Point {
        if (this.isClassic) {
            return { x, y };
        }
        const turn = Coords.ISO_CAMERA_BETA + this.yaw;
        const sin = Math.sin(turn), cos = Math.cos(turn);
        const wayX = (2 * y + x) / (2 * ACROSS), wayZ = (2 * y - x) / (2 * ACROSS);
        return { x: (cos * wayX - sin * wayZ) / PIXEL_IN_WORLD, y: (sin * wayX + cos * wayZ) * Math.sin(this.pitch) / PIXEL_IN_WORLD };
    }
    private refresh(): void {
        const turn = Coords.ISO_CAMERA_BETA + this.yaw;
        const sin = Math.sin(turn), cos = Math.cos(turn), rise = Math.sin(this.pitch), run = Math.cos(this.pitch);
        this.right.set(cos, 0, -sin);
        this.up.set(-sin * rise, run, -cos * rise);
        this.back.set(sin * run, rise, cos * run);
        if (this.isClassic) {
            this.facing.identity();
        }
        else {
            this.facing.setFromEuler(euler.set(-this.pitch, turn, 0)).multiply(FROM_CLASSIC);
        }
        this.version++;
    }
}
function approach(from: number, to: number, step: number): number {
    const next = from + (to - from) * step;
    return Math.abs(next - to) < ARRIVED ? to : next;
}
