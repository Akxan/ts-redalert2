import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import type { CutTree } from "../skin/cutTree";
/** Radians from upright: it has just lost its hold, and it lies as flat as its picture can. */
const START = 0.04;
export const LYING = 1.47;
/** Slower than this, in radians per second, it stays where it is. */
const QUIET = 0.12;
/** Seconds of one step in which the fall is worked out in advance, and after which nothing falls any more. */
const STEP = 1 / 60;
const LONGEST = 6;
/** The branches below a lying trunk are pressed down to this share of the crown. */
const PRESSED = 0.38;
/** The trunk slides off its stump between these angles, and comes to lie so many of its radii beside it. */
const SLIPS: readonly [number, number] = [0.65, 1.3];
const BESIDE = 2.4;
/** A trunk tips over around its break: slowly at first, then faster and faster. */
export class Toppling {
    lean = START;
    /** It has hit the ground. */
    hasLanded = false;
    /** And does not move any more. */
    isAtRest = false;
    /**
     * @param length In world units
     * @param speed Radians per second of the push
     * @param lying Angle at which it meets the ground
     * @param spring Share of its speed with which the crown throws it back
     */
    constructor(private readonly length: number, private speed: number, private readonly lying = LYING, private readonly spring = 0) { }
    /** Until it hits the ground. */
    get secondsLeft(): number {
        let { lean, speed } = this, seconds = 0;
        while (lean < this.lying && seconds < LONGEST) {
            speed += ((1.5 * GRAVITY) / this.length) * Math.sin(lean) * STEP;
            lean += speed * STEP;
            seconds += STEP;
        }
        return seconds;
    }
    /** @returns True in the moment in which it hits the ground */
    update(dt: number): boolean {
        if (this.isAtRest) {
            return false;
        }
        this.speed += ((1.5 * GRAVITY) / this.length) * Math.sin(this.lean) * dt;
        this.lean += this.speed * dt;
        if (this.lean < this.lying) {
            return false;
        }
        const isFirst = !this.hasLanded;
        this.lean = this.lying;
        this.hasLanded = true;
        this.speed *= -this.spring;
        this.isAtRest = this.speed > -QUIET;
        return isFirst;
    }
}
const tip = new THREE.Quaternion(), axis = new THREE.Vector3(), arm = new THREE.Vector3();
/**
 * Where the origin of a tree is that tips over, and how it is turned.
 * @param dirX, dirZ Unit vector along the ground, the way it falls
 */
export function tipOver({ place, turn }: Figure, { breaksAt, radius }: CutTree, scale: number, dirX: number, dirZ: number, lean: number,
    toPlace: THREE.Vector3, toTurn: THREE.Quaternion): void {
    const high = breaksAt * scale, wide = radius * scale;
    const slipped = THREE.MathUtils.smoothstep(lean, ...SLIPS), along = wide * (1 + BESIDE * slipped);
    tip.setFromAxisAngle(axis.set(dirZ, 0, -dirX), lean);
    // It hangs on the edge of the stump on this side.
    arm.set(-dirX * wide, -high, -dirZ * wide).applyQuaternion(tip);
    toPlace.set(place.x + dirX * along + arm.x, place.y + high * (1 - slipped) + arm.y, place.z + dirZ * along + arm.z);
    toTurn.copy(tip).multiply(turn);
}
/**
 * Angle from upright at which a tree comes to rest on its crown.
 * @param slope Of the ground in the direction in which it falls, upwards
 */
export function findRest({ breaksAt, radius, crown }: CutTree, slope: number): number {
    const reach = Math.max(1, crown.height - breaksAt);
    return Math.PI / 2 - Math.atan(slope) - Math.atan(Math.max(0, crown.radius * PRESSED - radius) / reach);
}
