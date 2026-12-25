import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { METER } from "@/engine/view3d/things/proportions";
const TAU = Math.PI * 2;
/** Swings per second of something one metre high. The higher it is the slower it gets, between these limits. */
const PITCH = 9;
const SLOWEST = 0.55;
const FASTEST = 6.5;
/** How soon it is quiet again: share of the damping that would let it swing not even once. */
const DAMPING = 0.1;
/** Radians from upright, and how little of that nobody sees any more. */
const MOST_LEAN = 0.15;
const STILL = 0.0007;
const MOST = 48;
/** Something as long as this share of its other side only gives way across: a fence. */
const THIN = 0.5;
interface Sway {
    readonly figure: Figure;
    /** How it stands when it is quiet. */
    readonly rest: THREE.Quaternion;
    /** Radians per second of its swing. */
    readonly pace: number;
    /** Which ways it can give, 0 or 1 along the two sides of its model. */
    readonly givesX: number;
    readonly givesZ: number;
    /** Radians, and radians per second, along the axes of the map. */
    leanX: number;
    leanZ: number;
    speedX: number;
    speedZ: number;
}
const tip = new THREE.Quaternion(), axis = new THREE.Vector3();
/** Things that stand on one foot swing when something hits them: trees, poles, signs, lamps and fences. */
export class Swaying {
    private readonly sways = new Map<object, Sway>();
    /**
     * @param dx, dz Way of the blow along the ground, a unit vector
     * @param lean Radians by which it gives way at first
     */
    push(thing: object, figure: Figure, dx: number, dz: number, lean: number): void {
        let sway = this.sways.get(thing);
        if (sway?.figure !== figure) {
            this.release(thing);
            if (this.sways.size >= MOST) {
                return;
            }
            const [minX, , minZ, maxX, maxY, maxZ] = figure.model.def.bounds, wide = maxX - minX, long = maxZ - minZ, isFence = figure.model.def.kind === "wall";
            const pace = TAU * Math.min(FASTEST, Math.max(SLOWEST, PITCH * METER / Math.max(1, maxY * figure.scale)));
            this.sways.set(thing, (sway = {
                figure, rest: figure.turn.clone(), pace, givesX: isFence && wide > long * THIN ? 0 : 1, givesZ: isFence && long > wide * THIN ? 0 : 1,
                leanX: 0, leanZ: 0, speedX: 0, speedZ: 0,
            }));
        }
        sway.speedX += dx * lean * sway.pace * sway.givesX;
        sway.speedZ += dz * lean * sway.pace * sway.givesZ;
    }
    /** @param isThere Whether a figure still shows its thing */
    update(dt: number, isThere: (thing: object, figure: Figure) => boolean): void {
        for (const [thing, sway] of this.sways) {
            if (!isThere(thing, sway.figure)) {
                this.sways.delete(thing);
            }
            else if (dt > 0) {
                swing(sway, dt);
                const lean = Math.hypot(sway.leanX, sway.leanZ);
                if (lean + Math.hypot(sway.speedX, sway.speedZ) / sway.pace < STILL) {
                    this.release(thing);
                }
                else if (lean > 0) {
                    tip.setFromAxisAngle(axis.set(sway.leanZ / lean, 0, -sway.leanX / lean), Math.min(MOST_LEAN, lean));
                    sway.figure.turn.copy(tip).multiply(sway.rest);
                }
            }
        }
    }
    clear(): void {
        [...this.sways.keys()].forEach((thing) => this.release(thing));
    }
    private release(thing: object): void {
        const sway = this.sways.get(thing);
        if (sway) {
            sway.figure.turn.copy(sway.rest);
            this.sways.delete(thing);
        }
    }
}
/** The exact way of a spring, however long the frame was. */
function swing(sway: Sway, dt: number): void {
    const { pace } = sway, slowing = DAMPING * pace, rate = pace * Math.sqrt(1 - DAMPING * DAMPING), left = Math.exp(-slowing * dt), cos = Math.cos(rate * dt), sin = Math.sin(rate * dt);
    const next = (lean: number, speed: number): [number, number] => {
        const share = (speed + slowing * lean) / rate, now = left * (lean * cos + share * sin);
        return [now, left * rate * (share * cos - lean * sin) - slowing * now];
    };
    [sway.leanX, sway.speedX] = next(sway.leanX, sway.speedX);
    [sway.leanZ, sway.speedZ] = next(sway.leanZ, sway.speedZ);
}
