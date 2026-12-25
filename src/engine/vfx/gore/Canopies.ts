import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import type { Flow } from "../air/AirField";
import { feelAir } from "../air/feelAir";
import type { VfxContext } from "../core/VfxContext";
import { thud } from "./thud";
/** Of the model of a parachute, in world units: where its cords come together above the origin, from there to the top of the cloth, and its radius. */
const CORDS = 104;
const DEPTH = 182;
const RADIUS = 84;
/** Share of the depth where the cloth is widest. */
const WIDEST = 0.55;
/** Parachutes in the air and on the ground. The oldest one goes first. */
const MOST: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 3, [EffectsQuality.Low]: 6, [EffectsQuality.Medium]: 12, [EffectsQuality.High]: 20, [EffectsQuality.Ultra]: 32,
};
/** Seconds that one lies around, and in which it disappears then. */
const LYING = 100;
const FADING = 5;
/** World units per second at which an open one comes down, and one that is not. */
const SINKING = 170;
const DROPPING = 420;
/** Share of the difference to the speed of the air that it loses in a second while it is in the air. */
const FOLLOW = 1.6;
/** Wind that gets below cloth that lies flat, and that keeps it open once it is: from where on, and where it is full. World units per second. */
const LIFTING = [430, 620] as const;
const FILLING = [150, 400] as const;
/** Seconds in which it fills, and in which it falls together. */
const FILL_SECONDS = 0.38;
const EMPTY_SECONDS = 0.55;
/** What an open one takes from wind of one world unit per second: six kilograms with eight square metres would fly off at once, but its cords and the grass hold it. */
const PULL = 0.0062;
const FRICTION = 0.62;
/** The harder it pulls the less of it touches the ground. */
const LIFTED = 0.72;
/** How thick it lies there compared with its depth, and how wide in both directions. */
const FLAT = 0.07;
const SPREAD = [0.98, 0.78] as const;
/** Radians that its axis rises above the ground while the wind drags it along, and height above the ground up to which it leans over like that. */
const RISING = 0.5;
const LEANING = [20, 190] as const;
/** Swings below an open one in the air. */
const SWAY = 0.2;
const SWINGS = 1.9;
/** Beats per second of cloth that is open. */
const BEATS = 3.1;
const QUIET = 300;
const NAP = 8;
/** Above this a step upwards is a wall. */
const WALL = 30;
interface Canopy {
    readonly figure: Figure;
    readonly version: number;
    /** Where its cords come together. */
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    /** 0 = lies flat, 1 = open. */
    fill: number;
    /** Radians: where the wind blows it to. */
    heading: number;
    /** 0 to 1, how far it leans over to that side. */
    lean: number;
    age: number;
    /** Seconds since it came to the ground. */
    lying: number;
    readonly phase: number;
    isAsleep: boolean;
}
const soft = (from: number, to: number, value: number): number => {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
};
const flow: Flow = { x: 0, y: 0, z: 0 };
const axis = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), twist = new THREE.Quaternion();
/**
 * Parachutes of the dead, in the 3D view: they sink with the wind, fall together on the ground and lie there. Wind
 * that gets below the cloth fills it again and drags it along on its side, until something holds it or the air is calm.
 */
