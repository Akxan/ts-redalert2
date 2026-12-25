import * as THREE from "three";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import { airField, type Flow } from "../../air/AirField";
import { soft } from "../../air/shapes";
import type { VfxContext } from "../../core/VfxContext";
import { HARNESS, LENGTH, type Canopy } from "./Canopy";
/** Wind in world units per second that begins to fill the cloth again, and that fills it like a sail. */
const FILLING = 330;
const FULL = 950;
/** Radians per second squared at which wind of a storm pushes it over, and share of its speed that it loses. */
const PUSH = 7;
const STORM = 900;
const DRAG = 2.1;
/** Radians it leans over in calm air, or it would stand there on its cords. */
const ASIDE = 0.12;
/** Thickness of the cloth as it lies there, and seconds in which it gets there. */
const FLAT = 0.045;
const EMPTYING = 0.5;
/** Seconds until he has got rid of his harness, share of the wind that pulls the cloth over the ground then, and world units after which it is caught. */
const HELD = 1.6;
const PULLED = 0.16;
const FURTHEST = 210;
/** World units above the ground at which its cords lie. */
const LOW = 3;
/** Seconds that it lies there, and in which it goes. */
const LYING: readonly [number, number] = [16, 26];
const LEAVING = 4;
/** So many lie around at the same time. */
const MOST = 24;
const UP = new THREE.Vector3(0, 1, 0);
interface Fallen {
    readonly canopy: Canopy;
    /** Where its cords meet, above the ground at first. */
    x: number;
    y: number;
    z: number;
    /** From there it falls over in this direction, of unit length. */
    dirX: number;
    dirZ: number;
    readonly yaw: number;
    readonly phase: number;
    /** Radians it has fallen over, 0 = upright. */
    tip: number;
    tipping: number;
    /** 1 = full of air, and share of its height that is left because it gets lower by itself. */
    fill: number;
    /** World units that the wind has pulled it. */
    pulled: number;
    age: number;
    readonly end: number;
}
const flow: Flow = { x: 0, y: 0, z: 0 }, turn = new THREE.Quaternion(), axis = new THREE.Vector3(), down = new THREE.Vector3();
/**
 * Parachutes of those who have landed. The cloth falls over with the wind, a strong one keeps it full and pulls it along, then it lies
 * there flat for some time, flutters in gusts and vanishes into the ground.
 */
