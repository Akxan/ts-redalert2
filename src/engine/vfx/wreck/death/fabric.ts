import type { BodyType } from "../../core/BodyPool";
import { RAMPS, type VfxPalette } from "../../core/VfxPalette";
import type { Material } from "../../core/VfxSignals";
import type { DebrisTypes } from "../pieces/DebrisTypes";
import type { Fabric } from "../sprites/rubbleSprites";
/** What small things can be made of. */
export type SmallFabric = Fabric | "sand";
const CONCRETE = "wreck.concrete";
const PLASTER = "wreck.plaster";
const DUST: Record<SmallFabric, string> = { concrete: CONCRETE, steel: "smoke", wood: PLASTER, sand: "sand" };
const MATERIALS: Record<SmallFabric, Material> = { concrete: "stone", steel: "metal", wood: "wood", sand: "stone" };
/** Dust of broken concrete is darker and warmer than steam. That of old houses is browner, but not as yellow as sand. */
export function addDustColors(palette: VfxPalette): void {
    const { smoke, earth } = RAMPS;
    palette.addRamp(PLASTER, [earth[1], smoke[2], smoke[3], smoke[4], smoke[4], smoke[5], smoke[5], earth[5]]);
    palette.addRamp(CONCRETE, [smoke[2], smoke[3], smoke[4], smoke[4], smoke[5], smoke[5], smoke[5], smoke[6]]);
}
export function getDustRow(palette: VfxPalette, fabric: SmallFabric): number {
    return palette.row(DUST[fabric]);
}
export function getMaterial(fabric: SmallFabric): Material {
    return MATERIALS[fabric];
}
/**
 * Loose pieces that such a structure breaks into. Common ones are in the list more than once.
 * @param isCharred One of the strongest explosions has torn it apart
 */
export function getFabricTypes(debris: DebrisTypes, fabric: Fabric, isCharred = false): BodyType[] {
    if (isCharred) {
        return debris.charred[fabric];
    }
    switch (fabric) {
        case "wood":
            return [debris.plank, debris.plank, debris.burningPlank, debris.brick, debris.splinter];
        case "steel":
            return [debris.beam, debris.chunk, ...debris.metal, debris.burningMetal[0]];
        default:
            return [debris.chunk, debris.chunk, debris.brick, debris.brick, debris.beam];
    }
}
