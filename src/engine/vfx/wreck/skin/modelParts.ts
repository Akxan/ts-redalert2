import type { PartDef } from "@/engine/view3d/model/ModelPack";
import type { Place } from "../solid/Solid";
import { VOXEL } from "../units";
import type { SkinFrame } from "./SkinMesh";
/** The part itself or the highest one above it whose name fits, -1 = none. */
export function findOwner(parts: readonly PartDef[], part: number, pattern: RegExp): number {
    let found = -1;
    for (let at = part; at >= 0; at = parts[at].parent) {
        if (pattern.test(parts[at].name)) {
            found = at;
        }
    }
    return found;
}
/** Where a part of a model is fastened, in the space of a solid. */
export function locatePivot(parts: readonly PartDef[], part: number, { axes, offset, scale }: SkinFrame): Place {
    let [x, y, z] = [0, 0, 0];
    for (let at = part; at >= 0; at = parts[at].parent) {
        x += parts[at].pivot[0];
        y += parts[at].pivot[1];
        z += parts[at].pivot[2];
    }
    const size = scale / VOXEL;
    return {
        x: (axes[0] * x + axes[1] * y + axes[2] * z) * size + offset[0], y: (axes[3] * x + axes[4] * y + axes[5] * z) * size + offset[1],
        z: (axes[6] * x + axes[7] * y + axes[8] * z) * size + offset[2],
    };
}
