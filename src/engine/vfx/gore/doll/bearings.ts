import { Gesture } from "../dying/postures";
import type { Bearing, Skeleton } from "./Skeleton";
import { mix, multiply, setAxisAngle, setFromAxes } from "./turns";
const DEGREE = Math.PI / 180;
/** Where a wrist is, seen from its shoulder, and to which side the elbow points: ahead, up and outwards, in lengths of an upper arm. */
interface Reach {
    readonly hand: readonly [ahead: number, up: number, out: number];
    readonly elbow: readonly [ahead: number, up: number, out: number];
}
/** Degrees: how far the thigh goes forwards and outwards, and how far the knee is bent. */
type Leg = readonly [ahead: number, out: number, knee: number];
/** What is different from the movement that somebody makes. */
interface Change {
    readonly left?: Reach;
    readonly right?: Reach;
    readonly legs?: readonly [left: Leg, right: Leg];
    /** Degrees by which the head and the upper body are bent forwards. */
    readonly nod?: number;
    readonly bow?: number;
    /** So much lower are his hips, in lengths of a shin. */
    readonly sink?: number;
}
const reach = (hand: Reach["hand"], elbow: Reach["elbow"]): Reach => ({ hand, elbow });
const HIGH = reach([0.25, 1.75, 0.4], [0.2, 0, 1]);
const WIDE = reach([0.55, 0.9, 1.35], [-0.4, -0.3, 1]);
const HEAD = reach([0.2, 0.62, -0.18], [0.7, -0.2, 1]);
const THROAT = reach([0.5, 0.15, -0.3], [0.2, -0.6, 1]);
const BELLY = reach([0.55, -1.15, -0.38], [-0.4, -0.2, 1]);
/** Without strength: arms swing about, and so do the legs. */
const SWINGING = {
    ahead: reach([1.15, 0.7, 0.55], [-0.2, -0.6, 1]), behind: reach([-0.85, -1, 0.8], [-0.6, -0.2, 1]), above: reach([0.15, 1.5, 0.55], [-0.5, 0, 1]),
    below: reach([0.9, -1.3, 0.55], [-0.5, -0.4, 1]),
};
const CHANGES: Partial<Record<Gesture, Change>> = {
    [Gesture.ArmsUp]: { left: HIGH, right: HIGH, nod: -12 },
    [Gesture.WaveLeft]: { left: HIGH, right: WIDE, nod: -6 },
    [Gesture.WaveRight]: { left: WIDE, right: HIGH, nod: -6 },
    [Gesture.HoldHead]: { left: HEAD, right: HEAD, nod: 16, bow: 8 },
    [Gesture.HoldThroat]: { left: THROAT, right: THROAT, nod: -14, bow: 6 },
    [Gesture.HoldShoulder]: { left: reach([0.5, -0.1, -0.85], [0.8, -0.8, 0.6]), right: reach([0.1, -1.85, 0.3], [-1, 0, 0.4]), nod: 14, bow: 12 },
    [Gesture.HoldBelly]: { left: BELLY, right: BELLY, nod: 20, bow: 26 },
    [Gesture.Stiff]: { left: reach([0, 0.15, 1.98], [-1, 0, 0]), right: reach([0, 0.15, 1.98], [-1, 0, 0]), legs: [[0, 16, 2], [0, 16, 2]], nod: -16, bow: -6 },
    [Gesture.Kneel]: { legs: [[6, 5, 98], [10, 5, 102]], sink: 1.05, nod: 14 },
    [Gesture.LimpA]: { left: SWINGING.ahead, right: SWINGING.behind, legs: [[38, 8, 46], [-14, 6, 12]], nod: 22 },
    [Gesture.LimpB]: { left: SWINGING.behind, right: SWINGING.above, legs: [[-10, 5, 24], [44, 12, 62]], nod: -20 },
    [Gesture.LimpC]: { left: SWINGING.above, right: SWINGING.below, legs: [[32, 14, 30], [10, 9, 74]], nod: 10 },
    [Gesture.LimpD]: { left: SWINGING.below, right: SWINGING.ahead, legs: [[4, 7, 4], [40, 16, 22]], nod: -8 },
    [Gesture.Hang]: { left: reach([0.3, -1.85, 0.15], [-1, 0, 0.3]), right: reach([0.25, -1.9, 0.2], [-1, 0, 0.3]), legs: [[7, 4, 16], [-3, 3, 9]], nod: 40 },
    [Gesture.Brace]: { left: reach([0.45, -1.5, 0.62], [-0.6, 0.3, 1]), right: reach([0.45, -1.5, 0.62], [-0.6, 0.3, 1]), nod: -8, bow: 6 },
    [Gesture.Climb]: { left: reach([1.13, -1.55, 0.34], [-0.5, 0.3, 1]), right: reach([0.9, -1.67, 0.51], [-0.5, 0.3, 1]), legs: [[98, 12, 112], [-12, 4, 22]], nod: -14, bow: 28 },
    [Gesture.Leap]: { left: reach([0.34, 0.82, 1.36], [-0.4, -0.2, 1]), right: reach([-0.34, 0.37, 1.58], [-0.6, -0.2, 1]), legs: [[50, 12, 66], [18, 8, 74]], nod: 8, bow: 16 },
    [Gesture.Shield]: { left: reach([0.85, 1.05, -0.96], [0.7, -0.1, 1]), right: reach([0.56, -0.99, 0.34], [-0.7, 0, 1]), nod: 18, bow: 14 },
    // The breast is turned so far that what is ahead of it hangs down.
    [Gesture.Slump]: { left: reach([1.86, -0.03, 0.06], [0.4, 0, 1]), right: reach([1.81, -0.2, 0.17], [0.4, 0, 1]), nod: 24, bow: 98 },
    [Gesture.SlumpBack]: { left: reach([-1.81, 0.03, 0.17], [-0.4, 0, 1]), right: reach([-1.86, -0.14, 0.06], [-0.4, 0, 1]), nod: -34, bow: -94 },
    [Gesture.HoldLeg]: { left: reach([0.96, -1.84, -1.07], [0, 0.2, 1]), right: reach([0.85, -2.01, -0.11], [-0.6, 0.2, 1]), legs: [[2, 4, 10], [20, 5, 34]], nod: 6, bow: 32 },
    [Gesture.Grope]: { left: reach([1.86, 0.08, -0.11], [0, -0.6, 1]), right: reach([1.69, 0.54, -0.23], [0, -0.6, 1]), nod: -10, bow: 8 },
    [Gesture.Tuck]: { left: reach([0.73, 0.03, -1.07], [0, -0.7, 1]), right: reach([0.73, -0.31, -1.07], [0, -0.7, 1]), legs: [[8, 1, 14], [14, 1, 22]], nod: 16 },
    [Gesture.Sit]: { left: reach([-0.11, -1.78, 0.56], [-1, 0, 0.5]), right: reach([0.68, -1.16, -0.68], [-0.4, -0.2, 1]), legs: [[86, 12, 8], [80, 8, 26]], sink: 2.21, nod: 26, bow: -10 },
    [Gesture.Reach]: { left: reach([1.86, 0.82, -0.34], [0, -0.4, 1]), right: reach([0.68, -1.05, -0.62], [-0.4, -0.2, 1]), nod: -16, bow: 10 },
    [Gesture.Beat]: { left: reach([0.85, -1.1, -0.56], [-0.3, -0.2, 1]), right: reach([0.79, 0.14, -1.3], [0.3, -0.5, 1]), nod: 24, bow: 18 },
};
/** A turn that a part gets instead of its own, or on top of it. */
interface Bend {
    readonly part: number;
    readonly turn: Float32Array;
    readonly isAdded: boolean;
}
interface Bent {
    readonly bends: readonly Bend[];
    readonly sink: number;
}
const known = new WeakMap<Skeleton, Map<Gesture, Bent>>();
/** Mixes a gesture into what the body does otherwise. @param share 0..1 */
export function bend(skeleton: Skeleton, gesture: Gesture, share: number, bearing: Bearing): void {
    if (share <= 0 || !skeleton.isHuman || !CHANGES[gesture]) {
        return;
    }
    let gestures = known.get(skeleton);
    if (!gestures) {
        known.set(skeleton, gestures = new Map());
    }
    let bent = gestures.get(gesture);
    if (!bent) {
        gestures.set(gesture, bent = createBent(skeleton, CHANGES[gesture]!));
    }
    const { turns, shift } = bearing;
    for (const { part, turn, isAdded } of bent.bends) {
        if (isAdded) {
            mix(REST, 0, turn, 0, share, mixed, 0);
            multiply(turns, part * 4, mixed, 0, mixed, 0);
            turns.set(mixed, part * 4);
        }
        else {
            mix(turns, part * 4, turn, 0, share, turns, part * 4);
        }
    }
    shift[1] -= bent.sink * share;
}
const REST = [0, 0, 0, 1];
const mixed = new Float32Array(4);
function createBent(skeleton: Skeleton, { left, right, legs, nod = 0, bow = 0, sink = 0 }: Change): Bent {
    const bends: Bend[] = [];
    const add = (name: string, turn: Float32Array, isAdded = false) => {
        const part = skeleton.find(name);
        if (part >= 0) {
            bends.push({ part, turn, isAdded });
        }
    };
    ([["L", left, -1], ["R", right, 1]] as const).forEach(([side, arm, sign]) => {
        if (arm) {
            const turns = bendArm(skeleton, `arm${side}`, `fore${side}`, arm, sign);
            add(`arm${side}`, turns.slice(0, 4));
            add(`fore${side}`, turns.slice(4));
        }
    });
    legs?.forEach(([ahead, out, knee], i) => {
        const side = i ? "R" : "L", sign = i ? 1 : -1, thigh = new Float32Array(4), aside = new Float32Array(4);
        setAxisAngle(aside, 0, 1, 0, 0, -out * sign * DEGREE);
        setAxisAngle(thigh, 0, 0, 0, 1, ahead * DEGREE);
        multiply(aside, 0, thigh, 0, thigh, 0);
        add(`thigh${side}`, thigh);
        add(`shin${side}`, turnForwards(-knee));
        add(`foot${side}`, turnForwards(-Math.min(60, knee * 0.7)));
    });
    if (nod) {
        add("head", turnForwards(-nod), true);
    }
    if (bow) {
        add("chest", turnForwards(-bow), true);
    }
    const foot = skeleton.find("footL");
    return { bends, sink: foot < 0 ? 0 : sink * Math.abs(skeleton.pivots[foot * 3 + 1]) };
}
/** @param degrees Turns what hangs down forwards, and what stands up backwards */
function turnForwards(degrees: number): Float32Array {
    const turn = new Float32Array(4);
    setAxisAngle(turn, 0, 0, 0, 1, degrees * DEGREE);
    return turn;
}
/** Turns of the upper arm and the forearm that bring the hand to a place. @param side 1 = right */
function bendArm({ pivots, names }: Skeleton, upperName: string, lowerName: string, { hand, elbow }: Reach, side: number): Float32Array {
    const turns = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]);
    const upper = names.indexOf(upperName), lower = names.indexOf(lowerName);
    if (upper < 0 || lower < 0) {
        return turns;
    }
    const a = Math.abs(pivots[lower * 3 + 1]), b = a * 1.05;
    const way = [hand[0] * a, hand[1] * a, hand[2] * side * a];
    const length = Math.hypot(...way), d = Math.min(length, (a + b) * 0.985), dir = way.map((v) => v / length);
    // The elbow lies on a circle around the way to the hand, as far to its side as it can.
    const along = (a * a - b * b + d * d) / (2 * d), off = Math.sqrt(Math.max(0, a * a - along * along));
    const hint = [elbow[0], elbow[1], elbow[2] * side], share = dot(hint, dir);
    const out = unit(hint.map((v, i) => v - dir[i] * share));
    const arm = unit(dir.map((v, i) => v * along + out[i] * off)), fore = unit(dir.map((v, i) => v * (d - along) - out[i] * off));
    const cos = Math.min(1, Math.max(-1, dot(arm, fore))), flexion = Math.acos(cos);
    const x = unit(fore.map((v, i) => v - arm[i] * cos)), y = arm.map((v) => -v), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    setFromAxes(turns, 0, x, y, z);
    setAxisAngle(turns, 4, 0, 0, 1, flexion);
    return turns;
}
function dot(a: readonly number[], b: readonly number[]): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function unit(v: readonly number[]): number[] {
    const length = Math.hypot(...v) || 1;
    return v.map((n) => n / length);
}
