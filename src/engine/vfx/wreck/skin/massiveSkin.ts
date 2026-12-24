import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { Steps } from "../art/ArtCache";
import type { MassiveArt } from "../art/massiveArt";
import type { Core } from "../solid/paints";
import { cutSkin } from "./SkinMesh";
import { createSkinPart, readSkin, SKIN_PAINTS } from "./skinPart";
/** Longest edge of a triangle, in world units. */
const EDGE = 30;
const TRIANGLES = 2600;
export interface MassiveSkinOptions {
    state: string;
    /** Origin of the model from the middle of the footprint, in voxels: to the front, to the left, up. */
    offset: readonly [number, number, number];
    scale: number;
    core: Core;
    isPlain: boolean;
}
/** A wall, a fence or a piece of a bridge, cut out of its own model. What is of concrete or stone is not hollow where it breaks. */
export function* skinMassive(model: LoadedModel, { state, offset, scale, core, isPlain }: MassiveSkinOptions): Steps<MassiveArt> {
    const mesh = yield* cutSkin(model, { frame: { axes: [0, 0, -1, -1, 0, 0, 0, 1, 0], offset, scale }, state, isPlain, edge: EDGE, most: TRIANGLES });
    if (!mesh) {
        return undefined;
    }
    yield;
    const whole = createSkinPart(readSkin(mesh, core, core === "stone"));
    const { solid: { support }, center } = whole;
    let height = 0;
    for (let i = 2; i < support.length; i += 3) {
        height = Math.max(height, center.z + support[i]);
    }
    return { whole, paints: SKIN_PAINTS[core], height, boxes: [], middle: { x: 0, z: 0 }, inside: 0 };
}
