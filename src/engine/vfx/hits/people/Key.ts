import { FRAME } from "../../gore/doll/Skeleton";
import { multiply, rotate, setAxisAngle } from "../../gore/doll/turns";
import type { Limbs } from "./Limbs";
/** Ahead, up and to the right, in units of the models: a soldier is 114 high. */
export type Place = readonly [ahead: number, up: number, right: number];
/** Degrees. For the whole body the last one rolls it about its own long axis, to the left. */
export type Turn = readonly [left: number, forwards: number, right: number, roll?: number];
/** Ahead, up and outwards from the middle of the breast, then the direction in which the elbow points, seen in the same way. */
export type Hand = readonly [ahead: number, up: number, out: number, ahead?: number, up?: number, out?: number];
/** Degrees: thigh forwards and outwards, how far the knee is bent, and how far the toes point up, compared to the shin. */
export type Leg = readonly [ahead: number, out: number, knee: number, toe?: number];
/** Ahead, up from the ground, outwards, and degrees by which the toes point up. */
export type Foot = readonly [ahead: number, up: number, out: number, toe?: number];
/**
 * How somebody holds himself at one moment. What is left out goes on as the match has it. `left` and `right` are his own sides;
 * everything can be shown the other way round.
 */
export interface Key {
    /** Middle of the hips, seen from the place where he stands. */
    readonly hips?: Place;
    /** The same as a way from where they are at rest. */
    readonly move?: Place;
    readonly turn?: Turn;
    /** Compared to the hips, and to the breast. */
    readonly chest?: Turn;
    readonly head?: Turn;
    readonly left?: Hand;
    readonly right?: Hand;
    /** Hands on the ground or somewhere else around him: ahead, up, to the right. */
    readonly leftAt?: Place;
    readonly rightAt?: Place;
    readonly legs?: readonly [left: Leg, right: Leg];
    readonly feet?: readonly [left: Foot, right: Foot];
    /** Direction in which the knees point where the feet are given: ahead, up, outwards. */
    readonly knees?: Place;
    /** What he holds, compared to his forearm. */
    readonly weapon?: Turn;
    /** Other parts by their names, compared to what they hang on: tails, legs of animals, fins. */
    readonly parts?: Readonly<Record<string, Turn>>;
}
/** A key worked out for one kind of body. */
export interface Solved {
    readonly turns: Float32Array;
    /** 1 for every part that it says something about. */
    readonly share: Float32Array;
    /** How far the hips are away from where they are at rest. */
    readonly shift: Float32Array;
    readonly hasShift: boolean;
}
const DEGREE = Math.PI / 180;
const ELBOW = [-0.5, -0.4, 1] as const;
const KNEE = [1, 0.15, 0.3] as const;
/** Works out a key for one kind of body. All places are those of a soldier, other bodies are larger or smaller. */
export function solve(limbs: Limbs, key: Key): Solved {
    const { count, hips, chest, head, weapon, arms, legs, ankle, frames, size, skeleton } = limbs;
    const turns = new Float32Array(count * 4), share = new Float32Array(count), shift = new Float32Array(3);
    for (let i = 3; i < turns.length; i += 4) {
        turns[i] = 1;
    }
    const set = (part: number, turn: Turn | undefined) => {
        if (turn && part >= 0) {
            writeTurn(turn, turns, part * 4);
            share[part] = 1;
        }
    };
    if (key.hips) {
        shift.set([key.hips[0] * size, key.hips[1] * size - limbs.waist, key.hips[2] * size]);
    }
    if (key.move) {
        shift.set(key.move);
        scale(shift, size);
    }
    set(hips, key.turn);
    set(chest, key.chest);
    set(head, key.head);
    set(weapon, key.weapon);
    for (const name in key.parts) {
        set(skeleton.find(name), key.parts[name]);
    }
    limbs.measure(turns, shift);
    const point = new Float64Array(3), hint = new Float64Array(3);
    ([key.left, key.right] as const).forEach((hand, i) => {
        const limb = arms[i], at = key[i ? "rightAt" : "leftAt"];
        if ((!hand && !at) || !limb) {
            return;
        }
        const from = limb.root * FRAME;
        const [ax, ay, az] = hand?.length === 6 ? hand.slice(3) as number[] : ELBOW;
        rotate(frames, from + 3, ax, ay, az * limb.side, hint, 0);
        if (at) {
            point.set(at);
            scale(point, size);
        }
        else {
            rotate(frames, from + 3, hand![0] * size, hand![1] * size, hand![2] * size * limb.side, point, 0);
            point[0] += frames[from];
            point[1] += frames[from + 1];
            point[2] += frames[from + 2];
        }
        limbs.reach(limb, point[0], point[1], point[2], hint[0], hint[1], hint[2], turns);
        share[limb.upper] = share[limb.lower] = 1;
        if (limb.end >= 0) {
            share[limb.end] = 1;
        }
    });
    key.legs?.forEach(([ahead, out, knee, toe], i) => {
        if (!legs[i]) {
            return;
        }
        const { upper, lower, side, end } = legs[i];
        writeTurn([0, -ahead, -out * side], turns, upper * 4);
        writeTurn([0, knee, 0], turns, lower * 4);
        share[upper] = share[lower] = 1;
        if (end >= 0) {
            writeTurn([0, -(toe ?? 0), 0], turns, end * 4);
            share[end] = 1;
        }
    });
    key.feet?.forEach(([ahead, up, out, toe = 0], i) => {
        const leg = legs[i], [kx, ky, kz] = key.knees ?? KNEE;
        if (!leg) {
            return;
        }
        rotate(frames, 3, kx, ky, kz * leg.side, hint, 0);
        limbs.reach(leg, ahead * size, up * size + ankle, out * size * leg.side, hint[0], hint[1], hint[2], turns);
        limbs.plant(leg, ((key.turn?.[0] ?? 0) - 10 * leg.side) * DEGREE, toe * DEGREE, 1, turns);
        share[leg.upper] = share[leg.lower] = 1;
        if (leg.end >= 0) {
            share[leg.end] = 1;
        }
    });
    return { turns, share, shift, hasShift: !!(key.hips ?? key.move) };
}
/** The same the other way round. */
export function turnAround({ mirror, count }: Limbs, { turns, share, shift, hasShift }: Solved): Solved {
    const other = new Float32Array(turns.length), shares = new Float32Array(count);
    for (let part = 0; part < count; part++) {
        const from = mirror[part] * 4, to = part * 4;
        other[to] = -turns[from];
        other[to + 1] = -turns[from + 1];
        other[to + 2] = turns[from + 2];
        other[to + 3] = turns[from + 3];
        shares[part] = share[mirror[part]];
    }
    return { turns: other, share: shares, shift: Float32Array.of(shift[0], shift[1], -shift[2]), hasShift };
}
function scale(vector: Float64Array | Float32Array, factor: number): void {
    for (let i = 0; i < vector.length; i++) {
        vector[i] *= factor;
    }
}
const step = new Float64Array(4);
function writeTurn([left, forwards, right, roll = 0]: Turn, out: Float32Array, o: number): void {
    setAxisAngle(out, o, 0, 1, 0, left * DEGREE);
    setAxisAngle(step, 0, 0, 0, 1, -forwards * DEGREE);
    multiply(out, o, step, 0, out, o);
    setAxisAngle(step, 0, 1, 0, 0, right * DEGREE);
    multiply(out, o, step, 0, out, o);
    if (roll) {
        setAxisAngle(step, 0, 0, 1, 0, roll * DEGREE);
        multiply(out, o, step, 0, out, o);
    }
}
