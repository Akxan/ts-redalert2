import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { IronShell } from "@/engine/view3d/model/IronShell";
import { getRustRow, SMALL_PUFF } from "./earth";
import { smooth, type IronContext } from "./IronContext";
import { takeLimbs } from "./limbs";
/** World units per second squared, as for plates. */
const GRAVITY = 760;
/** Share of its speed with which iron comes up again after it has hit the ground once, and twice. */
const BOUNCE = 0.27;
const AGAIN = 0.34;
/** Seconds in which it falls to dust. */
const CRUMBLING = 1.7;
/** Height in the model beyond both ends of what crumbles, see `isCrumbled` in the shader. */
export const CRUMB = 9;
/** Speed on the ground from which on one hears it. */
const LOUD = 90;
const size = new THREE.Vector3(), along = new THREE.Vector3(), flat = new THREE.Vector3(), place = new THREE.Vector3();
/** A piece of somebody who was turned into iron: it falls, bounces, lies there, rusts and crumbles. */
export class IronPiece {
    readonly figure: Figure;
    private readonly shell: IronShell;
    private age = 0;
    /** Its middle in the model, and lowest and highest point there. */
    private readonly middle = new THREE.Vector3();
    private readonly low: number;
    private readonly high: number;
    private readonly from = new THREE.Vector3();
    private readonly begin = new THREE.Quaternion();
    private readonly axis = new THREE.Vector3();
    private angle: number;
    /** Height of its middle when it lies on the ground. */
    private readonly floor: number;
    /** Seconds of the fall and of both bounces, and the speeds at which those begin. */
    private readonly first: number;
    private readonly second: number;
    private readonly third: number;
    private readonly up: number;
    private readonly small: number;
    private contacts = 0;
    private isAtRest = false;
    private isWet: boolean;
    /**
     * @param whole What it breaks off from, @param box of these limbs, see `measureLimbs`
     * @param spins Whole turns until it lies, @param lasts seconds until nothing is left of it
     */
    constructor(private readonly ctx: IronContext, whole: Figure, limbs: number, box: THREE.Box3, private readonly vx: number, private readonly vy: number, private readonly vz: number,
        spins: number, private readonly lasts: number, heat: number) {
        const { ground, models, random } = ctx, { scale } = whole;
        const figure = this.figure = models.show(whole.model)!;
        Object.assign(figure, { team: whole.team, scale, state: whole.state, rust: whole.rust, snow: 0, wet: 0 });
        takeLimbs(whole, limbs, figure);
        const shell = figure.iron = this.shell = new IronShell(0, 1, whole.iron?.plate ?? 9);
        shell.rise = 9000;
        shell.light = heat;
        this.low = box.min.y;
        this.high = box.max.y;
        shell.left = this.high + CRUMB;
        box.getCenter(this.middle);
        box.getSize(size).multiplyScalar(scale / 2);
        figure.reach = size.length();
        const { from, begin, axis } = this;
        begin.copy(whole.turn);
        from.copy(this.middle).multiplyScalar(scale).applyQuaternion(begin).add(whole.place);
        // Its longest side comes to lie flat on the ground.
        const longest = Math.max(size.x, size.y, size.z), thick = (size.x + size.y + size.z - longest) * 0.45;
        along.set(size.x === longest ? 1 : 0, size.y === longest ? 1 : 0, size.x !== longest && size.y !== longest ? 1 : 0).applyQuaternion(begin);
        const flight = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * Math.max(0, from.y - ground.floorY(from.x, from.z, from.y) - thick))) / GRAVITY;
        const x = from.x + vx * flight * 1.1, z = from.z + vz * flight * 1.1;
        this.floor = ground.floorY(x, z, from.y) + thick;
        this.isWet = ground.isAwash(x, z, from.y);
        if (Math.hypot(along.x, along.z) > 0.3) {
            flat.set(along.x, 0, along.z);
        }
        else {
            const way = random.next() * Math.PI * 2;
            flat.set(Math.cos(way), 0, Math.sin(way));
        }
        flat.normalize();
        flat.y = Math.min(0.9, Math.max(-0.9, (ground.floorY(x + flat.x * 20, z + flat.z * 20, from.y) - ground.floorY(x - flat.x * 20, z - flat.z * 20, from.y)) / 40));
        flat.normalize();
        axis.crossVectors(along, flat);
        if (axis.length() > 0.12) {
            this.angle = Math.acos(Math.min(1, Math.max(-1, along.dot(flat)))) + spins * Math.PI * 2;
        }
        else {
            // It lies already and rolls on.
            axis.copy(along);
            this.angle = random.sign() * (0.5 + spins * Math.PI);
        }
        axis.normalize();
        const drop = Math.max(0, from.y - this.floor);
        this.first = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * drop)) / GRAVITY;
        this.up = Math.max(0, GRAVITY * this.first - vy) * BOUNCE;
        this.second = 2 * this.up / GRAVITY;
        this.small = this.up * AGAIN;
        this.third = 2 * this.small / GRAVITY;
        this.move(0);
    }
    /** @returns False when nothing is left of it */
    update(dt: number): boolean {
        const { figure, shell, first, second, third, lasts, high, low } = this;
        this.age += dt;
        const { age } = this, end = first + second + third;
        if (!this.isAtRest) {
            this.move(Math.min(age, end));
            this.isAtRest = age >= end;
        }
        if (this.contacts < 1 && age >= first) {
            this.contacts = 1;
            if (this.isWet) {
                const { x, z } = this.at(first);
                this.ctx.signals.splash.emit({ x, y: this.floor, z, size: 1.3 });
                return false;
            }
            this.touch(Math.hypot(this.vx, this.vz) * 0.4 + this.up / BOUNCE);
        }
        else if (this.contacts === 1 && age >= first + second) {
            this.contacts = 2;
            this.touch(this.small / AGAIN);
        }
        shell.light *= Math.exp(-dt * 1.6);
        figure.rust = Math.max(figure.rust, smooth(0.15 * lasts, 0.85 * lasts, age));
        const left = lasts - age;
        if (left < CRUMBLING) {
            const share = left / CRUMBLING;
            shell.left = low - CRUMB + (high - low + 2 * CRUMB) * share;
            this.crumble(dt);
        }
        return left > 0;
    }
    private at(t: number): THREE.Vector3 {
        const { from, vx, vy, vz, first, second, third, floor, up, small } = this;
        const a = Math.min(t, first), b = Math.min(second, Math.max(0, t - first)), c = Math.min(third, Math.max(0, t - first - second)), way = a + 0.5 * b + 0.22 * c;
        return place.set(from.x + vx * way, t < first ? from.y + vy * t - 0.5 * GRAVITY * t * t
            : floor + up * b - 0.5 * GRAVITY * b * b + small * c - 0.5 * GRAVITY * c * c, from.z + vz * way);
    }
    private move(t: number): void {
        const { figure, first, second, third, axis, begin, middle } = this;
        const a = Math.min(t, first), b = Math.min(second, Math.max(0, t - first)), c = Math.min(third, Math.max(0, t - first - second));
        // It turns more and more slowly with everything that it touches.
        const whole = first + 0.55 * second + 0.4 * third, share = whole > 0 ? (a + 0.55 * b + 0.4 * c) / whole : 1;
        figure.turn.setFromAxisAngle(axis, this.angle * share).multiply(begin);
        figure.place.copy(this.at(t)).sub(along.copy(middle).multiplyScalar(figure.scale).applyQuaternion(figure.turn));
    }
    private touch(speed: number): void {
        const { ctx, figure } = this, { kit, ground, signals, random, particles } = ctx, { x, y, z } = this.at(this.age), surface = ground.surfaceAt(x, z, y);
        if (!figure.isInView) {
            return;
        }
        if (speed > LOUD) {
            signals.clatter.emit({ x, y, z, speed, material: "metal", surface });
        }
        for (let i = ctx.amount(1 + speed / 130); i > 0; i--) {
            particles.spawn(kit.dust, x + random.spread(10), y, z + random.spread(10), random.spread(70), random.range(15, 60), random.spread(70), 0.7 * SMALL_PUFF, kit.surfaceRow(surface));
        }
    }
    private crumble(dt: number): void {
        const { ctx, figure } = this, { kit, random, particles, palette } = ctx;
        if (figure.isInView) {
            const { x, y, z } = this.at(this.age);
            for (let i = ctx.amount(5 * dt); i > 0; i--) {
                particles.spawn(kit.dust, x + random.spread(12), y + random.spread(6), z + random.spread(12), random.spread(18), random.range(5, 30), random.spread(18), 0.6 * SMALL_PUFF, getRustRow(palette));
            }
        }
    }
}