export class FallenCanopies {
    private readonly list: Fallen[] = [];
    constructor(private readonly ctx: VfxContext) { }
    /** @param (x, y, z) Ground below the man, @param (tiltX, tiltZ) radians by which the cloth was further that way than he was */
    add(canopy: Canopy, x: number, y: number, z: number, tiltX: number, tiltZ: number, yaw: number, phase: number): void {
        if (this.list.length >= MOST) {
            this.list.shift()!.canopy.remove();
        }
        airField.at(x, y + 150, z, flow);
        // Where the wind goes, and where it was going anyway.
        const wayX = flow.x / 300 + tiltX * 2 + 0.15 * Math.cos(phase * 7), wayZ = flow.z / 300 + tiltZ * 2 + 0.15 * Math.sin(phase * 7), way = Math.hypot(wayX, wayZ) || 1;
        const dirX = wayX / way, dirZ = wayZ / way, tip = Math.max(0, tiltX * dirX + tiltZ * dirZ), [shortest, longest] = LYING;
        this.list.push({
            canopy, x, y: y + HARNESS * canopy.figure.scale, z, dirX, dirZ, yaw, phase, tip, tipping: 0.2, fill: 1, pulled: 0, age: 0,
            end: shortest + (longest - shortest) * ((phase * 13.7) % 1),
        });
    }
    /** @param dt Seconds at match speed */
    update(dt: number, time: number): void {
        const { list } = this;
        for (let i = list.length - 1; i >= 0; i--) {
            const one = list[i];
            one.age += dt;
            if (!one.canopy.isThere) {
                list.splice(i, 1);
            }
            else if (one.age > one.end + LEAVING) {
                one.canopy.remove();
                list.splice(i, 1);
            }
            else if (dt > 0) {
                this.move(one, dt, time);
            }
        }
    }
    clear(): void {
        for (const { canopy } of this.list.splice(0)) {
            if (canopy.isThere) {
                canopy.remove();
            }
        }
    }
    private move(one: Fallen, dt: number, time: number): void {
        const { ground, view } = this.ctx, { canopy: { figure }, dirX, dirZ, phase, age } = one, { scale } = figure, long = LENGTH * scale;
        // Where the middle of its cloth is.
        const out = Math.sin(one.tip) * long * 0.7, high = Math.cos(one.tip) * long * 0.7, topX = one.x + dirX * out, topZ = one.z + dirZ * out;
        airField.at(topX, one.y + high + 12, topZ, flow);
        const along = flow.x * dirX + flow.z * dirZ, speed = Math.hypot(flow.x, flow.z), storm = Math.min(1.6, Math.max(0, along) / STORM);
        const floor = ground.floorY(one.x, one.z, one.y), far = ground.floorY(topX, topZ, one.y);
        const most = Math.PI / 2 + Math.max(-0.6, Math.min(0.6, Math.atan2(floor + LOW - far, Math.max(20, long * 0.7))));
        for (let rest = dt; rest > 1e-6; rest -= 0.034) {
            const step = Math.min(0.034, rest);
            one.tipping += ((GRAVITY / long) * 0.8 * Math.sin(one.tip + ASIDE) + PUSH * storm * storm * Math.max(0, Math.cos(one.tip)) - DRAG * one.tipping) * step;
            one.tip += one.tipping * step;
        }
        if (one.tip > most) {
            one.tip = most;
            one.tipping = 0;
        }
        const over = one.tip / most, isLying = over > 0.97;
        // A strong wind blows into it again, now more and now less.
        const sail = soft(FILLING, FULL, Math.max(along, 0.6 * speed)) * (0.55 + 0.25 * Math.sin(time * 5.1 + phase) + 0.2 * Math.sin(time * 8.3 + phase * 3));
        const held = 1 - soft(one.end - 5, one.end, age), leaving = soft(one.end, one.end + LEAVING, age);
        const goal = over < 0.35 ? 1 : Math.max(FLAT, sail * 0.62 * held * (1 - 0.6 * soft(3, 9, age)));
        one.fill += (goal - one.fill) * (1 - Math.exp(-dt / EMPTYING));
        if (isLying && age > HELD && along > FILLING && one.pulled < FURTHEST) {
            const way = (along - FILLING) * PULLED * dt * (1 - one.pulled / FURTHEST);
            one.x += dirX * way;
            one.z += dirZ * way;
            one.pulled += way;
        }
        // The cords go slack while it falls.
        one.y = floor + LOW + (HARNESS * scale - LOW) * (1 - soft(0.2, 0.95, over));
        if (!view.contains(one.x, one.y, one.z, 80)) {
            figure.isVisible = false;
            return;
        }
        figure.isVisible = true;
        figure.face(one.yaw);
        const cos = Math.cos(one.yaw), sin = Math.sin(one.yaw);
        turn.setFromAxisAngle(axis.set(dirZ, 0, -dirX), one.tip);
        figure.turn.premultiply(turn);
        down.copy(UP).applyQuaternion(figure.turn).multiplyScalar(HARNESS * scale);
        // Half of its thickness is above the ground, and at last it goes below it.
        const thick = one.fill * long * 0.45 * soft(0.5, 1, over);
        figure.place.set(one.x - down.x, one.y - down.y + thick * 0.55 - leaving * (thick + 8), one.z - down.z);
        const flutter = Math.min(0.05, speed / 9000) * Math.sin(time * 11 + phase * 2);
        one.canopy.shape(1 - 0.1 * over + flutter, one.fill + (isLying ? flutter * 0.5 : 0), 1 - 0.12 * over - flutter, dirX * cos - dirZ * sin, dirX * sin + dirZ * cos, time, false);
    }
}
