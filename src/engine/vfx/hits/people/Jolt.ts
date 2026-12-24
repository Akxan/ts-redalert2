import { FRAME } from "../../gore/doll/Skeleton";
import { multiply, rotateBack, setAxisAngle, type Numbers } from "../../gore/doll/turns";
import type { Limbs } from "./Limbs";
/** Which part of him was struck. Of animals the belly is the middle and the hips are the hindquarters. */
export enum Spot {
    Head = 0,
    Shoulder = 1,
    Arm = 2,
    Chest = 3,
    Belly = 4,
    Hip = 5,
    Leg = 6,
    Back = 7
}
/** What gives way: rounds per second times 2 pi, how fast it calms down, radians at most, and how far it goes by itself. */
interface Joint {
    readonly stiffness: number;
    readonly damping: number;
    readonly most: number;
}
const JOINTS: readonly Joint[] = [
    { stiffness: 15, damping: 0.55, most: 0.35 },
    { stiffness: 13.5, damping: 0.45, most: 0.8 },
    { stiffness: 17, damping: 0.35, most: 0.95 },
    { stiffness: 12, damping: 0.4, most: 1.3 },
    { stiffness: 12, damping: 0.4, most: 1.3 },
];
const HIPS = 0;
const CHEST = 1;
const HEAD = 2;
const ARMS = 3;
/** Radians per second that a hit of full force gives. */
const KICK = 15;
/** Radians below which nobody sees it any more. */
const STILL = 0.004;
/**
 * The first answer of a body to every single hit, whatever else it does: what was struck jerks away and swings back.
 * Turns are kept as vectors along their axis, seen from what the part hangs on.
 */
export class Jolt {
    isStill = true;
    private readonly turn = new Float32Array(JOINTS.length * 3);
    private readonly speed = new Float32Array(JOINTS.length * 3);
    private readonly parts: readonly number[];
    constructor(private readonly limbs: Limbs) {
        const { hips, chest, head, neck, arms } = limbs;
        this.parts = [hips, chest, neck >= 0 ? neck : head, arms[0]?.upper ?? -1, arms[1]?.upper ?? -1];
    }
    /**
     * @param frames Where his parts are, seen from his place
     * @param px, pz Way of the blow in the same space, a unit vector, @param py and how much of it goes down
     * @param side 1 = his right side was hit, -1 = his left one, 0 = the middle
     * @param force 1 = a hard hit
     */
    strike(frames: Float32Array, spot: Spot, side: number, px: number, py: number, pz: number, force: number): void {
        const kick = KICK * force, [hips, chest, head, twist, arms] = SHARES[spot];
        // Around the axis across the blow, and around the upright one if it hits a side. A blow that comes down folds him.
        this.push(HIPS, frames, pz * hips * kick, twist * side * px * kick * 0.25, -px * hips * kick);
        this.push(CHEST, frames, pz * chest * kick, twist * side * px * kick * 1.3, -px * chest * kick - Math.max(0, -py) * 0.8 * kick);
        this.push(HEAD, frames, pz * head * kick, twist * side * px * kick * 0.5, -px * head * kick - Math.max(0, -py) * 0.6 * kick);
        for (let i = 0; i < 2; i++) {
            const isStruck = side === (i ? 1 : -1), much = (isStruck ? 1.6 : 0.7) * arms * kick, out = i ? -1 : 1;
            // The arm that was hit is torn away, the other one flies out for balance.
            this.push(ARMS + i, frames, pz * much + out * 0.5 * much, 0, isStruck && spot !== Spot.Chest ? px * much : -px * much);
        }
        this.isStill = false;
    }
    /** Shakes him all over, for blasts and current. */
    rattle(force: number, next: () => number): void {
        for (let i = 0; i < this.speed.length; i++) {
            this.speed[i] += (next() - 0.5) * 2 * KICK * force * (i < 3 ? 0.3 : 1);
        }
        this.isStill = false;
    }
    update(dt: number): void {
        if (this.isStill) {
            return;
        }
        const { turn, speed } = this;
        let most = 0;
        for (let rest = Math.min(dt, 0.1); rest > 1e-5; rest -= STEP) {
            const step = Math.min(rest, STEP);
            for (let joint = 0; joint < JOINTS.length; joint++) {
                const { stiffness: w, damping } = JOINTS[joint];
                for (let i = joint * 3; i < joint * 3 + 3; i++) {
                    speed[i] += (-w * w * turn[i] - 2 * damping * w * speed[i]) * step;
                    turn[i] += speed[i] * step;
                }
            }
        }
        for (let i = 0; i < turn.length; i++) {
            most = Math.max(most, Math.abs(turn[i]), Math.abs(speed[i]) * 0.05);
        }
        if (most < STILL) {
            turn.fill(0);
            speed.fill(0);
            this.isStill = true;
        }
    }
    /** @param share How much of it shows, @param isLying The trunk cannot go into the ground then */
    apply(turns: Float32Array, share: number, isLying: boolean): void {
        if (this.isStill) {
            return;
        }
        const { turn, parts } = this;
        for (let joint = 0; joint < parts.length; joint++) {
            const part = parts[joint], i = joint * 3;
            if (part < 0 || (isLying && joint === HIPS)) {
                continue;
            }
            const x = turn[i], y = turn[i + 1], z = isLying && joint === CHEST ? Math.max(0, turn[i + 2]) : turn[i + 2], length = Math.sqrt(x * x + y * y + z * z);
            if (length > STILL) {
                const angle = Math.min(JOINTS[joint].most, length) * share;
                setAxisAngle(swing, 0, x / length, y / length, z / length, angle);
                multiply(swing, 0, turns, part * 4, turns, part * 4);
            }
        }
    }
    /** @param x, y, z Turn per second seen from his place */
    private push(joint: number, frames: Float32Array, x: number, y: number, z: number): void {
        const part = this.parts[joint];
        if (part < 0) {
            return;
        }
        const { parents } = this.limbs, parent = parents[part], { speed, turn } = this, { most } = JOINTS[joint], at = joint * 3;
        if (parent >= 0) {
            rotateBack(frames, parent * FRAME + 3, x, y, z, way, 0);
        }
        else {
            way[0] = x;
            way[1] = y;
            way[2] = z;
        }
        const left = Math.max(0.15, 1 - Math.hypot(turn[at], turn[at + 1], turn[at + 2]) / most);
        for (let i = 0; i < 3; i++) {
            speed[at + i] += way[i] * left;
        }
    }
}
const STEP = 1 / 90;
const way: Numbers = new Float64Array(3), swing: Numbers = new Float64Array(4);
/** How far the hips, the breast and the head bend back, how much he is twisted, and how much his arms fly. Less than 0 is forwards. */
const SHARES: Record<Spot, readonly [hips: number, chest: number, head: number, twist: number, arms: number]> = {
    [Spot.Head]: [0, 0.35, 1.35, 0.4, 0.5],
    [Spot.Shoulder]: [0.1, 0.35, -0.2, 1.1, 0.6],
    [Spot.Arm]: [0, 0.1, 0.1, 0.7, 1.1],
    [Spot.Chest]: [0.15, 0.6, -0.55, 0.25, 0.7],
    [Spot.Belly]: [-0.1, -0.75, -0.4, 0.1, 0.75],
    [Spot.Hip]: [-0.3, -0.35, 0.1, 0.6, 0.45],
    [Spot.Leg]: [-0.35, -0.3, 0.1, 0.3, 0.45],
    [Spot.Back]: [0.2, 0.85, 0.8, 0.2, 0.9],
};
