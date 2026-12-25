import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import type { ModelSurface } from "@/engine/view3d/model/ModelSurface";
import { isLeaf } from "../matter";
/** Where something slender comes out of the ground, in world units from the origin of its model. */
export interface Trunk {
    readonly x: number;
    readonly z: number;
}
/** Share of the height, and at least so many world units, that belong to its foot. */
const FOOT = 0.09;
const LOWEST = 9;
/** Corners of the foot that are closer together than this belong to the same trunk. */
const THICK = 38;
/** A thicket has no more trunks than this that anybody aims at. */
const MOST = 9;
/** What stands on one foot narrower than this share of its width, or is so many times higher than its foot is wide, is a pole. */
const NARROW = 0.5;
const SLENDER = 3.2;
const known = new WeakMap<LoadedModel, readonly Trunk[]>();
/** The trunks of a tree, the mast of a lamp, the post of a sign. None for everything that stands broad on the ground. */
export function findTrunks(model: LoadedModel, surface: ModelSurface): readonly Trunk[] {
    let trunks = known.get(model);
    if (!trunks) {
        known.set(model, (trunks = measure(model, surface)));
    }
    return trunks;
}
function measure({ def: { kind, bounds, parts }, range, source: { index: { array: corners }, attributes: { position: { array: places }, aPart: { array: marks } } } }: LoadedModel, surface: ModelSurface): readonly Trunk[] {
    if (kind !== "tree" && kind !== "prop" && kind !== "building") {
        return [];
    }
    const pivots = parts.map((_, part) => surface.pivotOf(part)), [first, count] = range("", "core"), [minX, minY, minZ, maxX, maxY, maxZ] = bounds, top = minY + Math.max(LOWEST, (maxY - minY) * FOOT);
    const groups: { x: number; z: number; count: number }[] = [];
    let left = Infinity, right = -Infinity, back = Infinity, front = -Infinity;
    for (let i = first; i < first + count; i++) {
        const at = corners[i] * 4, pivot = pivots[marks[at]], y = places[at + 1] * POSITION_STEP + pivot.y;
        if (y > top || isLeaf(marks[at + 1])) {
            continue;
        }
        const x = places[at] * POSITION_STEP + pivot.x, z = places[at + 2] * POSITION_STEP + pivot.z;
        left = Math.min(left, x);
        right = Math.max(right, x);
        back = Math.min(back, z);
        front = Math.max(front, z);
        const group = groups.find((one) => Math.hypot(one.x / one.count - x, one.z / one.count - z) < THICK);
        if (group) {
            group.x += x;
            group.z += z;
            group.count++;
        }
        else {
            groups.push({ x, z, count: 1 });
        }
    }
    const wide = Math.max(right - left, front - back), isPole = groups.length === 1 && (wide < Math.max(maxX - minX, maxZ - minZ) * NARROW || maxY > wide * SLENDER);
    return kind === "tree" ? groups.slice(0, MOST).map((group) => ({ x: group.x / group.count, z: group.z / group.count }))
        : isPole ? [{ x: (left + right) / 2, z: (back + front) / 2 }] : [];
}
