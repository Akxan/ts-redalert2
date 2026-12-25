import { multiply, setAxisAngle } from "../../gore/doll/turns";
import { Spot } from "./Jolt";
import { solve, type Key, type Solved } from "./Key";
import { slerp, type Limbs } from "./Limbs";
import { Mode } from "./Mode";
import { ON_KNEE } from "./uprightActs";
/** Ways to hold oneself because something hurts, with the hand that has no weapon. */
const HOLDS = {
    head: { head: [6, 12, -8], chest: [0, 5, 0], left: [6, 41, 9, -0.3, 0.2, 1] },
    breast: { chest: [-6, 9, 0], head: [0, 6, 0], left: [12, 12, -5] },
    belly: { chest: [0, 19, 0], head: [0, 4, 0], left: [12, -3, -1] },
    /** The other arm is hurt: it sinks, and he presses his hand on it. */
    other: { chest: [-10, 6, 6], head: [-8, 8, 6], left: [9, 17, -13, 0.4, -0.6, 1], right: [6, -8, 15], weapon: [0, 34, 0] },
    /** The arm itself is hurt and hangs in front of him. */
    own: { chest: [8, 6, -7], head: [6, 6, -4], left: [8, -6, 6, -0.6, -0.8, 0.7] },
    thigh: { chest: [4, 20, -8], head: [0, -4, 0], left: [11, -12, 6] },
} satisfies Record<string, Key>;
const NAMES = Object.keys(HOLDS) as (keyof typeof HOLDS)[];
/** Down on one knee, bent over: he cannot stand any more. */
const KNEELING: Key = { ...ON_KNEE, chest: [0, 28, 0], head: [0, 20, 0], left: [12, -4, -1], right: [15, -8, 12], weapon: [0, 24, 0] };
const SPOTS = 8;
/** Seconds after which a third of a pain is left, and what a wound still does then to somebody who is fresh otherwise. */
const PAIN = 7;
const DULL = 0.4;
/** Percent of health below which he gets weak, and at which he can hardly go on. */
const FRESH = 60;
const SPENT = 12;
/** The same below which he goes down on a knee as soon as nobody wants anything from him, and seconds until then. */
const KNEE = 27;
const PATIENCE = 0.9;
/** Share per second with which he changes how he holds himself, and lets go to use his weapon. */
const CHANGING = 5;
const LETTING_GO = 14;
const FAINT = 0.02;
/** Degrees to the outside by which a leg lies that he cannot use. */
const SPLAYED = 9;
const DEGREE = Math.PI / 180;
/** What stays of the hits on one body: where it hurts, how weak he is, and how that shows in everything that he does. */
export class Harm {
    /** 0 to 1 for every place, left and right: how badly it is wounded until he is healed, and how much it hurts right now. */
    private readonly wounds = new Float32Array(SPOTS * 2);
    private readonly pain = new Float32Array(SPOTS * 2);
    /** Seconds that a blast still rings in his head, and that current runs through him. */
    dazed = 0;
    shaken = 0;
    /** 0 to 1, how far he has gone down on his knee. */
    kneel = 0;
    /** World units that he sways away from his place. */
    x = 0;
    z = 0;
    /** 0 to 1. */
    weakness = 0;
    private health = 100;
    private readonly weights = new Float32Array(NAMES.length);
    private readonly solved: readonly Solved[];
    private readonly kneeling?: Solved;
    private idle = 0;
    private time: number;
    /** What the leg that hurts does to the trunk right now: units that he sinks, and radians that he leans to the right. */
    private sink = 0;
    private lean = 0;
    private isLimping = false;
    /** @param phase 0 to 1, so that not everybody breathes at the same time */
    constructor(private readonly limbs: Limbs, phase: number) {
        this.time = phase * 10;
        const { isHuman } = limbs;
        // A model that holds nothing in its right hand has no better one: they all use the left one.
        this.solved = isHuman ? NAMES.map((name) => find(limbs, HOLDS[name])) : [];
        this.kneeling = isHuman ? find(limbs, KNEELING) : undefined;
    }
    /** Nothing of all this is to be seen. */
    get isNone(): boolean {
        return !this.isHurt && !this.dazed && !this.shaken && !this.kneel && !this.x && !this.z && this.weights.every((weight) => !weight);
    }
    /** @param side 1 = right, -1 = left, 0 = the middle */
    strike(spot: Spot, side: number, force: number): void {
        const at = spot * 2 + (side > 0 ? 1 : 0);
        this.wounds[at] = Math.min(1, this.wounds[at] + 0.25 + 0.6 * force);
        this.pain[at] = Math.max(this.pain[at], 0.45 + 0.55 * force);
    }
    /** How much a place hurts, on the side where it is worse. */
    feel(spot: Spot): number {
        return Math.max(this.feelAt(spot, -1), this.feelAt(spot, 1));
    }
    /** @param health Percent that he has now. The share of his wounds that this takes away is gone. */
    heal(health: number): void {
        const missing = 100 - this.health, share = missing > 0 ? Math.max(0, 100 - health) / missing : 0;
        for (let i = 0; i < this.wounds.length; i++) {
            this.wounds[i] = this.wounds[i] * share < FAINT ? 0 : this.wounds[i] * share;
        }
        this.health = health;
    }
    /** @param isBusy He needs both hands */
    update(dt: number, mode: Mode, isBusy: boolean, health: number): void {
        const { pain, weights, isLimping } = this;
        this.health = health;
        this.time += dt;
        this.dazed = Math.max(0, this.dazed - dt);
        this.shaken = Math.max(0, this.shaken - dt);
        this.weakness += (Math.min(1, Math.max(0, (FRESH - health) / (FRESH - SPENT))) - this.weakness) * (1 - Math.exp(-dt * 2));
        const less = Math.exp(-dt / PAIN);
        for (let i = 0; i < pain.length; i++) {
            pain[i] = pain[i] * less < FAINT ? 0 : pain[i] * less;
        }
        const isOnFeet = mode === Mode.Upright || mode === Mode.Walking;
        this.idle = mode === Mode.Upright && !isBusy ? this.idle + dt : 0;
        const best = isOnFeet && !isBusy ? this.findWorst() : -1;
        for (let i = 0; i < weights.length; i++) {
            weights[i] = near(weights[i], i === best ? 1 : 0, 1 - Math.exp(-dt * (isBusy ? LETTING_GO : CHANGING)));
        }
        this.kneel = near(this.kneel, health < KNEE && this.idle > PATIENCE && this.kneeling ? 1 : 0, 1 - Math.exp(-dt * (this.idle ? 3.5 : 9)));
        const reel = isOnFeet ? Math.min(1, this.dazed / 1.6) : 0, { time } = this;
        this.x = reel * 15 * Math.sin(time * 1.9);
        this.z = reel * 13 * Math.sin(time * 2.6 + 1);
        if (!isLimping) {
            this.sink = this.lean = 0;
        }
    }
    /**
     * Spares the leg that hurts: it is hardly lifted and gives way when it has to carry him.
     * @param feet Places of the feet, seen from his own one. They are changed
     * @returns False if both legs are sound, then nothing is changed
     */
    limp(feet: Float32Array, mode: Mode): boolean {
        const { limbs: { legs, size, ankle, isHuman } } = this;
        this.isLimping = false;
        this.sink = this.lean = 0;
        if (mode !== Mode.Upright && mode !== Mode.Walking) {
            return false;
        }
        for (let i = 0; i < legs.length; i++) {
            // Of an animal the shoulder is the root of a foreleg.
            const { side } = legs[i], isFore = !isHuman && i < 2;
            const much = Math.max(isFore ? this.feelAt(Spot.Shoulder, side) : this.feelAt(Spot.Leg, side), isFore ? 0 : 0.7 * this.feelAt(Spot.Hip, side));
            if (much < 0.08) {
                continue;
            }
            this.isLimping = true;
            const y = i * 3 + 1, up = Math.max(0, feet[y] - ankle);
            if (!isHuman) {
                // Three legs are enough for a dog.
                feet[y] += (mode === Mode.Walking ? 3 + 5 * much - up * 0.4 : 8 * much) * size;
                feet[y - 1] += (isFore ? 5 : 3) * much * size;
                this.sink += (isFore ? 1.5 : 1) * much * size;
                continue;
            }
            if (mode === Mode.Walking) {
                const load = Math.max(0, 1 - up / (7 * size)) * much;
                this.sink += 8 * load * size;
                this.lean += side * 11 * load * DEGREE;
                feet[y] = ankle + up * (1 - 0.72 * much);
                feet[y - 1] *= 1 - 0.3 * much;
            }
            else {
                // He stands on the other one.
                this.sink += 2.5 * much * size;
                this.lean -= side * 5 * much * DEGREE;
                feet[y - 1] += 7 * much * size;
                feet[y + 1] += side * 2 * much * size;
            }
        }
        return this.isLimping;
    }
    /** Changes how he holds himself, after `limp` and before anything that a new hit does. */
    bend(turns: Float32Array, shift: Float32Array, mode: Mode): void {
        const { limbs, solved, weights, weakness, time, kneel, kneeling, dazed, shaken } = this, { hips, chest, head } = limbs;
        const isOnFeet = mode === Mode.Upright || mode === Mode.Walking;
        for (let i = 0; i < solved.length; i++) {
            if (weights[i]) {
                this.hold(solved[i], weights[i], turns);
            }
        }
        if (isOnFeet) {
            shift[1] -= this.sink;
            const breath = weakness * (2 + 3 * weakness) * Math.sin(time * (3.4 + 2.6 * weakness));
            const reel = Math.min(1, dazed / 1.6), stoop = weakness * (mode === Mode.Walking ? 19 : 12) * (1 - kneel) + breath;
            turn(turns, chest, this.lean + reel * 9 * DEGREE * Math.sin(time * 2.3), 0, -(stoop + reel * 9 * Math.sin(time * 1.7 + 2)) * DEGREE);
            turn(turns, head, -this.lean * 0.5 + reel * 12 * DEGREE * Math.sin(time * 1.9 + 1), 0, -(weakness * 8 + reel * 14 * (0.6 + 0.5 * Math.sin(time * 2.9))) * DEGREE);
            shift[1] -= (weakness * 3.5 + reel * 2) * limbs.size;
        }
        else if (mode === Mode.Lying && limbs.isHuman) {
            this.drag(turns);
        }
        if (kneel && kneeling) {
            const s = kneel * kneel * (3 - 2 * kneel);
            for (let part = 0; part < limbs.count; part++) {
                if (kneeling.share[part]) {
                    slerp(turns, part * 4, kneeling.turns, part * 4, s, turns, part * 4);
                }
            }
            for (let i = 0; i < 3; i++) {
                shift[i] += (kneeling.shift[i] - shift[i]) * s;
            }
            // Every breath is hard work.
            turn(turns, chest, 0, 0, -4 * s * Math.sin(time * 5.2) * DEGREE);
        }
        if (shaken) {
            const much = Math.min(1, shaken / 2) * 5 * DEGREE;
            for (let part = 0; part < limbs.count; part++) {
                if (part !== hips) {
                    const swing = Math.sin(time * (62 + (part * 7) % 23) + part * 2.1) * much * (0.4 + 0.6 * Math.max(0, Math.sin(time * 5 + part)));
                    turn(turns, part, part % 2 ? swing : 0, 0, part % 2 ? 0 : swing);
                }
            }
        }
    }
    /** Whoever crawls pulls the leg that hurts along behind him, and both of them when he can hardly go on. His head sinks to the ground then. */
    private drag(turns: Float32Array): void {
        const { limbs: { legs, head, chest }, weakness, time } = this;
        for (const { upper, lower, side } of legs) {
            const much = Math.min(1, Math.max(1.2 * this.feelAt(Spot.Leg, side), 0.8 * this.feelAt(Spot.Hip, side), 1.5 * weakness - 0.5));
            if (much > FAINT) {
                setAxisAngle(swing, 0, 1, 0, 0, side * SPLAYED * DEGREE);
                slerp(turns, upper * 4, swing, 0, much, turns, upper * 4);
                slerp(turns, lower * 4, STRAIGHT, 0, much, turns, lower * 4);
            }
        }
        const breath = weakness * 3 * Math.sin(time * (3.4 + 2.6 * weakness));
        turn(turns, chest, weakness * 6 * DEGREE * Math.sin(time * 1.6), 0, breath * DEGREE);
        turn(turns, head, 0, 0, -(weakness * 26 - breath) * DEGREE);
    }
    /** An arm is laid on the wound, the trunk only bends further than it does anyway. */
    private hold({ turns: wanted, share }: Solved, weight: number, turns: Float32Array): void {
        const { limbs: { count, chest, head } } = this, s = weight * weight * (3 - 2 * weight);
        for (let part = 0; part < count; part++) {
            if (!share[part]) {
                continue;
            }
            if (part === chest || part === head) {
                slerp(STRAIGHT, 0, wanted, part * 4, s, swing, 0);
                multiply(swing, 0, turns, part * 4, turns, part * 4);
            }
            else {
                slerp(turns, part * 4, wanted, part * 4, s, turns, part * 4);
            }
        }
    }
    private get isHurt(): boolean {
        return this.wounds.some((wound) => wound > 0) || this.weakness > FAINT;
    }
    private feelAt(spot: Spot, side: number): number {
        const at = spot * 2 + (side > 0 ? 1 : 0);
        return Math.max(this.pain[at], this.wounds[at] * (DULL + (1 - DULL) * this.weakness));
    }
    /** What he presses his hand on. @returns Index of the way to hold himself, -1 for none */
    private findWorst(): number {
        let worst = LEAST, name: keyof typeof HOLDS | undefined;
        const compare = (much: number, one: keyof typeof HOLDS) => {
            if (much > worst) {
                worst = much;
                name = one;
            }
        };
        compare(this.feel(Spot.Belly), "belly");
        compare(this.feel(Spot.Chest), "breast");
        compare(this.feel(Spot.Head) * 0.85, "head");
        compare(Math.max(this.feelAt(Spot.Arm, 1), this.feelAt(Spot.Shoulder, 1)), "other");
        compare(Math.max(this.feelAt(Spot.Arm, -1), this.feelAt(Spot.Shoulder, -1)), "own");
        compare(Math.max(this.feelAt(Spot.Leg, -1), this.feelAt(Spot.Hip, -1), this.feelAt(Spot.Hip, 1)) * 0.8, "thigh");
        return name ? NAMES.indexOf(name) : -1;
    }
}
/** What hurts less than this needs no hand. */
const LEAST = 0.36;
const STRAIGHT = new Float32Array([0, 0, 0, 1]);
const swing = new Float32Array(4);
/** Moves `value` towards `goal` and lets it arrive. */
function near(value: number, goal: number, share: number): number {
    const next = value + (goal - value) * share;
    return Math.abs(goal - next) < 0.01 ? goal : next;
}
/** Turns a part further, seen from what it hangs on: around the axis ahead, the upright one and the one to the right. */
function turn(turns: Float32Array, part: number, x: number, y: number, z: number): void {
    const angle = Math.sqrt(x * x + y * y + z * z);
    if (part >= 0 && angle > 1e-4) {
        setAxisAngle(swing, 0, x / angle, y / angle, z / angle, angle);
        multiply(swing, 0, turns, part * 4, turns, part * 4);
    }
}
const known = new WeakMap<Limbs, Map<Key, Solved>>();
function find(limbs: Limbs, key: Key): Solved {
    let solutions = known.get(limbs);
    if (!solutions) {
        known.set(limbs, (solutions = new Map()));
    }
    let solved = solutions.get(key);
    if (!solved) {
        solutions.set(key, (solved = solve(limbs, key)));
    }
    return solved;
}
