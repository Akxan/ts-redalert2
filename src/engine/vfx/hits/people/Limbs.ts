import { FRAME, getSkeleton, type Skeleton } from "../../gore/doll/Skeleton";
import { multiply, relate, rotate, rotateBack, setAxisAngle, setFromAxes, type Numbers } from "../../gore/doll/turns";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
/** An arm or a leg: the numbers of its parts. */
export interface Limb {
    readonly upper: number;
    readonly lower: number;
    /** Hand or foot, -1 where the forearm or the shin ends in one. */
    readonly end: number;
    /** What it hangs on. */
    readonly root: number;
    readonly upperLength: number;
    readonly lowerLength: number;
    /** 1 = right, -1 = left. */
    readonly side: 1 | -1;
}
/** Heights of the hips of a soldier who stands straight, and of the hindquarters of a dog. */
const SOLDIER = 50;
const DOG = 34.4;
/** Length of a hand below the wrist compared to the forearm, for models that have none. */
const HAND = 1.05;
const REST = [0, 0, 0, 1];
const NOWHERE = [0, 0, 0];
/** Straight legs would snap: nobody stretches a limb further than this. */
const STRETCHED = 0.992;
/** The body of a model with everything that one has to know to move its limbs, by the names of its parts. */
export class Limbs {
    readonly count: number;
    readonly parents: Int8Array;
    /** Where everything hangs on: the hips of people, the hindquarters of animals. */
    readonly hips = 0;
    readonly chest: number;
    readonly neck: number;
    readonly head: number;
    readonly weapon: number;
    /** Left and right, none on animals. */
    readonly arms: readonly Limb[];
    /** Left and right, of animals the forelegs first. */
    readonly legs: readonly Limb[];
    readonly isHuman: boolean;
    /** For every part the same one on the other side. */
    readonly mirror: Int8Array;
    /** Height of the ankles above the ground, and of the hips while he stands straight. */
    readonly ankle: number;
    readonly waist: number;
    /** Compared to a soldier or to a dog. */
    readonly size: number;
    /** Where the feet and the hips are while he stands and waits: x, y, z of each of them. */
    readonly stance: Float32Array;
    readonly middle = new Float32Array(3);
    /** Places and turns of all parts seen from his place, see `measure`. */
    readonly frames: Float32Array;
    constructor(readonly skeleton: Skeleton) {
        const { count, parents, pivots, names, isHuman } = skeleton;
        this.count = count;
        this.parents = parents;
        this.isHuman = isHuman;
        this.chest = skeleton.find(isHuman ? "chest" : "front");
        this.neck = skeleton.find("neck");
        this.head = skeleton.find("head");
        this.weapon = skeleton.find("weapon");
        const height = (part: number): number => part < 0 ? 0 : pivots[part * 3 + 1] + height(parents[part]);
        const long = (part: number) => Math.hypot(pivots[part * 3], pivots[part * 3 + 1], pivots[part * 3 + 2]);
        const limb = (upper: string, lower: string, end: string, side: string): Limb[] => {
            const [a, b, c] = [upper, lower, end].map((name) => skeleton.find(name + side));
            return a < 0 || b < 0 ? [] : [{
                upper: a, lower: b, end: c, root: Math.max(0, parents[a]), side: side.endsWith("R") ? 1 : -1, upperLength: long(b),
                lowerLength: c >= 0 ? long(c) : end === "hand" ? long(b) * HAND : height(b),
            }];
        };
        this.arms = [...limb("arm", "fore", "hand", "L"), ...limb("arm", "fore", "hand", "R")];
        this.legs = (isHuman ? ["L", "R"] : ["FL", "FR", "RL", "RR"]).flatMap((side) => limb("thigh", "shin", "foot", side));
        this.mirror = Int8Array.from(names, (name, part) => {
            const other = name.endsWith("L") ? name.slice(0, -1) + "R" : name.endsWith("R") ? name.slice(0, -1) + "L" : name, there = names.indexOf(other);
            return there < 0 ? part : there;
        });
        this.waist = height(0);
        this.ankle = this.legs[0]?.end >= 0 ? height(this.legs[0].end) : 0;
        this.size = isHuman ? this.waist / SOLDIER : this.legs.length ? this.waist / DOG : 1;
        this.frames = skeleton.createFrames();
        this.stance = new Float32Array(this.legs.length * 3);
        const clip = skeleton.clip("Ready"), bearing = skeleton.createBearing();
        if (clip) {
            skeleton.read(clip, 0, bearing);
        }
        this.measure(bearing.turns, bearing.shift);
        this.legs.forEach((leg, i) => this.findEnd(leg, this.stance, i * 3));
        this.middle.set(this.frames.subarray(0, 3));
    }
    /** Where a hand or a foot is, after `measure`. */
    findEnd({ lower, lowerLength }: Limb, out: Numbers, at: number): void {
        const { frames } = this, from = lower * FRAME;
        rotate(frames, from + 3, 0, -lowerLength, 0, out, at);
        for (let i = 0; i < 3; i++) {
            out[at + i] += frames[from + i];
        }
    }
    /** Works out where all parts are, for `frames`. */
    measure(turns: Float32Array, shift: Float32Array): void {
        placed.turns = turns;
        placed.shift = shift;
        this.skeleton.place(placed as { turns: Float32Array; shift: Float32Array }, REST, NOWHERE, NOWHERE, this.frames);
    }
    /** The same for the hips only, which is enough for the legs. */
    measureHips(turns: Float32Array, shift: Float32Array): void {
        const { frames, skeleton: { pivots } } = this;
        for (let i = 0; i < 3; i++) {
            frames[i] = pivots[i] + shift[i];
        }
        for (let i = 0; i < 4; i++) {
            frames[3 + i] = turns[i];
        }
    }
    /**
     * Bends an arm or a leg so that its end comes to a place.
     * @param x, y, z The place, seen from his own one, after `measure`
     * @param hx, hy, hz Direction to which the elbow or the knee points, seen in the same way
     * @param turns Gets the turns of both parts
     */
    reach(limb: Limb, x: number, y: number, z: number, hx: number, hy: number, hz: number, turns: Float32Array): void {
        const { frames, skeleton: { pivots } } = this, { upper, lower, root, upperLength: a, lowerLength: b } = limb, from = root * FRAME;
        rotateBack(frames, from + 3, x - frames[from], y - frames[from + 1], z - frames[from + 2], goal, 0);
        rotateBack(frames, from + 3, hx, hy, hz, hint, 0);
        bend(goal[0] - pivots[upper * 3], goal[1] - pivots[upper * 3 + 1], goal[2] - pivots[upper * 3 + 2], a, b, hint, this.legs.includes(limb));
        for (let i = 0; i < 4; i++) {
            turns[upper * 4 + i] = bent[i];
            turns[lower * 4 + i] = bent[4 + i];
        }
    }
    /** Puts a foot down flat, whatever its leg does. @param heading Radians to the left, @param toe and by which its toes point up */
    plant(leg: Limb, heading: number, toe: number, share: number, turns: Float32Array): void {
        setAxisAngle(level, 0, 0, 1, 0, heading);
        setAxisAngle(pitch, 0, 0, 0, 1, toe);
        multiply(level, 0, pitch, 0, level, 0);
        this.hold(leg, level, 0, share, turns);
    }
    /** Turns a foot as it is given, seen from his place, whatever its leg does. */
    hold({ upper, lower, end: foot, root }: Limb, turn: Numbers, at: number, share: number, turns: Float32Array): void {
        if (foot < 0) {
            return;
        }
        multiply(this.frames, root * FRAME + 3, turns, upper * 4, chain, 0);
        multiply(chain, 0, turns, lower * 4, chain, 0);
        // Seen from the shin.
        relate(chain, 0, turn, at, sole, 0);
        slerp(turns, foot * 4, sole, 0, share, turns, foot * 4);
    }
}
const placed: { turns?: Float32Array; shift?: Float32Array } = {};
const goal = new Float64Array(3), hint = new Float64Array(3), bent = new Float64Array(8), chain = new Float64Array(4), level = new Float64Array(4), sole = new Float64Array(4), pitch = new Float64Array(4);
const ax = [0, 0, 0], ay = [0, 0, 0], az = [0, 0, 0];
/** The turns of both parts of a limb for the way from its root to its end. @param toHint Side of the joint between them */
function bend(x: number, y: number, z: number, a: number, b: number, toHint: Numbers, isKnee: boolean): void {
    const length = Math.hypot(x, y, z) || 1, d = Math.max(Math.abs(a - b) + 0.5, Math.min(length, (a + b) * STRETCHED));
    const dx = x / length, dy = y / length, dz = z / length, share = toHint[0] * dx + toHint[1] * dy + toHint[2] * dz;
    let ox = toHint[0] - dx * share, oy = toHint[1] - dy * share, oz = toHint[2] - dz * share;
    const wide = Math.hypot(ox, oy, oz);
    if (wide > 1e-4) {
        ox /= wide;
        oy /= wide;
        oz /= wide;
    }
    else {
        ox = -dy;
        oy = dx;
        oz = 0;
    }
    const along = (a * a - b * b + d * d) / (2 * d), off = Math.sqrt(Math.max(0, a * a - along * along));
    const ux = (dx * along + ox * off) / a, uy = (dy * along + oy * off) / a, uz = (dz * along + oz * off) / a;
    const lx = (dx * (d - along) - ox * off) / b, ly = (dy * (d - along) - oy * off) / b, lz = (dz * (d - along) - oz * off) / b;
    const cos = Math.min(1, Math.max(-1, ux * lx + uy * ly + uz * lz)), side = isKnee ? 1 : -1;
    // The front of a thigh is where the knee points, the front of an upper arm is where the forearm goes.
    const s = ox * ux + oy * uy + oz * uz, fx = (ox - ux * s) * side, fy = (oy - uy * s) * side, fz = (oz - uz * s) * side, front = Math.hypot(fx, fy, fz) || 1;
    ax[0] = fx / front;
    ax[1] = fy / front;
    ax[2] = fz / front;
    ay[0] = -ux;
    ay[1] = -uy;
    ay[2] = -uz;
    az[0] = ax[1] * ay[2] - ax[2] * ay[1];
    az[1] = ax[2] * ay[0] - ax[0] * ay[2];
    az[2] = ax[0] * ay[1] - ax[1] * ay[0];
    setFromAxes(bent, 0, ax, ay, az);
    setAxisAngle(bent, 4, 0, 0, 1, Math.acos(cos) * (isKnee ? -1 : 1));
}
/** Like `mix` of the turns, but without a call per number: this runs for every part of everybody who is hit. */
export function slerp(a: Numbers, i: number, b: Numbers, j: number, share: number, out: Numbers, o: number): void {
    const near = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -share : share, rest = 1 - share;
    const x = a[i] * rest + b[j] * near, y = a[i + 1] * rest + b[j + 1] * near, z = a[i + 2] * rest + b[j + 2] * near, w = a[i + 3] * rest + b[j + 3] * near;
    const scale = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
    out[o] = x * scale;
    out[o + 1] = y * scale;
    out[o + 2] = z * scale;
    out[o + 3] = w * scale;
}
/** By the parts of a model: whoever has lost his helmet keeps his body. */
const known = new WeakMap<object, Limbs>();
export function getLimbs(model: LoadedModel): Limbs {
    const { def: { parts } } = model;
    let limbs = known.get(parts);
    if (!limbs) {
        known.set(parts, (limbs = new Limbs(getSkeleton(model))));
    }
    return limbs;
}
