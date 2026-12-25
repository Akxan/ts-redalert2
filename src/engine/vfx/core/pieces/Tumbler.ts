import * as THREE from "three";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import type { PieceShape, Side } from "./PieceShape";
/** Points this close to the ground, as a share of the radius, touch it too: what comes down flat does not begin to spin. */
const TOUCH = 0.06;
/** Radians per second at most. Faster ones look like flicker. */
const MAX_SPIN = 26;
/** A wheel falls over below this speed in world units per second. */
const WHEEL_SPEED = 60;
/** The axis may point this far out of the ground while a thing rolls. */
const ROLLING = 0.45;
/** It lies when its side is this close to the ground, in radians. */
const LYING = 0.012;
/** Share of its spin that a piece loses per second while it lies on an edge, and how fast the ground brakes the turn of one that slides. */
const EDGE_DRAG = 6;
const SKID_DRAG = 1.4;
const r = new THREE.Vector3(), speed = new THREE.Vector3(), push = new THREE.Vector3(), twist = new THREE.Vector3(), axis = new THREE.Vector3();
const down = new THREE.Vector3(), step = new THREE.Quaternion(), back = new THREE.Quaternion(), own = new THREE.Vector3();
/** How a rigid piece is turned and how it turns on: in the air, when it hits the ground, and while it comes to rest on one of its sides. */
export class Tumbler {
    readonly turn = new THREE.Quaternion();
    /** Radians per second around the axes of the world. */
    readonly spin = new THREE.Vector3();
    /** From the centre to the middle of what touches the ground, filled in by `reach`. */
    readonly foot = new THREE.Vector3();
    /** Does it lie on one of its sides? */
    isLying = false;
    /** It does, and it has stopped turning too. On the same ground there is nothing left to do for `lean`. */
    isFlat = false;
    readonly radius: number;
    /** @param scale World units per unit of the model */
    constructor(readonly shape: PieceShape, readonly scale = 1) {
        this.radius = shape.radius * scale;
    }
    /** Distance from the centre to a plane with the normal `n` below it that it just touches. */
    measure(n: Readonly<THREE.Vector3>): number {
        const { support } = this.shape;
        // In its own frame the plane is what turns.
        const { x, y, z } = down.copy(n).negate().applyQuaternion(back.copy(this.turn).conjugate());
        let far = -Infinity;
        for (let i = 0; i < support.length; i += 3) {
            const way = support[i] * x + support[i + 1] * y + support[i + 2] * z;
            if (way > far) {
                far = way;
            }
        }
        return far * this.scale;
    }
    /** The same, and finds the foot on which it stands there. */
    reach(n: Readonly<THREE.Vector3>): number {
        const { support, radius } = this.shape, { foot } = this, distance = this.measure(n), far = distance / this.scale;
        let count = 0;
        foot.set(0, 0, 0);
        for (let i = 0; i < support.length; i += 3) {
            if (support[i] * down.x + support[i + 1] * down.y + support[i + 2] * down.z > far - TOUCH * radius) {
                foot.x += support[i];
                foot.y += support[i + 1];
                foot.z += support[i + 2];
                count++;
            }
        }
        foot.multiplyScalar(this.scale / Math.max(1, count)).applyQuaternion(this.turn);
        return distance;
    }
    fall(dt: number): void {
        const { spin } = this, fast = spin.length();
        if (fast > MAX_SPIN) {
            spin.multiplyScalar(MAX_SPIN / fast);
        }
        this.rotate(spin, Math.min(fast, MAX_SPIN) * dt);
        this.isLying = this.isFlat = false;
    }
    /**
     * Hits the ground with its foot. Changes the velocity and its spin like a push there does.
     * @param n Of the ground
     * @param bounce Share of the speed towards the ground that comes back
     * @param friction 0 = ice, 1 = rubber
     * @returns Speed towards the ground before
     */
    strike(velocity: THREE.Vector3, n: Readonly<THREE.Vector3>, bounce: number, friction: number): number {
        const { spin, foot } = this;
        speed.crossVectors(spin, foot).add(velocity);
        const towards = -speed.dot(n);
        if (towards <= 0) {
            return 0;
        }
        const force = ((1 + bounce) * towards) / this.getYield(n);
        push.copy(n).multiplyScalar(force);
        // What is left of the speed runs along the ground, and friction holds against it as far as it is pressed on.
        axis.copy(speed).addScaledVector(n, towards);
        const along = axis.length();
        if (along > 1e-3) {
            axis.divideScalar(along);
            push.addScaledVector(axis, -Math.min(friction * force, along / this.getYield(axis)));
        }
        velocity.add(push);
        spin.add(this.resist(r.crossVectors(foot, push)));
        return towards;
    }
    /**
     * Tips over onto the side that is closest to the ground, and turns on around itself while it slides.
     * @param centre Moves with it, because the foot stays where it is
     * @param friction 0 = ice, 1 = rubber
     * @returns Speed with which its side hits the ground, 0 as long as it tips or if it lies already
     */
    lean(dt: number, n: Readonly<THREE.Vector3>, centre: THREE.Vector3, friction: number): number {
        const { spin } = this, side = this.findSide(n);
        own.copy(side.down).applyQuaternion(this.turn);
        down.copy(n).negate();
        const angle = own.angleTo(down);
        let yaw = spin.dot(n);
        yaw = Math.sign(yaw) * Math.max(0, Math.abs(yaw) - ((friction * GRAVITY * SKID_DRAG) / this.radius) * dt);
        if (angle < LYING) {
            this.isLying = true;
            spin.copy(n).multiplyScalar(yaw);
            this.rotate(spin, Math.abs(yaw) * dt);
            this.isFlat = !yaw;
            return 0;
        }
        this.isLying = this.isFlat = false;
        axis.crossVectors(own, down);
        if (axis.lengthSq() < 1e-8) {
            axis.set(1, 0, 0);
        }
        axis.normalize();
        const rate = spin.dot(axis) * Math.exp(-EDGE_DRAG * dt) + (GRAVITY / this.radius) * (0.3 + Math.sin(angle)) * dt;
        const way = Math.min(angle, rate * dt);
        this.reach(n);
        r.copy(this.foot);
        this.rotate(axis, way);
        centre.add(r).sub(r.applyQuaternion(step));
        spin.copy(axis).multiplyScalar(way < angle ? rate : 0).addScaledVector(n, yaw);
        this.rotate(n, yaw * dt);
        return way < angle ? 0 : rate * this.radius * 0.5;
    }
    /** Can it roll the way it stands now? */
    canRoll(n: Readonly<THREE.Vector3>, velocity: Readonly<THREE.Vector3>): boolean {
        const { roll } = this.shape;
        return !!roll && Math.abs(axis.copy(roll.axis).applyQuaternion(this.turn).dot(n)) < ROLLING && (!roll.isWheel || velocity.length() > WHEEL_SPEED);
    }
    /**
     * Rolls on around its axis. What moves along the axis is held back by friction.
     * @param velocity Along the ground
     * @param drag Share of its weight with which the ground holds back what rolls
     */
    roll(dt: number, n: Readonly<THREE.Vector3>, velocity: THREE.Vector3, friction: number, drag: number): void {
        const roll = this.shape.roll!;
        axis.copy(roll.axis).applyQuaternion(this.turn);
        own.copy(axis).addScaledVector(n, -axis.dot(n)).normalize();
        twist.crossVectors(axis, own);
        const angle = axis.angleTo(own);
        if (angle > 1e-4) {
            this.rotate(twist, Math.min(angle, 7 * dt));
        }
        const aside = velocity.dot(own), kept = Math.sign(aside) * Math.max(0, Math.abs(aside) - friction * GRAVITY * dt);
        velocity.addScaledVector(own, kept - aside);
        const fast = velocity.length();
        if (fast > 1e-3) {
            velocity.multiplyScalar(Math.max(0, fast - drag * GRAVITY * dt) / fast);
        }
        const around = push.crossVectors(n, velocity).dot(own) / (roll.radius * this.scale);
        this.spin.copy(own).multiplyScalar(around);
        this.rotate(this.spin, Math.abs(around) * dt);
        // It lies on its round side, whatever strip of it that is.
        this.isLying = true;
        this.isFlat = false;
    }
    /** Lies on one of its sides, turned around by an angle. */
    lay(side: Side, angle: number, n: Readonly<THREE.Vector3>): void {
        this.turn.setFromUnitVectors(own.copy(side.down), down.copy(n).negate());
        this.rotate(n, angle);
        this.spin.set(0, 0, 0);
        this.isLying = true;
    }
    /**
     * Swims: its flat side goes down slowly.
     * @param n Of the water
     * @param rate Radians per second
     */
    float(dt: number, n: Readonly<THREE.Vector3>, rate: number): void {
        own.copy(this.findSide(n).down).applyQuaternion(this.turn);
        down.copy(n).negate();
        const angle = own.angleTo(down);
        axis.crossVectors(own, down);
        this.rotate(axis, Math.min(angle, rate * angle * dt));
        this.isLying = angle < 0.3;
    }
    /** Turns with the ground below it from one slope to another. */
    follow(from: Readonly<THREE.Vector3>, to: Readonly<THREE.Vector3>): void {
        this.turn.premultiply(step.setFromUnitVectors(from as THREE.Vector3, to as THREE.Vector3)).normalize();
    }
    /** Turns around an axis of any length by an angle. */
    rotate(around: Readonly<THREE.Vector3>, angle: number): void {
        const length = around.length();
        if (length < 1e-6 || !angle) {
            step.identity();
            return;
        }
        const half = Math.sin(angle / 2) / length;
        step.set(around.x * half, around.y * half, around.z * half, Math.cos(angle / 2));
        this.turn.premultiply(step).normalize();
    }
    /** The side that is closest to the ground. */
    private findSide(n: Readonly<THREE.Vector3>): Side {
        const { sides } = this.shape;
        down.copy(n).negate().applyQuaternion(back.copy(this.turn).conjugate());
        let best = sides[0], most = -Infinity;
        for (const side of sides) {
            const facing = side.down.dot(down);
            if (facing > most) {
                most = facing;
                best = side;
            }
        }
        return best;
    }
    /** How fast the foot gives way to a push of 1 along a direction. */
    private getYield(direction: Readonly<THREE.Vector3>): number {
        twist.crossVectors(this.foot, direction as THREE.Vector3);
        this.resist(r.copy(twist));
        return 1 + r.dot(twist);
    }
    /** Change of the spin by a twist that is given in the world. */
    private resist(moment: THREE.Vector3): THREE.Vector3 {
        const { inertia } = this.shape, { scale, turn } = this;
        moment.applyQuaternion(back.copy(turn).conjugate()).divideScalar(scale * scale);
        return moment.set(moment.x / inertia.x, moment.y / inertia.y, moment.z / inertia.z).applyQuaternion(turn);
    }
}