export class Canopies {
    private readonly list: Canopy[] = [];
    private frame = 0;
    constructor(private readonly ctx: VfxContext) { }
    /**
     * One without anybody below it.
     * @param y Of the feet of whoever hung on it
     * @param fill 1 = open, 0 = it has fallen together already
     * @returns False in the classic view, or as long as its model is on its way
     */
    drop(x: number, y: number, z: number, fill = 1): boolean {
        const { list, ctx: { models, random, quality } } = this, figure = models.make("PARACH");
        if (!figure) {
            return false;
        }
        while (list.length >= MOST[quality.tier]) {
            this.remove(list.shift()!);
        }
        list.push({
            figure, version: models.version, x, y: y + CORDS * figure.scale * (fill ? 1 : 0), z, vx: 0, vy: fill ? -SINKING : 0, vz: 0, fill, heading: random.next() * Math.PI * 2,
            lean: 0, age: 0, lying: 0, phase: random.next() * Math.PI * 2, isAsleep: false,
        });
        this.show(list[list.length - 1], 0);
        return true;
    }
    update(dt: number): void {
        const { list, ctx: { models } } = this;
        this.frame++;
        for (let i = list.length - 1; i >= 0; i--) {
            const canopy = list[i];
            if (canopy.version !== models.version || !this.move(canopy, dt, i)) {
                this.remove(canopy);
                list.splice(i, 1);
            }
        }
    }
    clear(): void {
        this.list.splice(0).forEach((canopy) => this.remove(canopy));
    }
    private remove({ figure, version }: Canopy): void {
        this.ctx.models.remove(figure, version);
    }
    /** @returns False when it is over */
    private move(canopy: Canopy, dt: number, index: number): boolean {
        const { ctx, ctx: { air, ground, models, wind } } = this, { x, z, figure } = canopy, size = figure.scale;
        canopy.age += dt;
        canopy.lying += canopy.vy === 0 ? dt : 0;
        if (canopy.lying > LYING) {
            figure.opacity = Math.max(0, 1 - (canopy.lying - LYING) / FADING);
            if (figure.opacity <= 0) {
                return false;
            }
        }
        if (canopy.isAsleep) {
            if ((this.frame + index) % NAP || (Math.hypot(wind.x, wind.z) < QUIET && air.isCalm(x, z))) {
                models.flatten(x, z, canopy.heading, RADIUS * size * SPREAD[0], RADIUS * size * SPREAD[1]);
                return true;
            }
            canopy.isAsleep = false;
        }
        const floor = ground.floorY(x, z, canopy.y), high = canopy.y - floor;
        feelAir(ctx, x, canopy.y + 40, z, flow);
        const fromX = flow.x - canopy.vx, fromZ = flow.z - canopy.vz, blow = Math.hypot(fromX, fromZ);
        const isInAir = high > 4, [low, full] = isInAir ? [-1, 0] : canopy.fill < 0.12 ? LIFTING : FILLING, goal = soft(low, full, blow);
        canopy.fill += (goal - canopy.fill) * (1 - Math.exp(-dt / (goal > canopy.fill ? FILL_SECONDS : EMPTY_SECONDS)));
        if (isInAir) {
            const follow = 1 - Math.exp(-FOLLOW * dt);
            canopy.vx += fromX * follow;
            canopy.vz += fromZ * follow;
            canopy.vy += (flow.y - SINKING * canopy.fill - DROPPING * (1 - canopy.fill) - canopy.vy) * follow;
        }
        else {
            const { fill } = canopy, pull = PULL * fill * blow;
            canopy.vx += fromX * pull * dt;
            canopy.vz += fromZ * pull * dt;
            const hold = Math.min(1, (GRAVITY * FRICTION * (1 - LIFTED * fill) * dt) / Math.max(1e-3, Math.hypot(canopy.vx, canopy.vz)));
            canopy.vx -= canopy.vx * hold;
            canopy.vz -= canopy.vz * hold;
            // Air that rises in a tornado, at the edge of a rotor or over a fire takes an open one along.
            canopy.vy = flow.y * fill > SINKING * 1.15 ? canopy.vy + (flow.y * fill - SINKING) * FOLLOW * dt : 0;
        }
        if (blow > 60 && canopy.fill > 0.05) {
            const turn = Math.atan2(fromZ, fromX) - canopy.heading, way = turn - Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
            canopy.heading += way * (1 - Math.exp(-dt * 4 * canopy.fill));
        }
        canopy.lean += (canopy.fill * (1 - soft(LEANING[0], LEANING[1], high)) - canopy.lean) * (1 - Math.exp(-dt * 5));
        this.step(canopy, dt);
        if (canopy.y - ground.floorY(canopy.x, canopy.z, canopy.y) <= 4 && ground.isAwash(canopy.x, canopy.z, canopy.y)) {
            thud(ctx, canopy.x, canopy.y, canopy.z, 0.3);
            return false;
        }
        canopy.isAsleep = canopy.vy === 0 && canopy.fill < 0.01 && canopy.lean < 0.01 && Math.hypot(canopy.vx, canopy.vz) < 1 && blow < LIFTING[0];
        this.show(canopy, dt);
        return true;
    }
    /** Goes on as far as no wall is in its way: there it hangs until the wind turns. */
    private step(canopy: Canopy, dt: number): void {
        const { ground } = this.ctx, isFree = (x: number, z: number) => ground.floorY(x, z, canopy.y + WALL) < canopy.y + WALL && (canopy.y > ground.roofY(x, z) || !ground.hasRoof(x, z));
        const nextX = canopy.x + canopy.vx * dt, nextZ = canopy.z + canopy.vz * dt;
        if (isFree(nextX, canopy.z)) {
            canopy.x = nextX;
        }
        else {
            canopy.vx = 0;
        }
        if (isFree(canopy.x, nextZ)) {
            canopy.z = nextZ;
        }
        else {
            canopy.vz = 0;
        }
        const floor = ground.floorY(canopy.x, canopy.z, canopy.y);
        canopy.y += canopy.vy * dt;
        if (canopy.y <= floor || canopy.vy === 0) {
            canopy.y = floor;
            canopy.vy = Math.max(0, canopy.vy);
        }
    }
    private show(canopy: Canopy, dt: number): void {
        const { figure, x, y, z, fill, heading, lean, phase, age } = canopy, { scale, pose, place } = figure, high = y - this.ctx.ground.floorY(x, z, y);
        const beat = Math.sin(age * BEATS * Math.PI * 2 + phase) * fill * (0.03 + 0.05 * lean), swing = SWAY * Math.sin(age * SWINGS + phase) * Math.min(1, age) * soft(20, 120, high);
        const tilt = lean * (Math.PI / 2 - RISING * (0.7 + 0.3 * fill)), aside = Math.sin(tilt), up = Math.cos(tilt);
        axis.set(Math.cos(heading) * aside + Math.cos(phase) * swing, up, Math.sin(heading) * aside + Math.sin(phase) * swing).normalize();
        figure.turn.setFromUnitVectors(UP, axis).multiply(twist.setFromAxisAngle(UP, phase));
        const wide = SPREAD[0] + (1 - SPREAD[0]) * fill, deep = SPREAD[1] + (1 - SPREAD[1]) * fill, tall = FLAT + (1 - FLAT) * fill * (0.86 + beat);
        // The lower rim of a dome that lies on its side touches the ground.
        const sunk = Math.max(0, RADIUS * Math.sqrt(1 - axis.y * axis.y) - DEPTH * WIDEST * tall * axis.y) * scale * (1 - soft(60, 160, high));
        pose.matrices[0] = wide * (1 - beat);
        pose.matrices[5] = tall;
        pose.matrices[10] = deep * (1 - beat);
        pose.needsUpload = true;
        // Its origin is where the feet of a man would be, its cords come together above that.
        place.copy(axis).multiplyScalar(-CORDS * scale);
        place.x += x;
        place.y += y + sunk + 1.5;
        place.z += z;
        dt >= 0 && high < 6 && this.ctx.models.flatten(x + axis.x * DEPTH * tall * 0.5, z + axis.z * DEPTH * tall * 0.5, heading, RADIUS * scale * 0.9, RADIUS * scale * 0.7);
    }
}
