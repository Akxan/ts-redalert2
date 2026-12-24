import { GRAVITY, PACE } from "@/engine/view3d/things/proportions";
import { rotateBy, straighten, type Rotation } from "./rotation";
const MAX_STEP = 1 / 50;
const MAX_STEPS = 6;
/** Slower impacts do not bounce. */
const BOUNCE_SPEED = 130 * PACE;
/**
 * It lies still when it has not gone farther or turned more than this for some time: world units and radians.
 * Its speed says little, because every contact pushes the other corners a little.
 */
const CALM_WAY = 6;
const CALM_TURN = 0.05;
const CALM_SECONDS = 0.3;
/** Nothing moves for longer, however badly it lies. */
const MAX_SECONDS = 16;
/** Height differences between neighbouring places that count as ground, higher ones are walls. */
const STEP_HEIGHT = 130;
/** Rounds in which the corners on the ground are pushed until none of them moves down any more. */
const PASSES = 3;
/** x, y, z from the centre of the points that touch the ground right now. */
const contacts: number[] = [];
export type FloorAt = (x: number, y: number, z: number) => number;
export interface Motion {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    /** Radians per second around the axes of the world. */
    wx: number;
    wy: number;
    wz: number;
}
/** What the ground and the weight of a thing have to do with, in its own space and in world units. */
export interface Shape {
    /** x, y, z of the points that touch the ground. */
    support: Float32Array;
    /** Resistance against turning around each axis, per unit of mass. */
    inertia: readonly [number, number, number];
    radius: number;
}
/** Moves something heavy that is touched by the ground in a few points: it falls, tips over, slides, rolls and comes to rest. */
export class RigidBody implements Motion {
    x = 0;
    y = 0;
    z = 0;
    vx = 0;
    vy = 0;
    vz = 0;
    wx = 0;
    wy = 0;
    wz = 0;
    friction = 0.55;
    bounce = 0.25;
    /** Share of the air that carries it, 0 = a stone, 1 = a sheet that sails down. */
    flutter = 0;
    /** Share of its weight that nothing carries, 1 = falls freely. */
    weight = 1;
    isAsleep = false;
    /** Speed of the hardest contact since the last call of `move`, downwards. */
    impact = 0;
    /** Whether anything touched the ground during the last step. */
    isOnGround = false;
    private calm = 0;
    private age = 0;
    /** Where it was when it became calm: its rotation and its place. */
    private calmPose = new Float32Array(12);
    constructor(private shape: Shape, readonly rotation: Rotation) { }
    /** Distance from its centre to its farthest point. */
    get radius(): number {
        return this.shape.radius;
    }
    /** The points it can lie on, in its own space. */
    get support(): Float32Array {
        return this.shape.support;
    }
    /** Height of its lowest point above its centre, below 0. */
    get bottom(): number {
        const { shape: { support }, rotation: r } = this;
        let bottom = 0;
        for (let i = 0; i < support.length; i += 3) {
            bottom = Math.min(bottom, r[3] * support[i] + r[4] * support[i + 1] + r[5] * support[i + 2]);
        }
        return bottom;
    }
    /** Something came off. */
    reshape(shape: Shape): void {
        this.shape = shape;
    }
    /** Something else pushes it, so it moves again. */
    wake(): void {
        this.isAsleep = false;
        this.calm = 0;
        this.age = 0;
    }
    move(dt: number, floorAt: FloorAt): void {
        this.impact = 0;
        if (this.isAsleep) {
            return;
        }
        const steps = Math.min(MAX_STEPS, Math.ceil(dt / MAX_STEP));
        for (let i = 0; i < steps && !this.isAsleep; i++) {
            this.step(dt / steps, floorAt);
        }
        straighten(this.rotation);
    }
    private step(dt: number, floorAt: FloorAt): void {
        this.vy -= GRAVITY * this.weight * dt;
        if (this.flutter) {
            this.sail(dt);
        }
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.z += this.vz * dt;
        rotateBy(this.rotation, this.wx * dt, this.wy * dt, this.wz * dt);
        this.isOnGround = false;
        const floor = floorAt(this.x, this.y, this.z);
        if (this.y - this.radius < floor + STEP_HEIGHT) {
            this.meetGround(dt, floor, floorAt);
        }
        this.age += dt;
        this.calm = this.hasStayed() ? this.calm + dt : 0;
        if (this.isOnGround && (this.calm > CALM_SECONDS || this.age > MAX_SECONDS)) {
            this.isAsleep = true;
            this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0;
        }
    }
    /** Whether it still lies as it did when it became calm. Otherwise it starts from where it is now. */
    private hasStayed(): boolean {
        const { calmPose, rotation, x, y, z } = this;
        const hasStayed = Math.hypot(x - calmPose[9], y - calmPose[10], z - calmPose[11]) < CALM_WAY &&
            rotation.every((value, i) => Math.abs(value - calmPose[i]) < CALM_TURN);
        if (!hasStayed) {
            calmPose.set(rotation);
            calmPose[9] = x;
            calmPose[10] = y;
            calmPose[11] = z;
        }
        return hasStayed;
    }
    /** Air resists a sheet across its surface, so it slides sideways instead of falling straight. */
    private sail(dt: number): void {
        const { rotation, shape: { inertia } } = this;
        const thin = inertia[0] > inertia[1] ? (inertia[0] > inertia[2] ? 0 : 2) : inertia[1] > inertia[2] ? 1 : 2;
        const nx = rotation[thin];
        const ny = rotation[thin + 3];
        const nz = rotation[thin + 6];
        const across = this.vx * nx + this.vy * ny + this.vz * nz;
        const push = across * Math.min(0.9, this.flutter * 6 * dt);
        this.vx -= nx * push;
        this.vy -= ny * push;
        this.vz -= nz * push;
        const keep = Math.exp(-this.flutter * 1.4 * dt);
        this.vx *= keep;
        this.vz *= keep;
    }
    private meetGround(dt: number, middle: number, floorAt: FloorAt): void {
        const { shape: { support: points }, rotation: r } = this;
        let deepest = 0;
        contacts.length = 0;
        for (let i = 0; i < points.length; i += 3) {
            const px = points[i];
            const py = points[i + 1];
            const pz = points[i + 2];
            const rx = r[0] * px + r[1] * py + r[2] * pz;
            const ry = r[3] * px + r[4] * py + r[5] * pz;
            const rz = r[6] * px + r[7] * py + r[8] * pz;
            const y = this.y + ry;
            if (y > middle + STEP_HEIGHT) {
                continue;
            }
            const floor = floorAt(this.x + rx, y, this.z + rz);
            const depth = Math.min(middle + STEP_HEIGHT, floor) - y;
            if (depth > 0) {
                contacts.push(rx, ry, rz);
                deepest = Math.max(deepest, depth);
            }
        }
        // Each corner turns the body and so moves the others.
        for (let pass = 0; pass < PASSES; pass++) {
            for (let i = 0; i < contacts.length; i += 3) {
                this.push(contacts[i], contacts[i + 1], contacts[i + 2]);
            }
        }
        if (contacts.length) {
            this.isOnGround = true;
            this.y += Math.max(0, deepest - 1) * 0.6;
            const keep = Math.exp(-dt * (contacts.length > 6 ? 5 : 1.6));
            this.wx *= keep;
            this.wy *= keep;
            this.wz *= keep;
        }
    }
    /** Impulse of the ground against a point at this distance from the centre. */
    private push(rx: number, ry: number, rz: number): void {
        const vx = this.vx + this.wy * rz - this.wz * ry;
        const vy = this.vy + this.wz * rx - this.wx * rz;
        const vz = this.vz + this.wx * ry - this.wy * rx;
        if (vy >= 0) {
            return;
        }
        this.impact = Math.max(this.impact, -vy);
        const bounce = vy < -BOUNCE_SPEED ? this.bounce : 0;
        const normal = (-(1 + bounce) * vy) / (1 + this.resist(-rz, 0, rx));
        this.vy += normal;
        this.spin(-rz, 0, rx, normal);
        const slide = Math.hypot(vx, vz);
        if (slide > 1) {
            const tx = -vx / slide;
            const tz = -vz / slide;
            const ax = ry * tz;
            const ay = rz * tx - rx * tz;
            const az = -ry * tx;
            const grip = Math.min(this.friction * normal, slide / (1 + this.resist(ax, ay, az)));
            this.vx += tx * grip;
            this.vz += tz * grip;
            this.spin(ax, ay, az, grip);
        }
    }
    /** How easily it gives way by turning around this axis. */
    private resist(ax: number, ay: number, az: number): number {
        const { rotation: r, shape: { inertia } } = this;
        const x = r[0] * ax + r[3] * ay + r[6] * az;
        const y = r[1] * ax + r[4] * ay + r[7] * az;
        const z = r[2] * ax + r[5] * ay + r[8] * az;
        return (x * x) / inertia[0] + (y * y) / inertia[1] + (z * z) / inertia[2];
    }
    private spin(ax: number, ay: number, az: number, impulse: number): void {
        const { rotation: r, shape: { inertia } } = this;
        const x = ((r[0] * ax + r[3] * ay + r[6] * az) / inertia[0]) * impulse;
        const y = ((r[1] * ax + r[4] * ay + r[7] * az) / inertia[1]) * impulse;
        const z = ((r[2] * ax + r[5] * ay + r[8] * az) / inertia[2]) * impulse;
        this.wx += r[0] * x + r[1] * y + r[2] * z;
        this.wy += r[3] * x + r[4] * y + r[5] * z;
        this.wz += r[6] * x + r[7] * y + r[8] * z;
    }
}
