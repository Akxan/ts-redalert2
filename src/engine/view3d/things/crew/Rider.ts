import * as THREE from 'three';
import type { Figure } from '../../model/Figure';
import type { Pose } from '../../model/Pose';
import { findPersonScale } from '../proportions';
/** Parts that bend, in the order of the numbers of a `Posture`: three each. */
const JOINTS = ['chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'] as const;
type Joint = typeof JOINTS[number];
/**
 * Radians: `aside` away from the body, `turn` around the long axis of the body to its left, and `front` to the front for what hangs down.
 * The head and the chest stand up, they bend forward with less than 0.
 */
export type Posture = Partial<Record<Joint, readonly [front: number, aside?: number, turn?: number]>>;
const HANDS_AND_BAGS = /^(gear|weapon)/;
const LEGS = /^(thigh|shin|foot)/;
/** Units of the model from its feet to its belt, and to the top of a helmet. */
export const BELT = 55;
export const CROWN = 116;
export const HIPS = 50;
/** How fast a joint follows: share of the way per second. */
const EASE = 7;
const frameTurn = new THREE.Matrix4(), partTurn = new THREE.Quaternion(), ownTurn = new THREE.Quaternion(), spot = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
/** Somebody who rides on a thing: he moves with one of its parts, and goes over softly from one posture to the next. */
export class Rider {
    /** Where he is on the part, his feet, in units of the model he rides on. */
    readonly at = new THREE.Vector3();
    /** Radians around the vertical axis of the part. */
    yaw = 0;
    private readonly now = new Float32Array(JOINTS.length * 3);
    private readonly goal = new Float32Array(JOINTS.length * 3);
    private readonly frame: Float32Array;
    private readonly parts: number[];
    private readonly hidden: number[] = [];
    /** @param hasLegs Only of somebody who is not in a hatch @param hasPack Weapon and bag are with him */
    constructor(readonly figure: Figure, hasLegs: boolean, hasPack = false) {
        const { model, model: { def: { parts } } } = figure;
        figure.scale = findPersonScale(model);
        this.parts = JOINTS.map((name) => parts.findIndex((part) => part.name === name));
        parts.forEach(({ name }, i) => {
            if (!hasPack && HANDS_AND_BAGS.test(name) || !hasLegs && LEGS.test(name)) {
                this.hidden.push(i);
            }
        });
        this.frame = new Float32Array(3 + parts.length * 4);
    }
    get pose(): Pose {
        return this.figure.pose;
    }
    /** @param isAtOnce Without a way there: nobody has seen him before */
    hold(posture: Posture, isAtOnce = false): void {
        const { goal } = this;
        goal.fill(0);
        JOINTS.forEach((name, i) => {
            const joint = posture[name];
            if (joint) {
                goal[i * 3] = joint[0];
                goal[i * 3 + 1] = joint[1] ?? 0;
                goal[i * 3 + 2] = joint[2] ?? 0;
            }
        });
        if (isAtOnce) {
            this.now.set(goal);
        }
    }
    /** Bends one joint a little further than the posture says, until the next one. */
    bend(name: Joint, front: number, aside = 0, turn = 0): void {
        const at = JOINTS.indexOf(name) * 3;
        this.goal[at] = front;
        this.goal[at + 1] = aside;
        this.goal[at + 2] = turn;
    }
    /** Puts him where he is on the thing he rides on. @param part Number of the part that carries him */
    ride(host: Figure, part: number): void {
        const { figure, at } = this, { matrices: m } = host.pose, i = part * 12;
        frameTurn.set(m[i], m[i + 1], m[i + 2], 0, m[i + 4], m[i + 5], m[i + 6], 0, m[i + 8], m[i + 9], m[i + 10], 0, 0, 0, 0, 1);
        partTurn.setFromRotationMatrix(frameTurn);
        figure.turn.copy(host.turn).multiply(partTurn);
        host.pose.locate(part, [at.x, at.y, at.z], spot);
        figure.place.copy(spot.multiplyScalar(host.scale).applyQuaternion(host.turn)).add(host.place);
        figure.turn.multiply(ownTurn.setFromAxisAngle(UP, this.yaw));
        figure.isVisible = host.isVisible;
        figure.opacity = host.opacity;
        figure.wet = host.wet;
    }
    /** @param dt 0 leaves him as he is @param haste How much faster than usual */
    move(dt: number, haste = 1): void {
        const { now, goal, frame, pose, parts, hidden } = this, share = 1 - Math.exp(-dt * EASE * haste);
        for (let i = 0; i < now.length; i++) {
            now[i] += (goal[i] - now[i]) * share;
        }
        for (let i = 3; i < frame.length; i += 4) {
            frame[i] = frame[i + 1] = frame[i + 2] = 0;
            frame[i + 3] = 1;
        }
        for (let i = 0; i < parts.length; i++) {
            if (parts[i] >= 0) {
                // Those on the left bend away to the other side.
                write(frame, 3 + parts[i] * 4, now[i * 3], now[i * 3 + 1] * (JOINTS[i].endsWith('L') ? 1 : -1), now[i * 3 + 2]);
            }
        }
        pose.mix(frame as unknown as number[], 1);
        for (const part of hidden) {
            pose.show(part, false);
        }
        pose.compute();
    }
}
/** Turned around y, then z, then x as a quaternion. */
function write(target: Float32Array, at: number, front: number, aside: number, turn: number): void {
    const cy = Math.cos(turn / 2), sy = Math.sin(turn / 2), cz = Math.cos(front / 2), sz = Math.sin(front / 2), cx = Math.cos(aside / 2), sx = Math.sin(aside / 2);
    // (y * z) first, then x.
    const x = sy * sz, y = sy * cz, z = cy * sz, w = cy * cz;
    target[at] = w * sx + x * cx;
    target[at + 1] = y * cx + z * sx;
    target[at + 2] = z * cx - y * sx;
    target[at + 3] = w * cx - x * sx;
}
