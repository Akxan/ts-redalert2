import type { VoxelCloud } from "../cut/VoxelCloud";
import { choosePaints, Shading, type PaintSet } from "../solid/paints";
import { solidFromCloud, type Part, type Place } from "../solid/Solid";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { Steps } from "./ArtCache";
/** Layers above the lowest voxel that touch the ground. */
const TREAD = 1.6;
/** Half the length of a wheel, in voxels. */
const WHEEL = 3;
/** Tracks touch the ground over a larger share of the length than wheels. */
const TRACK_SHARE = 0.42;
/** Turns around an axis. */
export interface Rotor {
    part: Part;
    axis: readonly [number, number, number];
    /** A place on the axis, in the space of the machine. Its own middle if left out. */
    hub?: Readonly<Place>;
    /** Only of models. Then `part` is what holds them. */
    blades?: RotorBlades;
}
export interface RotorBlades {
    part: Part;
    count: number;
    /** Where the first one points, in the space of the machine. */
    from: readonly [number, number, number];
    hub: Readonly<Place>;
    turnsPerSecond: number;
}
export interface Leg {
    part: Part;
    /** Where it is fastened to the body, from its own centre. */
    joint: Readonly<Place>;
}
/** A gun that sinks when nothing holds it up any more. */
export interface Gun {
    part: Part;
    /** Around which it moves up and down. */
    hinge: Readonly<Place>;
}
/** A wheel of a model that can come off. */
export interface OwnWheel {
    /** Number of its part in the model. */
    number: number;
    /** Its middle. */
    place: Readonly<Place>;
    /** 1 = on the left side, -1 = on the right side. */
    side: number;
    /** All of about the same size share one. */
    model: LoadedModel;
    /** How much larger than this model it is. */
    scale: number;
}
/** A machine that can be taken to pieces. Lengths are voxels in the space of the unit: to the front, to the left, up. */
export interface MachineArt {
    hull: Part;
    turret?: Part;
    /** Around which it turns, if that is not the middle of the hull. */
    pivot?: Readonly<Place>;
    /** Of the turret, if it can move for itself. */
    gun?: Gun;
    /** Only of models, the others lose wheels that are pictures of their own. */
    wheels?: readonly OwnWheel[];
    /** The largest one first. They do not belong to the hull. */
    rotors: readonly Rotor[];
    /** Of robots. */
    legs: readonly Leg[];
    paints: PaintSet;
    min: readonly [number, number, number];
    max: readonly [number, number, number];
    /** Places along the hull that touch the ground, for wheels that come off there. */
    axles: readonly number[];
    /** Whether its lowest part runs along most of the hull like tracks do. */
    hasTracks: boolean;
    /** What a fire leaves of the hull, only of those that have a model for that. */
    wreck?: Part;
}
/** The voxels of a machine, each part of it that moves for itself. */
export interface MachineModel {
    hull: VoxelCloud;
    turret?: VoxelCloud;
    rotors: readonly { cloud: VoxelCloud; axis: Rotor["axis"] }[];
}
export function* cutMachine(name: string, { hull, turret, rotors }: MachineModel, getColor: (index: number) => number): Steps<MachineArt> {
    const used = [hull, ...(turret ? [turret] : []), ...rotors.map(({ cloud }) => cloud)].flatMap(({ colors }) => [...colors]);
    const paints = choosePaints(used, getColor, Shading.Model, "metal");
    yield;
    const hullPart = solidFromCloud(hull, paints, name);
    yield;
    const { min, max } = hull.getBounds();
    const contacts = findContacts(hull, min[0], max[0], min[2]);
    const length = max[0] - min[0];
    const hasTracks = contacts.some(([from, to]) => to - from > length * TRACK_SHARE);
    return {
        hull: hullPart, turret: turret && solidFromCloud(turret, paints, name + ":turret"), paints, min, max, hasTracks,
        rotors: rotors.map(({ cloud, axis }, i) => ({ part: solidFromCloud(cloud, paints, `${name}:rotor${i}`), axis }))
            .sort((a, b) => b.part.solid.radius - a.part.solid.radius),
        // Wheels close to each other look like one long one.
        axles: contacts.flatMap(([from, to]) => to - from > length * TRACK_SHARE ? [from + WHEEL, to - WHEEL] : [(from + to) / 2]), legs: [],
    };
}
/** Stretches of the length in which the hull touches the ground. */
function findContacts({ positions, count }: VoxelCloud, back: number, front: number, bottom: number): [number, number][] {
    const touches = new Uint8Array(Math.ceil(front - back) + 2);
    for (let i = 0; i < count; i++) {
        if (positions[i * 3 + 2] < bottom + TREAD) {
            touches[Math.floor(positions[i * 3] - back)] = 1;
        }
    }
    const result: [number, number][] = [];
    let start = -1;
    for (let i = 0; i <= touches.length; i++) {
        if (touches[i] && start < 0) {
            start = i;
        }
        else if (!touches[i] && !touches[i + 1] && start >= 0) {
            result.push([back + start, back + i]);
            start = -1;
        }
    }
    return result.filter(([from, to]) => to - from >= 2);
}
