import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
/** What a person or an animal of iron breaks into. Used as bits, so that several of them can stay together. */
export const HIPS = 1, CHEST = 2, HEAD = 4, LEFT_ARM = 8, RIGHT_ARM = 16, LEFT_LEG = 32, RIGHT_LEG = 64;
export const ALL_LIMBS = 127;
/** By name of the part. Of animals the front legs count as arms. Everything else belongs to the hips. */
const NAMES: readonly (readonly [RegExp, number])[] = [
    [/^(head|neck|jaw)/, HEAD], [/^(chest|gear|front)/, CHEST], [/^((arm|fore)L|(thigh|shin)FL)/, LEFT_ARM], [/^((arm|fore)R|weapon|(thigh|shin)FR)/, RIGHT_ARM],
    [/^(thigh|shin|foot)R?L$/, LEFT_LEG], [/^(thigh|shin|foot)R?R$/, RIGHT_LEG],
];
interface Build {
    /** Limb that every part belongs to. */
    limbs: Uint8Array;
    /** Lowest and highest corner of every part, as it was made. */
    boxes: Float32Array;
}
const builds = new WeakMap<LoadedModel, Map<string, Build>>();
function buildOf(model: LoadedModel, state: string): Build {
    let states = builds.get(model);
    if (!states) {
        builds.set(model, (states = new Map()));
    }
    let build = states.get(state);
    if (!build) {
        states.set(state, (build = measure(model, state)));
    }
    return build;
}
function measure({ def, range, source: { attributes: { position, aPart }, index } }: LoadedModel, state: string): Build {
    const { parts } = def, [first, count] = range(def.states?.[state] ? state : "", "core"), boxes = new Float32Array(parts.length * 6);
    for (let i = 0; i < boxes.length; i++) {
        boxes[i] = i % 6 < 3 ? Infinity : -Infinity;
    }
    for (let i = first; i < first + count; i++) {
        const vertex = index.array[i] * 4, at = aPart.array[vertex] * 6;
        for (let axis = 0; axis < 3; axis++) {
            const place = position.array[vertex + axis] * POSITION_STEP;
            boxes[at + axis] = Math.min(boxes[at + axis], place);
            boxes[at + 3 + axis] = Math.max(boxes[at + 3 + axis], place);
        }
    }
    return { limbs: Uint8Array.from(parts, ({ name }) => NAMES.find(([names]) => names.test(name))?.[1] ?? HIPS), boxes };
}
const corner = new THREE.Vector3();
/**
 * The smallest box around some limbs of a figure in the pose that it has, in units of its model.
 * @returns False if there is nothing to see of them
 */
export function measureLimbs({ model, state, pose: { matrices } }: Figure, limbs: number, box: THREE.Box3): boolean {
    const build = buildOf(model, state);
    box.makeEmpty();
    build.limbs.forEach((limb, part) => {
        const m = part * 12, at = part * 6;
        if (!(limb & limbs) || build.boxes[at] > build.boxes[at + 3] || isHidden(matrices, m)) {
            return;
        }
        for (let i = 0; i < 8; i++) {
            const x = build.boxes[at + (i & 1 ? 3 : 0)], y = build.boxes[at + (i & 2 ? 4 : 1)], z = build.boxes[at + (i & 4 ? 5 : 2)];
            box.expandByPoint(corner.set(matrices[m] * x + matrices[m + 1] * y + matrices[m + 2] * z + matrices[m + 3],
                matrices[m + 4] * x + matrices[m + 5] * y + matrices[m + 6] * z + matrices[m + 7],
                matrices[m + 8] * x + matrices[m + 9] * y + matrices[m + 10] * z + matrices[m + 11]));
        }
    });
    return !box.isEmpty();
}
/** Shows only these limbs of another figure of the same model, in the same pose. */
export function takeLimbs({ model, state, pose: { matrices } }: Figure, limbs: number, target: Figure): void {
    const { pose } = target, own = buildOf(model, state).limbs;
    pose.matrices.set(matrices);
    own.forEach((limb, part) => {
        if (!(limb & limbs)) {
            pose.matrices.fill(0, part * 12, part * 12 + 12);
        }
    });
    pose.needsUpload = true;
}
/** They are not a part of it any more. */
export function loseLimbs({ model, state, pose }: Figure, limbs: number): void {
    buildOf(model, state).limbs.forEach((limb, part) => {
        if (limb & limbs) {
            pose.matrices.fill(0, part * 12, part * 12 + 12);
        }
    });
    pose.needsUpload = true;
}
function isHidden(matrices: Float32Array, at: number): boolean {
    return Math.abs(matrices[at]) + Math.abs(matrices[at + 1]) + Math.abs(matrices[at + 2]) < 0.001;
}
