import type { Figure } from "@/engine/view3d/model/Figure";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import type { VfxRandom } from "../../core/VfxRandom";
import { FRAME } from "../../gore/doll/Skeleton";
import { mix, multiply, relate, rotate, rotateBack, setAxisAngle } from "../../gore/doll/turns";
import type { Limbs } from "./Limbs";
/** World units per second at which it flies out of his hand, along the way of the blow and up. */
const AWAY = [25, 95] as const;
const UP = [30, 110] as const;
/** Half its thickness: it comes to lie on its side. */
const THIN = 3.5;
/** Share of its speed with which it hops up once. */
const HOP = 0.24;
/** Seconds in which his hand closes around it again. */
const GRASP = 0.22;
/** Speed in world units per second with which a weapon hits the ground as hard as it can. */
const HARD = 330;
/** The weapon that somebody has lost: it falls beside him, lies there, and comes back into his hand. It is the one of his model all the time. */
export class LostWeapon {
    isLost = false;
    /** 0 to 1, how hard it has just hit the ground. Whoever reads it clears it. */
    impact = 0;
    /** Middle of its grip in the world, its speed, and how it is turned: when he lost it, now, and when it lies there. */
    readonly place = new Float64Array(3);
    private readonly speed = new Float64Array(3);
    private readonly first = new Float64Array(4);
    private readonly now = new Float64Array(4);
    private readonly lying = new Float64Array(4);
    /** Seconds since then, and until it is down for the first time. */
    private time = 0;
    private fall = 1;
    private hasHopped = false;
    private isTaken = false;
    /** 1 = on its own, 0 = in his hand. */
    private share = 1;
    /** @param dx, dz Way of the blow */
    drop({ place, scale, turn }: Figure, frames: Float32Array, { weapon }: Limbs, dx: number, dz: number, random: VfxRandom): void {
        const from = weapon * FRAME;
        setWhole(turn);
        rotate(whole, 0, frames[from] * scale, frames[from + 1] * scale, frames[from + 2] * scale, spot, 0);
        this.place[0] = place.x + spot[0];
        this.place[1] = place.y + spot[1];
        this.place[2] = place.z + spot[2];
        multiply(whole, 0, frames, from + 3, this.first, 0);
        const { speed } = this, away = random.range(...AWAY), up = random.range(...UP), height = Math.max(1, spot[1]);
        speed[0] = dx * away + random.spread(25);
        speed[1] = up;
        speed[2] = dz * away + random.spread(25);
        this.fall = (up + Math.sqrt(up * up + 2 * GRAVITY * height)) / GRAVITY;
        // On either of its sides, and about the way it pointed.
        rotate(this.first, 0, 1, 0, 0, spot, 0);
        setAxisAngle(this.lying, 0, 0, 1, 0, Math.atan2(-spot[2], spot[0]) + random.spread(0.9));
        setAxisAngle(side, 0, 1, 0, 0, random.sign() * Math.PI / 2);
        multiply(this.lying, 0, side, 0, this.lying, 0);
        this.now.set(this.first);
        this.time = this.impact = 0;
        this.share = 1;
        this.isLost = true;
        this.hasHopped = this.isTaken = false;
    }
    /** He reaches for it. */
    take(): void {
        this.isTaken = true;
    }
    /** Puts it where it is now. @param frames Where his parts are, @param turns Get what this makes of it */
    show({ place, scale, turn, pose }: Figure, frames: Float32Array, { weapon, parents, skeleton: { pivots } }: Limbs, turns: Float32Array, dt: number): void {
        this.move(dt, place.y + THIN * scale);
        if (this.isTaken) {
            this.share -= dt / GRASP;
            if (this.share <= 0) {
                this.isLost = false;
                pose.shift(weapon, 0, 0, 0);
                return;
            }
        }
        // Everything as he sees it.
        const from = weapon * FRAME, hand = parents[weapon] * FRAME, share = this.share * this.share * (3 - 2 * this.share);
        setWhole(turn);
        rotateBack(whole, 0, (this.place[0] - place.x) / scale, (this.place[1] - place.y) / scale, (this.place[2] - place.z) / scale, spot, 0);
        relate(whole, 0, this.now, 0, seen, 0);
        for (let i = 0; i < 3; i++) {
            spot[i] = frames[from + i] + (spot[i] - frames[from + i]) * share;
        }
        mix(frames, from + 3, seen, 0, share, seen, 0);
        relate(frames, hand + 3, seen, 0, turns, weapon * 4);
        rotateBack(frames, hand + 3, spot[0] - frames[hand], spot[1] - frames[hand + 1], spot[2] - frames[hand + 2], spot, 0);
        pose.shift(weapon, spot[0] - pivots[weapon * 3], spot[1] - pivots[weapon * 3 + 1], spot[2] - pivots[weapon * 3 + 2]);
    }
    private move(dt: number, floor: number): void {
        const { place, speed } = this;
        this.time += dt;
        const share = Math.min(1, this.time / this.fall);
        mix(this.first, 0, this.lying, 0, share * share * (3 - 2 * share), this.now, 0);
        if (!speed[0] && !speed[1] && !speed[2]) {
            return;
        }
        speed[1] -= GRAVITY * dt;
        for (let i = 0; i < 3; i++) {
            place[i] += speed[i] * dt;
        }
        if (place[1] <= floor && speed[1] < 0) {
            place[1] = floor;
            this.impact = Math.min(1, -speed[1] / HARD);
            if (this.hasHopped) {
                speed.fill(0);
                return;
            }
            this.hasHopped = true;
            speed[0] *= 0.35;
            speed[1] *= -HOP;
            speed[2] *= 0.35;
        }
    }
}
function setWhole({ x, y, z, w }: Figure["turn"]): void {
    whole[0] = x;
    whole[1] = y;
    whole[2] = z;
    whole[3] = w;
}
const whole = new Float64Array(4), spot = new Float64Array(3), side = new Float64Array(4), seen = new Float64Array(4);
