import type { SmallFabric } from "../../wreck/death/fabric";
import type { SingleName } from "../levels";
/** A house of each material: how it breaks, how it lands, and how it groans when it loses its hold. */
export type RuinSounds = readonly [breaks: SingleName, lands: SingleName, groans: SingleName];
const STONE: RuinSounds = ["wallsBreak", "wallsLand", "groanStone"];
const RUINS: Readonly<Record<SmallFabric, RuinSounds>> = {
    concrete: STONE, sand: STONE, steel: ["hallBreak", "hallLand", "groanSteel"], wood: ["timberBreak", "timberLand", "groanWood"],
};
export function getRuin(fabric: SmallFabric): RuinSounds {
    return RUINS[fabric];
}
