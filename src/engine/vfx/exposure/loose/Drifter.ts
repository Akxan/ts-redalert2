import * as THREE from "three";
import { GRAVITY, METER } from "@/engine/view3d/things/proportions";
import type { Flow } from "../../air/AirField";
import type { BodyType } from "../../core/BodyPool";
import type { LoosePiece } from "../../core/pieces/LoosePiece";
import { findFeet, type Feet } from "./feet";
import { weigh, type Matter } from "./matter";
/** Kilograms per cubic metre of air, and how much of the pressure of the wind a thing with edges feels. */
const AIR = 1.2;
const DRAG = 1.1;
/** The wind presses on the side from which it comes: that far from the middle, as a share of the way to the edge. So plates turn against it and flutter. */
const LEADING = 0.4;
/** Air that runs over a thing on the ground is faster than the air below it and pulls it up, a flat one more. */
const SUCTION = [0.16, 0.24] as const;
/** The pull is strongest just behind the edge from which the wind comes. */
const SUCTION_EDGE = 0.55;
/** Shortest and usual time of a step in seconds, and steps per frame at most. */
const STEP = 1 / 110;
const MOST_STEPS = 9;
/** How often the pushes at all contacts are evened out against each other. */
const PASSES = 6;
/** Slower hits do not bounce. */
const BOUNCING = 55;
/** World units that a thing may be in the ground, share of the rest that it comes out per step, and how fast at most. */
const SLACK = 0.35;
const RISE_SHARE = 0.16;
const RISE_SPEED = 48;
/** Radians per second at most, faster ones look like flicker. */
const MAX_SPIN = 30;
/** So upright a round thing stands on its rim instead of rolling: the cosine of the angle of its axis. */
const STANDING = 0.94;
const MOST_CONTACTS = 40;
/** Something flat that a loose thing touches: the ground, a wall, the side of a hull. */
export class Plane {
    /** Points away from it. */
    nx = 0;
    ny = 1;
    nz = 0;
    /** Of the plane from the middle of the world along its normal. */
    far = 0;
    friction = 1;
    bounce = 1;
    /** Share of the weight that holds back what rolls. */
    drag = 0;
    /** Its own speed in world units per second. */
    vx = 0;
    vz = 0;
    /** @param x A point on it */
    set(nx: number, ny: number, nz: number, x: number, y: number, z: number, friction: number, bounce: number, drag: number, vx = 0, vz = 0): this {
        this.nx = nx;
        this.ny = ny;
        this.nz = nz;
        this.far = nx * x + ny * y + nz * z;
        this.friction = friction;
        this.bounce = bounce;
        this.drag = drag;
        this.vx = vx;
        this.vz = vz;
        return this;
    }
}
/** What touches what right now, only for the thing that is moved at the moment. */
const at = new Float64Array(MOST_CONTACTS * 3), normals = new Float64Array(MOST_CONTACTS * 3), rub = new Float64Array(MOST_CONTACTS * 3);
const goal = new Float64Array(MOST_CONTACTS), mass = new Float64Array(MOST_CONTACTS), press = new Float64Array(MOST_CONTACTS), grip = new Float64Array(MOST_CONTACTS);
const drags = new Float64Array(MOST_CONTACTS), planeX = new Float64Array(MOST_CONTACTS), planeZ = new Float64Array(MOST_CONTACTS);
let contacts = 0;
/** Rotation of the thing as a matrix, and how easily it turns around the axes of the world: xx xy xz yy yz zz. */
const m = new Float64Array(9), ease = new Float64Array(6);
/**
 * One loose thing that the air has got hold of. It is as heavy and as large as in life: it slides, rolls, lifts one edge,
 * flaps over, flies, hits what is in its way and comes to rest there. All with the real pull of the earth.
 */
