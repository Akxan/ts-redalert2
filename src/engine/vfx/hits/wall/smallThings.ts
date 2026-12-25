import type { Figure } from "@/engine/view3d/model/Figure";
import { blowsItselfUp } from "../../wreck/match/deathKind";
import type { HitTarget } from "../matchTypes";
/** Walls, lamps, signs, flags, crates: nobody lives in there, no curtain hangs out of them and no pipe bursts. Every house has places on its model where it burns. */
export function isSmallThing(target: HitTarget, figure: Figure | undefined): boolean {
    return !!target.wallTrait || target.isBuilding() && !!figure && !figure.model.def.points?.fire;
}
/** Barrels of fuel and boxes full of shells. */
export function isExplosive(target: HitTarget): boolean {
    return target.isBuilding() && blowsItselfUp(target);
}
