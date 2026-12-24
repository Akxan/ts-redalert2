import * as THREE from "three";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { MaterialKind, POSITION_STEP, type Range } from "@/engine/view3d/model/ModelPack";
import { Pose } from "@/engine/view3d/model/Pose";
import { CornerList, joinCorners, type Corner } from "../core/pieces/CornerList";
import { markPiece, Surface } from "../wreck/skin/SkinModel";
/**
 * What a body comes apart into, as states of its model. `fore` and `shin` are half an arm and half a leg, `upper` and `lower` halves of the whole.
 * `limp` and `limp2` are all of it with nothing that holds its joints, and `over` the upper half of a person hanging over an edge, with arms that reach down in front.
 */
export type BodyPart = "head" | "torso" | "armL" | "armR" | "legL" | "legR" | "foreL" | "foreR" | "shinL" | "shinR" | "upper" | "lower" | "limp" | "limp2" | "over";
/** A place where a body was torn: at a joint, seen from the part on this side of it. */
interface Tear {
    /** Part of the model that hangs on the joint. */
    joint: string;
    /** Whether this is what hangs on it, or what it was torn from. */
    isOuter: boolean;
    /** Direction out of the wound, for one that stands upright with his arms down: to the front, up, to the right. */
    way: readonly [number, number, number];
    /** For joints that are not where one is torn: so much further up. */
    rise?: number;
}
interface Piece {
    parts: RegExp;
    tears: readonly Tear[];
    /** How its joints are bent, or name of a movement that ends like that. `LIMP` if left out. */
    pose?: Joints | string;
}
/** Radians by name of the part that turns: to the front if positive, then away from the body. */
type Joints = Readonly<Record<string, number | readonly [front: number, aside: number]>>;
const UP = [0, 1, 0] as const, DOWN = [0, -1, 0] as const, LEFT = [0, 0.25, -1] as const, RIGHT = [0, 0.25, 1] as const;
const outer = (joint: string, way: Tear["way"] = UP): Tear => ({ joint, way, isOuter: true });
const inner = (joint: string, way: Tear["way"], rise = 0): Tear => ({ joint, way, isOuter: false, rise });
/** Height above the hips at which somebody is torn in two. */
const WAIST = 9;
const UPPER = /^(chest|gear|head|arm|fore)/;
/** Radians by which joints bend when nothing holds them any more. */
const LIMP: Joints = { foreL: 0.75, foreR: 0.55, shinL: -0.7, shinR: -0.45, footL: -0.35, footR: -0.2, head: -0.1 };
const SPRAWLED: Joints = {
    armL: [0.5, 0.9], armR: [-0.3, 1.2], foreL: 0.8, foreR: 0.5, thighL: [0.35, 0.2], thighR: [-0.2, 0.35], shinL: -0.7, shinR: -0.35, footL: -0.5, footR: -0.4, head: [-0.3, 0.25],
};
const CURLED: Joints = {
    armL: [1.3, 0.3], armR: [-0.7, 0.5], foreL: 1.2, foreR: 0.3, thighL: [0.9, 0.1], thighR: [0.25, 0.15], shinL: -1.3, shinR: -0.8, footL: -0.6, footR: -0.3, head: [-0.45, -0.2],
};
const HANGING: Joints = { armL: [1.9, 0.12], armR: [1.55, 0.25], foreL: 0.35, foreR: 0.6, head: -0.55 };
const PEOPLE: Record<BodyPart, Piece> = {
    head: { parts: /^head/, tears: [outer("head", DOWN)] },
    torso: { parts: /^(hips|chest|gear)/, tears: [inner("head", UP), inner("armL", LEFT), inner("armR", RIGHT), inner("thighL", DOWN), inner("thighR", DOWN)] },
    armL: { parts: /^(arm|fore)L/, tears: [outer("armL")] },
    armR: { parts: /^(arm|fore)R/, tears: [outer("armR")] },
    legL: { parts: /^(thigh|shin|foot)L/, tears: [outer("thighL")] },
    legR: { parts: /^(thigh|shin|foot)R/, tears: [outer("thighR")] },
    foreL: { parts: /^foreL/, tears: [outer("foreL")] },
    foreR: { parts: /^foreR/, tears: [outer("foreR")] },
    shinL: { parts: /^(shin|foot)L/, tears: [outer("shinL")] },
    shinR: { parts: /^(shin|foot)R/, tears: [outer("shinR")] },
    upper: { parts: UPPER, tears: [inner("chest", DOWN, 3)] },
    lower: { parts: /^(hips|thigh|shin|foot)/, tears: [inner("hips", UP, WAIST)] },
    limp: { parts: /./, tears: [], pose: SPRAWLED },
    limp2: { parts: /./, tears: [], pose: CURLED },
    over: { parts: UPPER, tears: [inner("chest", DOWN, 3)], pose: HANGING },
};
const ANIMALS: Partial<Record<BodyPart, Piece>> = {
    head: { parts: /^(neck|head|jaw)/, tears: [outer("neck", [-1, 0, 0])] },
    torso: { parts: /^(rear|front|tail|back|fluke|fin|mantle)/, tears: [inner("neck", [1, 0.3, 0])] },
    armL: { parts: /^(thigh|shin)FL/, tears: [outer("thighFL")] },
    armR: { parts: /^(thigh|shin)FR/, tears: [outer("thighFR")] },
    legL: { parts: /^(thigh|shin)RL/, tears: [outer("thighRL")] },
    legR: { parts: /^(thigh|shin)RR/, tears: [outer("thighRR")] },
    foreL: { parts: /^shinFL/, tears: [outer("shinFL")] },
    foreR: { parts: /^shinFR/, tears: [outer("shinFR")] },
    shinL: { parts: /^shinRL/, tears: [outer("shinRL")] },
    shinR: { parts: /^shinRR/, tears: [outer("shinRR")] },
    upper: { parts: /^(front|neck|head|jaw|thighF|shinF)/, tears: [inner("front", [-1, 0, 0])] },
    lower: { parts: /^(rear|tail|thighR|shinR)/, tears: [inner("front", [1, 0, 0])] },
    limp: { parts: /./, tears: [], pose: "Die1" },
    limp2: { parts: /./, tears: [], pose: "Die2" },
};
/** What is not part of a body. */
const NOT_BODY = /^(weapon|spark)/;
/** World units along a limb in which its thickness is measured and its clothes are full of blood. */
const NEAR = 7;
const BLOODY = 4.5;
const RADII: readonly [number, number] = [2.2, 13];
/** Corners around a wound, how far it bulges, and how much further the bone sticks out, compared with its radius. */
const ROUND = 8;
const BULGE = 0.42;
const BONE = 1.15;
const BONE_WIDTH = 0.24;
const BONE_MARK = 255;
const known = new WeakMap<LoadedModel, LoadedModel>();
/**
 * The model of a person or an animal in pieces: head, arms, legs, trunk and halves with open wounds. Its states are `BodyPart`s, all of them are where
 * they belong on somebody who stands upright at the origin. It is done at once and only the first time for each model.
 */
