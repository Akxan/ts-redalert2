import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { PartDef } from "@/engine/view3d/model/ModelPack";
import type { Steps } from "../art/ArtCache";
import type { Gun, Leg, MachineArt, OwnWheel, Rotor, RotorBlades } from "../art/machineArt";
import { sortOut } from "../solid/carve";
import type { Part, Voxels } from "../solid/Solid";
import { findOwner, locatePivot } from "./modelParts";
import { cutSkin, type SkinFrame, type SkinMesh } from "./SkinMesh";
import { createSkinModel, type SkinnedSolid } from "./SkinModel";
import { createSkinPart, readSkin, SKIN_PAINTS } from "./skinPart";
/** To the front, to the left and up from the axes of a model: x to its front, y up, z to its right. */
export const UPRIGHT = [1, 0, 0, 0, 0, -1, 0, 1, 0];
/** Longest edge of a triangle, in world units: armour tears into pieces that small. */
const EDGE = 24;
const TRIANGLES = 4200;
/** Sparks and rays do not break. */
export const NO_PARTS = /^spark|^field|^pour|^ring\d/;
const TURRET = /^turret|^barrel$/;
const BARREL = /^barrel\d?$/;
const ROTOR = /^(tail)?rotor|^prop/;
const LEG = /^leg[RL]\d$/;
const LEFT_TRACK = /^trackL/;
const RIGHT_TRACK = /^trackR/;
/** Those that carry it, idlers and sprockets stay in their tracks. */
const WHEEL = /^(wheel|tyre|steer)[LR]/;
const LEFT_WHEEL = /^[a-z]+L/;
/** Wheels whose size differs by less than this share have the same model. */
const SAME_SIZE = 0.12;
export interface MachineSkinOptions {
    /** How much larger than its model it is shown. */
    scale: number;
    isPlain: boolean;
    /** Which one of several turrets it carries. */
    turret?: number;
}
/** A machine of the 3D view that can be taken to pieces, cut out of its own model. */
export function* skinMachine(model: LoadedModel, { scale, isPlain, turret: chosen = 0 }: MachineSkinOptions): Steps<MachineArt> {
    const { def } = model;
    const frame: SkinFrame = { axes: UPRIGHT, offset: [0, 0, 0], scale };
    const pick = (part: string) => !NO_PARTS.test(part);
    const options = {
        frame, isPlain, pick, edge: EDGE, most: TRIANGLES,
        pose: (pose: { choose(name: string, number: number): void }) => pose.choose("turretNo", chosen),
    };
    const mesh = yield* cutSkin(model, { ...options, state: "damaged" });
    if (!mesh) {
        return undefined;
    }
    const voxels = readSkin(mesh, "metal");
    yield;
    const owner = (pattern: RegExp) => def.parts.map((_, i) => findOwner(def.parts, i, pattern));
    const turretOf = owner(TURRET), gunOf = owner(BARREL), rotorOf = owner(ROTOR), legOf = owner(LEG);
    const group = (isWanted: (part: number) => boolean) => {
        const picked = pickTriangles(mesh, isWanted);
        return picked.length ? createSkinPart(voxels, picked) : undefined;
    };
    const hull = group((part) => turretOf[part] < 0 && rotorOf[part] < 0 && legOf[part] < 0);
    if (!hull) {
        return undefined;
    }
    yield;
    const rotors = [...new Set(rotorOf.filter((part) => part >= 0))].flatMap((rotor): Rotor[] => {
        const spin = findSpin(model, rotor), blade = spin?.blades, axis = turnUpright(spin?.axis ?? (def.parts[rotor].name.startsWith("tail") ? [0, 0, 1] : [0, 1, 0]));
        const isBlade = (part: number) => !!blade && isWithin(def.parts, part, blade.part);
        const hub = locatePivot(def.parts, rotor, frame);
        const head = group((part) => rotorOf[part] === rotor && !isBlade(part)), flying = blade && group(isBlade);
        if (!head || !flying) {
            const part = head ?? flying;
            return part ? [{ part, axis, hub }] : [];
        }
        return [{ part: head, axis, hub, blades: { part: flying, count: blade.count, from: turnUpright(blade.from), hub: locatePivot(def.parts, blade.part, frame), turnsPerSecond: spin.turnsPerSecond } }];
    }).sort((a, b) => measureRotor(b) - measureRotor(a));
    const legs = [...new Set(legOf.filter((part) => part >= 0))].flatMap((leg): Leg[] => {
        const part = group((own) => legOf[own] === leg);
        const pivot = locatePivot(def.parts, leg, frame);
        return part ? [{ part, joint: { x: pivot.x - part.center.x, y: pivot.y - part.center.y, z: pivot.z - part.center.z } }] : [];
    });
    const { center, solid: { half } } = hull;
    const names = def.parts.map(({ name }) => name);
    const base = turretOf.find((part) => part >= 0);
    const axles = names.flatMap((name, i) => /^(wheel|tyre|steer)L/.test(name) ? [locatePivot(def.parts, i, frame).x] : []).sort((a, b) => b - a);
    yield;
    const barrel = gunOf.find((part) => part >= 0);
    const gunPart = barrel === undefined ? undefined : group((part) => gunOf[part] >= 0);
    // A gun without a turret around it is the turret itself.
    const turret = group((part) => turretOf[part] >= 0 && !(gunPart && gunOf[part] >= 0)) ?? gunPart;
    const gun: Gun | undefined = gunPart && turret !== gunPart ? { part: gunPart, hinge: locatePivot(def.parts, barrel!, frame) } : undefined;
    yield;
    const wheels = findWheels(model, mesh, voxels);
    yield;
    const ruin = def.states?.wreck ? yield* cutSkin(model, { ...options, state: "wreck", pick: (part) => pick(part) && findOwner(def.parts, names.indexOf(part), TURRET) < 0 }) : undefined;
    return {
        hull, turret, pivot: base === undefined ? undefined : locatePivot(def.parts, base, frame), gun, wheels, rotors, legs, paints: SKIN_PAINTS.metal, axles,
        hasTracks: names.some((name) => name.startsWith("track")),
        min: [center.x - half[0], center.y - half[1], 0], max: [center.x + half[0], center.y + half[1], center.z + half[2]],
        wreck: ruin && createSkinPart(readSkin(ruin, "metal")),
    };
}
/** Single blades with their places in the solid that holds all of them. */
export function sortBlades({ part: { solid, center }, count, from, hub }: RotorBlades, [ax, ay, az]: Rotor["axis"]): Part[] {
    const [bx, by, bz] = from;
    // A quarter of a turn further.
    const [cx, cy, cz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const step = (Math.PI * 2) / count, { places } = solid;
    return sortOut(solid, count, (voxel) => {
        const x = places[voxel * 3] + center.x - hub.x, y = places[voxel * 3 + 1] + center.y - hub.y, z = places[voxel * 3 + 2] + center.z - hub.z;
        const angle = Math.atan2(x * cx + y * cy + z * cz, x * bx + y * by + z * bz);
        return ((Math.round(angle / step) % count) + count) % count;
    }).filter((part): part is Part => !!part);
}
/** Which one of several turrets it carries right now. */
export function getTurretNumber(figure: Figure): number {
    const anim = figure.model.def.anims?.turretNo;
    if (!figure.hasOwnPose || anim?.kind !== "frames") {
        return 0;
    }
    const { pose } = figure;
    return Math.max(0, anim.parts.findIndex((part) => pose.matrices.subarray(part * 12, part * 12 + 3).some((value) => value)));
}
/** Numbers of the parts of its model that are the track on one side, 1 = left. */
export function findTrack({ skin: { mesh: { model: { def: { parts } } } } }: SkinnedSolid, side: number): number[] {
    return parts.flatMap(({ name }, i) => (side > 0 ? LEFT_TRACK : RIGHT_TRACK).test(name) ? [i] : []);
}
/** Is a triangle of a solid part of one of these, or fastened to it? */
export function createPartTest({ skin: { mesh: { model: { def: { parts } }, parts: partOf }, triangles } }: SkinnedSolid, wanted: ReadonlySet<number>): (voxel: number) => boolean {
    const isWanted: boolean[] = [];
    parts.forEach(({ parent }, i) => isWanted.push(wanted.has(i) || !!isWanted[parent]));
    return (voxel) => isWanted[partOf[triangles[voxel]]];
}
function findWheels({ def: { parts } }: LoadedModel, mesh: SkinMesh, voxels: Voxels): OwnWheel[] {
    const { frame, frame: { scale } } = mesh;
    const owners = parts.map((_, i) => findOwner(parts, i, WHEEL));
    const known: { radius: number; model: LoadedModel }[] = [];
    return [...new Set(owners)].flatMap((number): OwnWheel[] => {
        const picked = number < 0 ? [] : pickTriangles(mesh, (part) => owners[part] === number);
        if (!picked.length) {
            return [];
        }
        const { solid, solid: { radius } } = createSkinPart(voxels, picked);
        let same = known.find((other) => Math.abs(other.radius / radius - 1) < SAME_SIZE);
        if (!same) {
            known.push((same = { radius, model: createSkinModel([solid as SkinnedSolid]) }));
        }
        return [{ number, place: locatePivot(parts, number, frame), side: LEFT_WHEEL.test(parts[number].name) ? 1 : -1, model: same.model, scale }];
    });
}
function pickTriangles({ count, parts }: SkinMesh, isWanted: (part: number) => boolean): number[] {
    const picked: number[] = [];
    for (let i = 0; i < count; i++) {
        if (isWanted(parts[i])) {
            picked.push(i);
        }
    }
    return picked;
}
/** How a rotor turns. */
function findSpin({ def: { anims } }: LoadedModel, rotor: number) {
    for (const anim of Object.values(anims ?? {})) {
        if (anim.kind === "spin" && anim.part === rotor) {
            return anim;
        }
    }
    return undefined;
}
/** A direction of the model in the space of a solid. */
function turnUpright([x, y, z]: readonly [number, number, number]): [number, number, number] {
    return [x, -z, y];
}
/** Is a part this one, or fastened to it? */
function isWithin(parts: readonly PartDef[], part: number, wanted: number): boolean {
    for (let at = part; at >= 0; at = parts[at].parent) {
        if (at === wanted) {
            return true;
        }
    }
    return false;
}
function measureRotor({ part, blades }: Rotor): number {
    return (blades?.part ?? part).solid.radius;
}
