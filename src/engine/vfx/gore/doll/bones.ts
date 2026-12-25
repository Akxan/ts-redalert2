import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import type { Skeleton } from "./Skeleton";
/** How far a joint gives, in radians. A turn about x or z carries a limb away from where it hangs, one about y twists it. */
export interface Joint {
    /** For limbs on the left side positive = away from the body. The other side is the mirror image. */
    readonly x: readonly [number, number];
    readonly z: readonly [number, number];
    readonly twist: number;
    /** Bends only this way about z, like a knee: how far, and to which side if it is straight. */
    readonly hinge?: number;
    /** How it is when nothing holds it. */
    readonly rest: readonly [x: number, z: number];
}
/** A solid piece of a body. */
export interface Bone {
    /** Number of its part in the model, and of those that move along with it. */
    readonly part: number;
    readonly carried: readonly number[];
    /** Number of the bone on which it hangs, -1 for the first one. */
    readonly parent: number;
    /** Middle of its mass, seen from the pivot of its part, in units of the model. */
    readonly middle: readonly [number, number, number];
    readonly mass: number;
    /** Square of the distance from the middle at which one can think of all its mass. */
    readonly swing: number;
    readonly joint: Joint;
    /** Hits the ground with a thud. */
    readonly isTrunk: boolean;
    /** Both ends of the line in its middle, seen from the pivot of its part, and how thick it is around it. Others do not fall through that. */
    readonly core: readonly number[];
    readonly thickness: number;
}
/** The solid pieces of a model, and the round corners with which its parts touch the ground: x, y, z, radius of each, by part. */
export interface Bones {
    readonly bones: readonly Bone[];
    readonly knobs: readonly (readonly number[])[];
}
/** Joints by the name of the part that hangs on them, without its side. */
const JOINTS: Record<string, Joint> = {
    chest: { x: [-0.4, 0.4], z: [-0.8, 0.35], twist: 0.6, rest: [0, 0] },
    head: { x: [-0.6, 0.6], z: [-0.7, 0.55], twist: 1.1, rest: [0.15, -0.05] },
    arm: { x: [-0.45, 2.5], z: [-1.1, 2.9], twist: 0.8, rest: [1.1, 0.3] },
    fore: { x: [0, 0], z: [0, 0], twist: 0.5, hinge: 2.4, rest: [0, 0.4] },
    weapon: { x: [-1.1, 1.1], z: [-1.1, 1.1], twist: 1.4, rest: [0, 0] },
    thigh: { x: [-0.3, 0.85], z: [-0.45, 1.6], twist: 0.45, rest: [0.28, 0.08] },
    shin: { x: [0, 0], z: [0, 0], twist: 0.2, hinge: -2.4, rest: [0, -0.2] },
    front: { x: [-0.3, 0.3], z: [-0.4, 0.5], twist: 0.45, rest: [0, -0.05] },
    neck: { x: [-0.5, 0.5], z: [-1.1, 0.8], twist: 0.8, rest: [0, -0.5] },
    tail0: { x: [-0.4, 0.4], z: [-0.8, 0.8], twist: 0.9, rest: [0, 0.3] },
    thighF: { x: [-0.25, 0.7], z: [-0.9, 1.4], twist: 0.3, rest: [0.15, 0.35] },
    shinF: { x: [0, 0], z: [0, 0], twist: 0.2, hinge: -2.1, rest: [0, -0.6] },
    thighR: { x: [-0.25, 0.7], z: [-1.9, 1], twist: 0.3, rest: [0.15, -0.3] },
    shinR: { x: [0, 0], z: [0, 0], twist: 0.2, hinge: 2.4, rest: [0, 0.6] },
};
const LOOSE: Joint = { x: [-1, 1], z: [-1, 1], twist: 1, rest: [0, 0] };
/** Parts that are one piece with what they are on. */
const CARRIED = /^(gear|foot[LR]|jaw|tail[1-9]|fluke|\w+(Hem|Strand)|ear[LR])$/;
const TRUNK = /^(hips|chest|head|rear|front|neck)$/;
/** Weight compared to the size: heads are larger than in life, and a rifle is mostly air. */
const DENSITY: Record<string, number> = { head: 0.35, weapon: 0.06, gear: 0.4, tail0: 0.5, neck: 0.6 };
/** A pack is soft: he sinks into it when he lies on his back. */
const SOFT = 0.55;
/** The largest part of a body weighs at most this many times as much as the smallest one, or its joints would tear. */
const LIGHTEST = 0.14;
/** Share of its thickness that a round corner has, and from which length on a part has one at both ends. */
const ROUND = 0.9;
const LONG = 1.3;
/** Nobody lies on these. */
const THIN = /^(weapon|gear|\w+(Hem|Strand))$/;
/** Without vertices, for tests: half the size of a part. */
const UNKNOWN = 6;
const known = new WeakMap<Skeleton, Bones>();
export function getBones(skeleton: Skeleton): Bones {
    let bones = known.get(skeleton);
    if (!bones) {
        known.set(skeleton, (bones = createBones(skeleton)));
    }
    return bones;
}
function createBones({ model, names, parents, pivots, count }: Skeleton): Bones {
    const boxes = measureBoxes(model), numbers = new Int8Array(count).fill(-1);
    const isCarried = (part: number) => CARRIED.test(names[part]) || (names[part] === "head" && names[parents[part]] === "neck");
    const own: { part: number; carried: number[]; parent: number }[] = [];
    for (let part = 0; part < count; part++) {
        if (parents[part] >= 0 && isCarried(part)) {
            numbers[part] = numbers[parents[part]];
            own[numbers[part]].carried.push(part);
        }
        else {
            numbers[part] = own.push({ part, carried: [], parent: parents[part] < 0 ? -1 : numbers[parents[part]] }) - 1;
        }
    }
    /** Where the pivot of a part is while everything is at rest. */
    const placeOf = (part: number, axis: number): number => part < 0 ? 0 : pivots[part * 3 + axis] + placeOf(parents[part], axis);
    const weigh = (part: number) => {
        const [x, y, z] = [0, 1, 2].map((axis) => boxes[part * 6 + axis + 3] - boxes[part * 6 + axis]);
        return Math.max(1, x * y * z * (DENSITY[names[part]] ?? 1));
    };
    const weights = own.map(({ part, carried }) => [part, ...carried].reduce((sum, other) => sum + weigh(other), 0)), most = Math.max(...weights);
    const bones = own.map(({ part, carried, parent }, i): Bone => {
        const middle = [0, 0, 0] as [number, number, number];
        let swing = 0;
        for (const other of [part, ...carried]) {
            const share = weigh(other) / weights[i];
            for (let axis = 0; axis < 3; axis++) {
                const at = other * 6 + axis, half = (boxes[at + 3] - boxes[at]) / 2;
                middle[axis] += ((boxes[at + 3] + boxes[at]) / 2 + placeOf(other, axis) - placeOf(part, axis)) * share;
                swing += half * half * share * 2 / 9;
            }
        }
        const name = names[part].replace(/[LR]$/, ""), isTrunk = TRUNK.test(names[part]), box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        for (const other of [part, ...carried].filter((next) => next === part || !THIN.test(names[next]))) {
            for (let axis = 0; axis < 3; axis++) {
                const at = other * 6 + axis, way = placeOf(other, axis) - placeOf(part, axis);
                box[axis] = Math.min(box[axis], boxes[at] + way);
                box[axis + 3] = Math.max(box[axis + 3], boxes[at + 3] + way);
            }
        }
        return {
            part, carried, parent, middle, swing, mass: Math.max(LIGHTEST, weights[i] / most), joint: JOINTS[name] ?? LOOSE, isTrunk,
            ...(THIN.test(name) ? { core: [], thickness: 0 } : findCore(box, isTrunk)),
        };
    });
    return { bones, knobs: names.map((name, part) => findKnobs(boxes.subarray(part * 6, part * 6 + 6)).map((value) => name === "gear" ? value * SOFT : value)) };
}
/** The corners of the smallest box around every part, in its own coordinates: lowest x, y, z, highest x, y, z. */
function measureBoxes({ def: { parts, range: [first, count] }, source }: LoadedModel): Float32Array {
    const boxes = new Float32Array(parts.length * 6).map((_, i) => i % 6 < 3 ? Infinity : -Infinity);
    if (source) {
        const { attributes: { position, aPart }, index } = source;
        for (let i = first; i < first + count; i++) {
            const vertex = index.array[i] * 4, box = aPart.array[vertex] * 6;
            for (let axis = 0; axis < 3; axis++) {
                const at = position.array[vertex + axis] * POSITION_STEP;
                boxes[box + axis] = Math.min(boxes[box + axis], at);
                boxes[box + axis + 3] = Math.max(boxes[box + axis + 3], at);
            }
        }
    }
    // Parts without anything to see.
    return boxes.map((value, i) => Number.isFinite(value) ? value : i % 6 < 3 ? -UNKNOWN : UNKNOWN);
}
/** A line along the longest side of a box. A trunk is broader than it is thick. */
function findCore(box: readonly number[], isTrunk: boolean): Pick<Bone, "core" | "thickness"> {
    const halves = [0, 1, 2].map((axis) => (box[axis + 3] - box[axis]) / 2), [least, next, most] = [...halves].sort((a, b) => a - b);
    const thickness = (isTrunk ? (least + next) / 2 : least) * ROUND, longest = halves.indexOf(most);
    const core = [-1, 1].flatMap((side) => halves.map((_, axis) => (box[axis + 3] + box[axis]) / 2 + (axis === longest ? side * Math.max(0, most - thickness) : 0)));
    return { core, thickness };
}
function findKnobs(box: Float32Array): number[] {
    const halves = [0, 1, 2].map((axis) => (box[axis + 3] - box[axis]) / 2), radius = Math.min(...halves) * ROUND;
    let knobs = [[]] as number[][];
    for (let axis = 0; axis < 3; axis++) {
        const middle = (box[axis + 3] + box[axis]) / 2, way = halves[axis] > radius * LONG ? halves[axis] - radius : 0;
        knobs = knobs.flatMap((knob) => (way ? [-way, way] : [0]).map((side) => [...knob, middle + side]));
    }
    return knobs.flatMap((knob) => [...knob, radius]);
}