export function cutPerson(model: LoadedModel): LoadedModel {
    let pieces = known.get(model);
    if (!pieces) {
        known.set(model, (pieces = cut(model)));
    }
    return pieces;
}
interface Triangle {
    corners: Corner[];
    kind: number;
    part: number;
}
function cut(model: LoadedModel): LoadedModel {
    const { name, def: { parts, bounds, kind } } = model;
    const poses = new Map<Joints | string, { pose: Pose; triangles: Triangle[] }>();
    const bend = (joints: Joints | string) => {
        let bent = poses.get(joints);
        if (!bent) {
            const pose = typeof joints === "string" ? endClip(model, joints) : bendJoints(model, joints);
            poses.set(joints, (bent = { pose, triangles: readTriangles(model, pose) }));
        }
        return bent;
    };
    const lists: CornerList[] = [], states: Record<string, Range> = {};
    let first = 0;
    const plan = parts.some((part) => part.name === "hips") ? PEOPLE : ANIMALS;
    for (const [state, { parts: wanted, tears, pose: joints = LIMP }] of Object.entries(plan)) {
        const { pose, triangles } = bend(joints);
        const own = triangles.filter(({ part }) => wanted.test(parts[part].name) && !NOT_BODY.test(parts[part].name));
        if (!own.length) {
            continue;
        }
        const list = new CornerList(), wounds = tears.flatMap((tear, i) => findWound(model, pose, triangles, tear, i) ?? []);
        for (const { corners, kind: material } of own) {
            const isBloody = wounds.some((wound) => isNear(wound, corners));
            list.add(corners, material, markPiece(isBloody ? Surface.Flesh : Surface.Clean, 0));
        }
        wounds.forEach((wound) => open(list, wound));
        lists.push(list);
        states[state] = [first, list.count];
        first += list.count;
    }
    const whole: Range = [0, first];
    return {
        name, source: joinCorners(model.source, lists), tops: new Float32Array(1), clip: () => undefined, range: (state) => states[state] ?? whole,
        def: { kind, range: whole, states, bounds, parts: [{ name: "body", parent: -1, pivot: [0, 0, 0] }] },
    };
}
const axis = new THREE.Vector3(), front = new THREE.Quaternion(), aside = new THREE.Quaternion();
function bendJoints({ def }: LoadedModel, joints: Joints): Pose {
    const pose = new Pose(def);
    def.parts.forEach(({ name }, i) => {
        const [forward, out] = [joints[name] ?? 0].flat();
        if (forward || out) {
            // Those on the left bend away to the other side.
            front.setFromAxisAngle(axis.set(0, 0, 1), forward).multiply(aside.setFromAxisAngle(axis.set(1, 0, 0), (out ?? 0) * (name.endsWith("L") ? 1 : -1)));
            const angle = 2 * Math.acos(Math.min(1, Math.abs(front.w))), size = Math.sin(angle / 2) * Math.sign(front.w || 1) || 1;
            pose.turn(i, front.x / size, front.y / size, front.z / size, angle);
        }
    });
    pose.compute();
    return pose;
}
/** How it lies at the end of a movement, without the way that it has gone. */
function endClip({ def, clip: find }: LoadedModel, name: string): Pose {
    const pose = new Pose(def), clip = find(name);
    if (clip) {
        pose.playClip(clip, clip.frames.length - 1);
        def.parts.forEach(({ parent }, i) => parent < 0 && pose.shift(i, 0, 0, 0));
        pose.compute();
    }
    return pose;
}
/** All triangles as they are in a pose. */
function readTriangles({ def: { parts }, source: { attributes: { position, aPart, aNormal, aTexel }, index }, range }: LoadedModel, { matrices }: Pose): Triangle[] {
    const [first, count] = range("", 'detail'), triangles: Triangle[] = [];
    const isBody = parts.map((part) => !NOT_BODY.test(part.name));
    const read = (vertex: number): Corner => {
        const m = aPart.array[vertex * 4] * 12, p = [0, 1, 2].map((axis) => position.array[vertex * 4 + axis] * POSITION_STEP), n = [0, 1, 2].map((axis) => aNormal.array[vertex * 4 + axis]);
        const row = (at: number, [x, y, z]: readonly number[], end: number) => matrices[m + at] * x + matrices[m + at + 1] * y + matrices[m + at + 2] * z + end * matrices[m + at + 3];
        return [row(0, p, 1), row(4, p, 1), row(8, p, 1), row(0, n, 0), row(4, n, 0), row(8, n, 0), aTexel.array[vertex * 2], aTexel.array[vertex * 2 + 1], 0];
    };
    for (let i = first; i < first + count; i += 3) {
        const vertex = index.array[i], part = aPart.array[vertex * 4];
        if (isBody[part]) {
            triangles.push({ corners: [0, 1, 2].map((k) => read(index.array[i + k])), kind: aPart.array[vertex * 4 + 1], part });
        }
    }
    return triangles;
}
interface Wound {
    place: THREE.Vector3;
    /** Out of the body, of length 1. */
    way: THREE.Vector3;
    radius: number;
    texel: readonly [number, number];
    seed: number;
}
const point = new THREE.Vector3(), spot = new THREE.Vector3(), turn = new THREE.Matrix4();
function findWound({ def: { parts } }: LoadedModel, { matrices }: Pose, triangles: readonly Triangle[], { joint, isOuter, way, rise = 0 }: Tear, number: number): Wound | undefined {
    const part = parts.findIndex(({ name }) => name === joint);
    if (part < 0) {
        return undefined;
    }
    const m = part * 12, frame = (isOuter || parts[part].parent < 0 ? part : parts[part].parent) * 12;
    turn.set(matrices[frame], matrices[frame + 1], matrices[frame + 2], 0, matrices[frame + 4], matrices[frame + 5], matrices[frame + 6], 0,
        matrices[frame + 8], matrices[frame + 9], matrices[frame + 10], 0, 0, 0, 0, 1);
    const out = new THREE.Vector3(...way).applyMatrix4(turn).normalize();
    const place = new THREE.Vector3(matrices[m + 3], matrices[m + 7] + rise, matrices[m + 11]);
    // As thick as what hangs there.
    let sum = 0, count = 0, texel: Wound["texel"] = [0, 0];
    for (const { corners, part: own } of triangles) {
        if (own !== part) {
            continue;
        }
        for (const [x, y, z, , , , u, v] of corners) {
            point.set(x, y, z).sub(place);
            const along = point.dot(out);
            if (Math.abs(along) < NEAR) {
                sum += point.addScaledVector(out, -along).length();
                count++;
            }
            texel = [u, v];
        }
    }
    if (!count) {
        return undefined;
    }
    return { place, way: out, radius: Math.min(RADII[1], Math.max(RADII[0], sum / count)), texel, seed: part * 7 + number * 31 };
}
function isNear({ place, way, radius }: Wound, corners: readonly Corner[]): boolean {
    point.set(0, 0, 0);
    corners.forEach(([x, y, z]) => point.add(spot.set(x, y, z)));
    point.divideScalar(3).sub(place);
    const along = point.dot(way);
    return Math.abs(along) < BLOODY && point.addScaledVector(way, -along).length() < radius * 1.5;
}
/** Raw flesh with the end of a bone in it. */
function open(list: CornerList, { place, way, radius, texel, seed }: Wound): void {
    const side = new THREE.Vector3(Math.abs(way.y) > 0.9 ? 1 : 0, Math.abs(way.y) > 0.9 ? 0 : 1, 0).cross(way).normalize(), other = new THREE.Vector3().crossVectors(way, side);
    const luck = (i: number) => (Math.imul(seed + i * 13 + 5, 0x9e3779b1) >>> 0) / 0xffffffff;
    const at = (angle: number, reach: number, rise: number): Corner => {
        const p = place.clone().addScaledVector(side, Math.cos(angle) * reach).addScaledVector(other, Math.sin(angle) * reach).addScaledVector(way, rise);
        return [p.x, p.y, p.z, 0, 0, 0, texel[0], texel[1], 0];
    };
    const ring = (count: number, reach: number, rise: number, rough: number, from: number) => Array.from({ length: count }, (_, i) =>
        at((i / count) * Math.PI * 2, reach * (1 + (luck(i + from) - 0.5) * rough), rise * (1 + (luck(i + from + 40) - 0.5) * rough * 2)));
    const join = (low: readonly Corner[], high: readonly Corner[], mark: number) => low.forEach((a, i) => {
        const next = (i + 1) % low.length;
        list.addFlat([a, low[next], high[next]], MaterialKind.None, mark);
        list.addFlat([a, high[next], high[i]], MaterialKind.None, mark);
    });
    const close = (edge: readonly Corner[], top: Corner, mark: number) => edge.forEach((a, i) => list.addFlat([a, edge[(i + 1) % edge.length], top], MaterialKind.None, mark));
    const flesh = markPiece(Surface.Flesh, 0), bone = markPiece(Surface.Flesh, BONE_MARK), bulge = radius * BULGE;
    const rim = ring(ROUND, radius * 0.96, -bulge * 0.8, 0.12, 0), edge = ring(ROUND, radius * 1.04, bulge * 0.35, 0.3, 10), hill = ring(ROUND, radius * 0.6, bulge, 0.45, 20);
    join(rim, edge, flesh);
    join(edge, hill, flesh);
    close(hill, at(0, 0, bulge * 0.8), flesh);
    const width = Math.max(0.9, radius * BONE_WIDTH);
    const foot = ring(5, width, 0, 0, 30), end = ring(5, width * 1.1, radius * BONE, 0.3, 31);
    join(foot, end, bone);
    close(end, at(0, 0, radius * BONE * 0.86), bone);
}