export class Drifter {
    readonly place = new THREE.Vector3();
    readonly velocity = new THREE.Vector3();
    readonly matter: Matter;
    /** Half its size along its own axes in world units, and its radius. */
    readonly halfX: number;
    readonly halfY: number;
    readonly halfZ: number;
    readonly radius: number;
    /** Share of the wind that it feels, less in water. */
    exposure = 1;
    /** How much harder than its wind alone the front of an explosion pushes: it is a wall of pressure. */
    pressure = 1;
    /** Does it touch the ground? */
    isGrounded = false;
    /** Speed of the hardest hit of the last frame. */
    hit = 0;
    /** Seconds since it has moved for the last time. */
    calm = 0;
    private readonly feet: Feet;
    /** Push of the wind on its three sides: acceleration = this * speed². */
    private readonly pushX: number;
    private readonly pushY: number;
    private readonly pushZ: number;
    private readonly suctionX: number;
    private readonly suctionY: number;
    private readonly suctionZ: number;
    /** Resistance to being turned around its own axes, for a mass of 1. */
    private readonly inertiaX: number;
    private readonly inertiaY: number;
    private readonly inertiaZ: number;
    /** What stops its rolling, summed up during a step. */
    private stopX = 0;
    private stopY = 0;
    private stopZ = 0;
    constructor(readonly type: BodyType, readonly piece: LoosePiece) {
        const { shape, scale } = piece.tumbler, { mass, fill } = (this.matter = weigh(type, piece));
        const x = (this.halfX = shape.half.x * scale), y = (this.halfY = shape.half.y * scale), z = (this.halfZ = shape.half.z * scale);
        this.radius = shape.radius * scale;
        this.feet = findFeet(shape);
        const push = (0.5 * AIR * DRAG * fill * 4) / METER ** 3 / mass;
        this.pushX = push * y * z;
        this.pushY = push * x * z;
        this.pushZ = push * x * y;
        const lift = (thick: number, one: number, other: number) => SUCTION[0] + SUCTION[1] * Math.max(0, 1 - thick / Math.min(one, other));
        this.suctionX = this.pushX * lift(x, y, z);
        this.suctionY = this.pushY * lift(y, x, z);
        this.suctionZ = this.pushZ * lift(z, x, y);
        this.inertiaX = shape.inertia.x * scale * scale;
        this.inertiaY = shape.inertia.y * scale * scale;
        this.inertiaZ = shape.inertia.z * scale * scale;
    }
    get spin(): THREE.Vector3 {
        return this.piece.tumbler.spin;
    }
    /** Of the fastest of its points, about. */
    get speed(): number {
        return this.velocity.length() + this.spin.length() * this.radius;
    }
    /**
     * What a wind does to it as it lies: 1 = it just begins to move.
     * @param friction Of the ground, as in `Plane`
     * @param drag The same
     */
    feel(air: Readonly<Flow>, friction: number, drag: number): number {
        const { piece: { tumbler: { turn, shape: { roll } } } } = this, { x, y, z } = air, speed = Math.hypot(x, y, z);
        if (speed < 1) {
            return 0;
        }
        readTurn(turn);
        const wx = m[0] * x + m[3] * y + m[6] * z, wy = m[1] * x + m[4] * y + m[7] * z, wz = m[2] * x + m[5] * y + m[8] * z;
        const push = Math.hypot(this.pushX * wx, this.pushY * wy, this.pushZ * wz) * speed;
        const along = x * x + z * z, pull = (this.suctionX * Math.abs(m[3]) + this.suctionY * Math.abs(m[4]) + this.suctionZ * Math.abs(m[5])) * along;
        const weight = Math.max(0.05 * GRAVITY, GRAVITY - pull - Math.max(0, y) * speed * (this.pushX * Math.abs(m[3]) + this.pushY * Math.abs(m[4]) + this.pushZ * Math.abs(m[5])));
        const flat = Math.sqrt(along) || 1;
        // Half of its length along the wind and half of its height decide whether it tips over.
        const long = this.reach(m[0] * x / flat + m[6] * z / flat, m[1] * x / flat + m[7] * z / flat, m[2] * x / flat + m[8] * z / flat), high = this.reach(m[3], m[4], m[5]);
        const slides = push / (this.matter.friction * friction * weight), tips = (push * high + pull * long * SUCTION_EDGE) / (weight * long + pull * long * 0.3);
        const axis = roll && Math.abs(roll.axis.x * m[3] + roll.axis.y * m[4] + roll.axis.z * m[5]) < 0.5 ? roll.axis : undefined;
        const aside = axis ? Math.abs((axis.x * m[0] + axis.y * m[1] + axis.z * m[2]) * z - (axis.x * m[6] + axis.y * m[7] + axis.z * m[8]) * x) / flat : 0;
        return Math.max(slides, tips, axis ? (push * aside) / (Math.max(0.02, drag) * 1.6 * weight) : 0);
    }
    /** Half its size along a direction that is given in its own frame. */
    private reach(x: number, y: number, z: number): number {
        return Math.abs(x) * this.halfX + Math.abs(y) * this.halfY + Math.abs(z) * this.halfZ;
    }
    /** Its extent along a direction of the world, from its centre. */
    extent(x: number, y: number, z: number): number {
        const { points } = this.feet, { turn, scale } = this.piece.tumbler;
        readTurn(turn);
        const dx = m[0] * x + m[3] * y + m[6] * z, dy = m[1] * x + m[4] * y + m[7] * z, dz = m[2] * x + m[5] * y + m[8] * z;
        let far = 0;
        for (let i = 0; i < points.length; i += 3) {
            far = Math.max(far, points[i] * dx + points[i + 1] * dy + points[i + 2] * dz);
        }
        return far * scale;
    }
    /**
     * Moves it on.
     * @param planes The first one is the ground
     */
    move(dt: number, air: Readonly<Flow>, planes: readonly Plane[], count: number): void {
        const steps = Math.min(MOST_STEPS, Math.max(1, Math.ceil(dt / STEP))), step = dt / steps;
        this.hit = 0;
        for (let i = 0; i < steps; i++) {
            this.step(step, air, planes, count);
        }
        this.calm = this.velocity.lengthSq() < 49 && this.spin.length() * this.radius < 12 ? this.calm + dt : 0;
    }
    /** A push at a point, given from its centre. For a mass of 1. */
    push(x: number, y: number, z: number, px: number, py: number, pz: number): void {
        this.readEase();
        this.apply(x, y, z, px, py, pz);
    }
    /** How fast it gives way at a point, given from its centre, to a push of 1 along a direction. `push` or `yieldAt` has to come first. */
    yieldAt(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
        this.readEase();
        return giveWay(x, y, z, nx, ny, nz);
    }
    private readEase(): void {
        readTurn(this.piece.tumbler.turn);
        const a = 1 / this.inertiaX, b = 1 / this.inertiaY, c = 1 / this.inertiaZ;
        ease[0] = m[0] * m[0] * a + m[1] * m[1] * b + m[2] * m[2] * c;
        ease[1] = m[0] * m[3] * a + m[1] * m[4] * b + m[2] * m[5] * c;
        ease[2] = m[0] * m[6] * a + m[1] * m[7] * b + m[2] * m[8] * c;
        ease[3] = m[3] * m[3] * a + m[4] * m[4] * b + m[5] * m[5] * c;
        ease[4] = m[3] * m[6] * a + m[4] * m[7] * b + m[5] * m[8] * c;
        ease[5] = m[6] * m[6] * a + m[7] * m[7] * b + m[8] * m[8] * c;
    }
    private apply(x: number, y: number, z: number, px: number, py: number, pz: number): void {
        const { velocity, spin } = this, tx = y * pz - z * py, ty = z * px - x * pz, tz = x * py - y * px;
        velocity.x += px;
        velocity.y += py;
        velocity.z += pz;
        spin.x += ease[0] * tx + ease[1] * ty + ease[2] * tz;
        spin.y += ease[1] * tx + ease[3] * ty + ease[4] * tz;
        spin.z += ease[2] * tx + ease[4] * ty + ease[5] * tz;
    }
    private step(dt: number, air: Readonly<Flow>, planes: readonly Plane[], count: number): void {
        const { velocity, spin, place, piece: { tumbler } } = this;
        this.readEase();
        this.blow(dt, air);
        velocity.y -= GRAVITY * dt;
        contacts = 0;
        const fast = velocity.length() + spin.length() * this.radius;
        for (let i = 0; i < count; i++) {
            this.touch(planes[i], fast * dt + SLACK, dt);
            if (!i) {
                this.isGrounded = contacts > 0;
            }
        }
        if (contacts) {
            this.solve();
        }
        const turning = spin.length();
        if (turning > MAX_SPIN) {
            spin.multiplyScalar(MAX_SPIN / turning);
        }
        place.addScaledVector(velocity, dt);
        const { turn } = tumbler, half = dt / 2, { x, y, z, w } = turn;
        turn.set(x + half * (spin.x * w + spin.y * z - spin.z * y), y + half * (spin.y * w + spin.z * x - spin.x * z),
            z + half * (spin.z * w + spin.x * y - spin.y * x), w - half * (spin.x * x + spin.y * y + spin.z * z)).normalize();
    }
    /** The push of the air against each of its sides, a little towards the edge from which it comes, and its pull over the top. */
    private blow(dt: number, air: Readonly<Flow>): void {
        const { velocity, spin, exposure, halfX, halfY, halfZ } = this, x = air.x - velocity.x, y = air.y - velocity.y, z = air.z - velocity.z;
        const speed = Math.sqrt(x * x + y * y + z * z) * exposure;
        if (speed < 1) {
            return;
        }
        const wx = m[0] * x + m[3] * y + m[6] * z, wy = m[1] * x + m[4] * y + m[7] * z, wz = m[2] * x + m[5] * y + m[8] * z;
        // Light things reach the speed of the air within a step and do not overshoot it.
        const force = speed * this.pressure, cx = this.pushX * force, cy = this.pushY * force, cz = this.pushZ * force;
        const fx = (cx * wx) / (1 + cx * dt), fy = (cy * wy) / (1 + cy * dt), fz = (cz * wz) / (1 + cz * dt);
        const rx = (-wx / speed) * halfX * LEADING, ry = (-wy / speed) * halfY * LEADING, rz = (-wz / speed) * halfZ * LEADING;
        let tx = (ry * fz - rz * fy) / this.inertiaX, ty = (rz * fx - rx * fz) / this.inertiaY, tz = (rx * fy - ry * fx) / this.inertiaZ;
        if (this.isGrounded) {
            const along = Math.sqrt(x * x + z * z), pull = (this.suctionX * Math.abs(m[3]) + this.suctionY * Math.abs(m[4]) + this.suctionZ * Math.abs(m[5])) * along * along * exposure;
            velocity.y += pull * dt;
            if (along > 1) {
                const ax = (m[0] * x + m[6] * z) / along, ay = (m[1] * x + m[7] * z) / along, az = (m[2] * x + m[8] * z) / along;
                const back = -this.reach(ax, ay, az) * SUCTION_EDGE * pull;
                tx += (back * (ay * m[5] - az * m[4])) / this.inertiaX;
                ty += (back * (az * m[3] - ax * m[5])) / this.inertiaY;
                tz += (back * (ax * m[4] - ay * m[3])) / this.inertiaZ;
            }
        }
        velocity.x += (m[0] * fx + m[1] * fy + m[2] * fz) * dt;
        velocity.y += (m[3] * fx + m[4] * fy + m[5] * fz) * dt;
        velocity.z += (m[6] * fx + m[7] * fy + m[8] * fz) * dt;
        const keep = Math.exp(-dt * (0.12 + 0.45 * Math.max(cx, cy, cz)));
        spin.x = (spin.x + (m[0] * tx + m[1] * ty + m[2] * tz) * dt) * keep;
        spin.y = (spin.y + (m[3] * tx + m[4] * ty + m[5] * tz) * dt) * keep;
        spin.z = (spin.z + (m[6] * tx + m[7] * ty + m[8] * tz) * dt) * keep;
    }
    /** Finds the points that touch a plane, or will do so within this step. */
    private touch(plane: Plane, margin: number, dt: number): void {
        const { place, radius, feet: { points, ends }, piece: { tumbler: { scale, shape: { roll } } } } = this, { nx, ny, nz, far } = plane;
        const high = place.x * nx + place.y * ny + place.z * nz - far;
        if (high > radius + margin) {
            return;
        }
        let from = 0, to = points.length;
        if (ends) {
            const { axis, radius: round } = roll!, ax = m[0] * axis.x + m[1] * axis.y + m[2] * axis.z, ay = m[3] * axis.x + m[4] * axis.y + m[5] * axis.z, az = m[6] * axis.x + m[7] * axis.y + m[8] * axis.z;
            const upright = ax * nx + ay * ny + az * nz, wide = Math.sqrt(Math.max(0, 1 - upright * upright));
            if (wide > 0.03) {
                // The lowest place of both rims.
                const out = (round * scale) / wide, dx = (upright * ax - nx) * out, dy = (upright * ay - ny) * out, dz = (upright * az - nz) * out;
                for (const end of ends) {
                    const way = end * scale;
                    this.meet(plane, ax * way + dx, ay * way + dy, az * way + dz, high, margin, dt);
                }
            }
            if (Math.abs(upright) < STANDING) {
                return;
            }
            from = upright > 0 ? 0 : to / 2;
            to = from + to / 2;
        }
        for (let i = from; i < to; i += 3) {
            const px = points[i] * scale, py = points[i + 1] * scale, pz = points[i + 2] * scale;
            const x = m[0] * px + m[1] * py + m[2] * pz, y = m[3] * px + m[4] * py + m[5] * pz, z = m[6] * px + m[7] * py + m[8] * pz;
            // Most of them are on the other side of it.
            if (high + x * nx + y * ny + z * nz <= margin) {
                this.meet(plane, x, y, z, high, margin, dt);
            }
        }
    }
    private meet(plane: Plane, x: number, y: number, z: number, high: number, margin: number, dt: number): void {
        const { nx, ny, nz, vx, vz } = plane, gap = high + x * nx + y * ny + z * nz;
        if (gap > margin || contacts >= MOST_CONTACTS) {
            return;
        }
        const { velocity, spin, matter } = this, i = contacts++, at3 = i * 3;
        at[at3] = x;
        at[at3 + 1] = y;
        at[at3 + 2] = z;
        normals[at3] = nx;
        normals[at3 + 1] = ny;
        normals[at3 + 2] = nz;
        rub[at3] = rub[at3 + 1] = rub[at3 + 2] = press[i] = 0;
        planeX[i] = vx;
        planeZ[i] = vz;
        mass[i] = 1 / giveWay(x, y, z, nx, ny, nz);
        grip[i] = matter.friction * plane.friction;
        drags[i] = plane.drag;
        const towards = -((velocity.x + spin.y * z - spin.z * y - vx) * nx + (velocity.y + spin.z * x - spin.x * z) * ny + (velocity.z + spin.x * y - spin.y * x - vz) * nz);
        // What is still above the plane may come as far as the plane, what is in it comes out slowly.
        goal[i] = gap > 0 ? -gap / dt : Math.min(RISE_SPEED, (Math.max(0, -gap - SLACK) * RISE_SHARE) / dt);
        if (gap < SLACK + towards * dt) {
            this.hit = Math.max(this.hit, towards - GRAVITY * dt);
            if (towards > BOUNCING) {
                goal[i] = Math.max(goal[i], towards * Math.min(0.7, matter.bounce * plane.bounce));
            }
        }
    }
    /**
     * Lets all contacts push back until none of them is pressed in, and friction hold as far as they are pressed on.
     * It is the inmost loop of everything that rolls: its speeds are kept in variables, and nothing is called from it.
     */
    private solve(): void {
        const { velocity, spin } = this, rolling = this.piece.tumbler.shape.roll ? this.piece.tumbler.shape.roll.radius * this.piece.tumbler.scale : this.radius * 0.5;
        const inertia = Math.min(this.inertiaX, this.inertiaY, this.inertiaZ);
        const xx = ease[0], xy = ease[1], xz = ease[2], yy = ease[3], yz = ease[4], zz = ease[5];
        let goX = velocity.x, goY = velocity.y, goZ = velocity.z, turnX = spin.x, turnY = spin.y, turnZ = spin.z;
        this.stopX = this.stopY = this.stopZ = 0;
        for (let pass = 0; pass < PASSES; pass++) {
            let hold = 0;
            for (let i = 0; i < contacts; i++) {
                const k = i * 3, x = at[k], y = at[k + 1], z = at[k + 2], nx = normals[k], ny = normals[k + 1], nz = normals[k + 2];
                let vx = goX + turnY * z - turnZ * y - planeX[i], vy = goY + turnZ * x - turnX * z, vz = goZ + turnX * y - turnY * x - planeZ[i];
                const more = Math.max(-press[i], (goal[i] - vx * nx - vy * ny - vz * nz) * mass[i]);
                press[i] += more;
                let px = nx * more, py = ny * more, pz = nz * more, tx = y * pz - z * py, ty = z * px - x * pz, tz = x * py - y * px;
                goX += px;
                goY += py;
                goZ += pz;
                turnX += xx * tx + xy * ty + xz * tz;
                turnY += xy * tx + yy * ty + yz * tz;
                turnZ += xz * tx + yz * ty + zz * tz;
                hold += press[i] * drags[i];
                vx = goX + turnY * z - turnZ * y - planeX[i];
                vy = goY + turnZ * x - turnX * z;
                vz = goZ + turnX * y - turnY * x - planeZ[i];
                const into = vx * nx + vy * ny + vz * nz;
                vx -= into * nx;
                vy -= into * ny;
                vz -= into * nz;
                const slide = Math.sqrt(vx * vx + vy * vy + vz * vz);
                if (slide < 1e-3 && !rub[k] && !rub[k + 1] && !rub[k + 2]) {
                    continue;
                }
                let share = 0;
                if (slide > 1e-3) {
                    // As in `giveWay`.
                    const sx = vx / slide, sy = vy / slide, sz = vz / slide;
                    tx = y * sz - z * sy;
                    ty = z * sx - x * sz;
                    tz = x * sy - y * sx;
                    share = 1 / (1 + tx * (xx * tx + xy * ty + xz * tz) + ty * (xy * tx + yy * ty + yz * tz) + tz * (xz * tx + yz * ty + zz * tz));
                }
                let fx = rub[k] - vx * share, fy = rub[k + 1] - vy * share, fz = rub[k + 2] - vz * share;
                const force = Math.sqrt(fx * fx + fy * fy + fz * fz), most = grip[i] * press[i];
                if (force > most) {
                    const less = most / force;
                    fx *= less;
                    fy *= less;
                    fz *= less;
                }
                px = fx - rub[k];
                py = fy - rub[k + 1];
                pz = fz - rub[k + 2];
                tx = y * pz - z * py;
                ty = z * px - x * pz;
                tz = x * py - y * px;
                goX += px;
                goY += py;
                goZ += pz;
                turnX += xx * tx + xy * ty + xz * tz;
                turnY += xy * tx + yy * ty + yz * tz;
                turnZ += xz * tx + yz * ty + zz * tz;
                rub[k] = fx;
                rub[k + 1] = fy;
                rub[k + 2] = fz;
            }
            if (hold > 0) {
                spin.set(turnX, turnY, turnZ);
                this.holdBack(hold * rolling, inertia);
                turnX = spin.x;
                turnY = spin.y;
                turnZ = spin.z;
            }
        }
        velocity.set(goX, goY, goZ);
        spin.set(turnX, turnY, turnZ);
    }
    /** Grass, mud and sand give way below what rolls and hold it back. */
    private holdBack(most: number, inertia: number): void {
        const { spin } = this;
        let x = this.stopX - spin.x * inertia, y = this.stopY - spin.y * inertia, z = this.stopZ - spin.z * inertia;
        const length = Math.sqrt(x * x + y * y + z * z);
        if (length > most) {
            const less = most / length;
            x *= less;
            y *= less;
            z *= less;
        }
        const dx = x - this.stopX, dy = y - this.stopY, dz = z - this.stopZ;
        this.stopX = x;
        this.stopY = y;
        this.stopZ = z;
        spin.x += ease[0] * dx + ease[1] * dy + ease[2] * dz;
        spin.y += ease[1] * dx + ease[3] * dy + ease[4] * dz;
        spin.z += ease[2] * dx + ease[4] * dy + ease[5] * dz;
    }
}
function readTurn({ x, y, z, w }: Readonly<THREE.Quaternion>): void {
    m[0] = 1 - 2 * (y * y + z * z);
    m[1] = 2 * (x * y - w * z);
    m[2] = 2 * (x * z + w * y);
    m[3] = 2 * (x * y + w * z);
    m[4] = 1 - 2 * (x * x + z * z);
    m[5] = 2 * (y * z - w * x);
    m[6] = 2 * (x * z - w * y);
    m[7] = 2 * (y * z + w * x);
    m[8] = 1 - 2 * (x * x + y * y);
}
/** Speed at a point after a push of 1 there along a direction, seen along it. */
function giveWay(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    const tx = y * nz - z * ny, ty = z * nx - x * nz, tz = x * ny - y * nx;
    return 1 + tx * (ease[0] * tx + ease[1] * ty + ease[2] * tz) + ty * (ease[1] * tx + ease[3] * ty + ease[4] * tz) + tz * (ease[2] * tx + ease[4] * ty + ease[5] * tz);
}
