import type * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { VfxRandom } from "../../../core/VfxRandom";
import { breakHull, tearHull, type BrokenHull, type HullArt } from "../../skin/hullSkin";
import type { SkinFigures } from "../../skin/SkinFigures";
import type { Skin, SkinnedSolid } from "../../skin/SkinModel";
import type { Part } from "../../solid/Solid";
import { VOXEL } from "../../units";
/** Paint stays visible below the soot. */
const MOST_SOOT = 0.8;
/** What the 3D view showed of a ship when its end came. */
export interface HullSkin {
    readonly art: HullArt;
    readonly figure: Figure;
    /** Colour of its owner, 0xRRGGBB. */
    readonly color?: number;
    /** Traces of the hits on it. */
    readonly scars?: Skin["scars"];
    /** Where it broke in two, and what came out of that. */
    broken?: BrokenHull & { x: number };
}
/** Both parts of a ship that breaks have to fit together, so it is broken only once. @param x In world units from its middle to the bow */
export function breakSkin(skin: HullSkin, x: number, random: VfxRandom): BrokenHull {
    if (skin.broken?.x !== x) {
        skin.broken = { x, ...breakHull(skin.art, x / VOXEL, random) };
    }
    return skin.broken;
}
/** From the space of a solid to the world, row by row, for a ship that is there. */
export function getRotation({ elements: e }: THREE.Matrix4): Float32Array {
    return Float32Array.of(e[0], -e[8], e[4], e[1], -e[9], e[5], e[2], -e[10], e[6]);
}
/** A ship of the 3D view or half of it: its own model, into which explosions tear holes. */
export class HulkSkin {
    private readonly place = { x: 0, y: 0, z: 0, rotation: new Float32Array(9) as ArrayLike<number>, rust: 0, mud: 0, soot: 0, heat: 0, eaten: 0, hasPower: false, isAfloat: true };
    constructor(private readonly skin: HullSkin, private part: Part) {
        if (skin.scars?.length && part.solid.skin) {
            const solid = part.solid.clone();
            solid.skin!.scars = skin.scars;
            this.part = { ...part, solid };
        }
    }
    /** Returns what was torn off. Lengths are world units in the space of the ship. */
    tear(x: number, y: number, z: number, radius: number, random: VfxRandom): Part[] {
        const torn = tearHull(this.part, { x: x / VOXEL, y: -z / VOXEL, z: y / VOXEL }, radius / VOXEL, random);
        if (torn) {
            this.part = torn.hull;
        }
        return torn?.chunks ?? [];
    }
    /** @param toWorld From the space of the ship to the world */
    show(figures: SkinFigures, toWorld: THREE.Matrix4, soot: number, heat: number): void {
        const { place, part: { solid, center }, skin: { figure, color } } = this, { elements: e } = toWorld;
        const x = center.x * VOXEL, y = center.z * VOXEL, z = -center.y * VOXEL;
        figures.show(solid as SkinnedSolid, Object.assign(place, {
            x: e[0] * x + e[4] * y + e[8] * z + e[12], y: e[1] * x + e[5] * y + e[9] * z + e[13], z: e[2] * x + e[6] * y + e[10] * z + e[14],
            rotation: getRotation(toWorld), color, rust: figure.rust, mud: figure.mud, soot: Math.max(figure.soot, soot * MOST_SOOT), heat, cover: figure,
        }));
    }
}
