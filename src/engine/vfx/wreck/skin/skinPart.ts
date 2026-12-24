import { VfxRandom } from "../../core/VfxRandom";
import { encodeDirection } from "../solid/directions";
import { Shading, type Core, type PaintSet } from "../solid/paints";
import { createGrain, createPart, range, type Part, type Voxels } from "../solid/Solid";
import { findFaces } from "./SkinModel";
import type { SkinMesh } from "./SkinMesh";
/** Skins bring their own colours, so a solid that has one needs none. */
export const SKIN_PAINTS: Record<Core, PaintSet> = { metal: createSet("metal"), stone: createSet("stone"), wood: createSet("wood") };
/**
 * Makes a solid of a skin or of some of its triangles.
 * @param isMassive Whether it is filled where it breaks
 */
export function createSkinPart(voxels: Voxels, triangles?: ArrayLike<number>): Part {
    return createPart(voxels, triangles ?? range(voxels.facings.length));
}
/** The triangles of a skin as voxels, all solids of a thing are cut out of these. */
export function readSkin(mesh: SkinMesh, core: Core, isMassive = false): Voxels {
    const { count, corners, points, model: { name } } = mesh, faces = findFaces(mesh);
    const places = new Float32Array(count * 3);
    const facings = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
        const a = corners[i * 3] * 3, b = corners[i * 3 + 1] * 3, c = corners[i * 3 + 2] * 3;
        for (let axis = 0; axis < 3; axis++) {
            places[i * 3 + axis] = (points[a + axis] + points[b + axis] + points[c + axis]) / 3;
        }
        facings[i] = encodeDirection(faces[i * 3], faces[i * 3 + 1], faces[i * 3 + 2]);
    }
    return {
        places, facings, paints: new Uint8Array(count), grain: createGrain(places, VfxRandom.fromName(name)), glow: new Uint8Array(count), set: SKIN_PAINTS[core],
        skin: { mesh, triangles: range(count), origin: { x: 0, y: 0, z: 0 }, isMassive },
    };
}
function createSet(core: Core): PaintSet {
    const none = new Uint8Array(256);
    return { colors: [], tones: none, charred: none, darker: none, shading: Shading.Model, steps: 1, core };
}
