import { findLumps, halve } from "@/engine/view3d/things/cutRock";
import { hash } from "@/engine/view3d/things/hash";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { CornerList, joinCorners } from "../../core/pieces/CornerList";
import { markPiece, Surface } from "./SkinModel";
/** A board, post or box that was a part of something. */
export interface LoosePart {
    /** Under which its model shows it alone. */
    readonly state: string;
    /** Its middle in the whole thing, in world units. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** From its middle to its furthest corner. */
    readonly reach: number;
}
/** Something that was nailed together, as its single parts. */
export interface PartedModel {
    readonly model: LoadedModel;
    readonly parts: readonly LoosePart[];
}
/** Boards that reach further than this from their middle break in two. */
const SNAPS = 70;
/** With more parts than that nobody can tell them apart any more. */
const MOST = 24;
const known = new WeakMap<LoadedModel, PartedModel>();
/** Takes a fence, a pallet or a stack of boxes apart where its parts only touch each other. It is done at once and only the first time. */
export function takeApart(model: LoadedModel): PartedModel {
    let parted = known.get(model);
    if (!parted) {
        known.set(model, (parted = part(model)));
    }
    return parted;
}
function part(model: LoadedModel): PartedModel {
    const { name, def, source } = model, lists: CornerList[] = [], states: Record<string, [number, number]> = {}, parts: LoosePart[] = [];
    const boards = findLumps(model).slice(0, MOST).flatMap((lump, number) => {
        const { sizeX, sizeZ, reach } = measure(lump.faces), draw = (kind: number) => hash(number, name.length, kind);
        const [near, far] = reach > SNAPS ? halve(lump, Math.atan2(sizeZ, sizeX), draw, 5) : [];
        return near && far ? [near, far] : [lump];
    });
    let first = 0;
    for (const { faces } of boards) {
        const list = new CornerList(), { x, y, z, reach } = measure(faces), state = String(parts.length);
        faces.forEach(({ corners, kind }) => list.add(corners, kind, markPiece(Surface.Clean, 0)));
        states[state] = [first, list.count];
        first += list.count;
        lists.push(list);
        parts.push({ state, x, y, z, reach });
    }
    const whole: [number, number] = [0, first];
    return {
        model: {
            name: `${name}/parts`, source: joinCorners(source, lists), tops: model.tops, clip: () => undefined, range: (state) => states[state] ?? whole,
            def: { kind: def.kind, range: whole, states, bounds: def.bounds, parts: [{ name: "body", parent: -1, pivot: [0, 0, 0] }] },
        },
        parts,
    };
}
function measure(faces: ReturnType<typeof findLumps>[number]["faces"]) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const { corners } of faces) {
        for (const corner of corners) {
            for (let axis = 0; axis < 3; axis++) {
                min[axis] = Math.min(min[axis], corner[axis]);
                max[axis] = Math.max(max[axis], corner[axis]);
            }
        }
    }
    const [sizeX, sizeY, sizeZ] = max.map((value, axis) => value - min[axis]), [x, y, z] = max.map((value, axis) => (value + min[axis]) / 2);
    return { x, y, z, sizeX, sizeZ, reach: Math.hypot(sizeX, sizeY, sizeZ) / 2 };
}
