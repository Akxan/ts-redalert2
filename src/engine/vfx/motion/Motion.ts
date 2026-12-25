import type * as THREE from "three";
import { PIXEL_RISE } from "../core/SpriteBatch";
import { viewFrame } from "../core/ViewFrame";
import type { MotionStage } from "./MotionStage";
import type { Shot } from "./Shot";
/** What moves one unit or building on top of the match. It only touches the drawn entity. */
export interface Motion {
    update(stage: MotionStage): void;
    /** Whether it stands still and an `update` would change nothing that one sees. Asked in every frame before it. */
    rests?(stage: MotionStage): boolean;
    /** @param heading Direction of the shot in radians, 0 is up and right on the screen */
    fire(shot: Shot, heading: number): void;
    /** Pushes it along the unit vector (x, z). `force` 1 = shell of a tank. */
    knock(x: number, z: number, force: number): void;
    flash?(heavy: boolean): void;
    /**
     * A hit throws the turret around and the whole hull up or down.
     * @param turn 1 = as far as the shell of a tank does, to the left
     * @param lift The same upwards
     */
    shake?(turn: number, lift: number): void;
    /**
     * Leans it for good, by radians to the front and to the right.
     * @param depth World units that a ship lies deeper in the water
     */
    list?(front: number, right: number, depth: number): void;
    /** Shows a soldier beside his place, by world units along x and z and upwards. */
    stand?(x: number, z: number, up: number): void;
    /** Puts everything back to where the match has it. */
    reset(): void;
    /**
     * The unit is gone, but its picture may stay for a while: a body in a crater, a ship that goes down.
     * @returns The part that is still moved
     */
    leave(): THREE.Object3D | undefined;
}
/** World units that show as one pixel to the right, and one pixel down along the ground. */
export const PIXEL_RIGHT = 128 / 30;
export const PIXEL_DOWN = 256 / 30;
/** Way along x and z towards the camera that shows like going down by 1. */
export const NEARER = PIXEL_DOWN / PIXEL_RISE;
/** World units that a unit is lowered before its health bar follows. */
const MARKS_STAY = 60;
/**
 * Moves a pose up or down. Down goes along the ground: it looks the same, but map tiles are pictures
 * that stand behind the ground, and a unit that really sinks would disappear in them. The ground of the 3D view is as deep as it looks.
 * @param rise World units
 * @param clearance How deep the low corners reach, to bring the unit that much nearer to the camera
 */
export function setHeight(position: THREE.Vector3, rise: number, clearance: number): void {
    if (viewFrame.isSolid) {
        position.y += rise;
        return;
    }
    const nearer = ((rise < 0 ? -rise : 0) + clearance) * NEARER;
    position.x += nearer;
    position.z += nearer;
    position.y += (rise > 0 ? rise : 0) + clearance;
}
/**
 * The health bar stays where the match has the unit, except in a deep crater: there it comes along.
 * @param always World units of the depth by which it always comes along
 */
export function lowerMarks(drawn: { pipOverlay?: { get3DObject(): THREE.Object3D | undefined } }, depth: number, always: number = 0): void {
    const marks = drawn.pipOverlay?.get3DObject();
    const y = -always - Math.max(0, depth - always - MARKS_STAY);
    if (marks && marks.position.y !== y) {
        marks.position.y = y;
        marks.updateMatrix();
    }
}
/** Whether its health bar came along into a crater. It is made anew now and then, and has to come along again. */
export function hasLowMarks({ poseObj }: { poseObj: THREE.Object3D }): boolean {
    return poseObj.position.y < -MARKS_STAY;
}
/** Rotation that leans the top of something towards (x, z), the length of this vector is the angle in radians. */
export function setLean(target: THREE.Quaternion, x: number, z: number): THREE.Quaternion {
    const angle = Math.sqrt(x * x + z * z);
    const share = angle > 1e-6 ? Math.sin(angle / 2) / angle : 0.5;
    return target.set(z * share, 0, -x * share, Math.cos(angle / 2));
}
/** Goes a share of the way to the target and arrives there when it is close. */
export function approach(value: number, target: number, share: number, close: number): number {
    const next = value + (target - value) * share;
    return Math.abs(target - next) < close ? target : next;
}
export function clearPose(pose: THREE.Object3D): void {
    pose.position.set(0, 0, 0);
    pose.quaternion.identity();
    pose.updateMatrix();
}
