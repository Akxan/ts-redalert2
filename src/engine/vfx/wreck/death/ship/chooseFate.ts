import type { VfxRandom } from "../../../core/VfxRandom";
import { breakInTwo, burnDown, capsize, ditch, dragUnder, holed, implode, somersault, swamp, type Fate } from "./fates";
import { Blow, Vessel } from "./vessel";
type Chances = readonly (readonly [Fate, number])[];
/** How ships with ammunition on board end, by what hit them last. */
const WARSHIP: Record<Blow, Chances> = {
    [Blow.Light]: [[burnDown, 5], [capsize, 4]],
    [Blow.Shell]: [[breakInTwo, 4], [burnDown, 3], [capsize, 3]],
    [Blow.Bomb]: [[breakInTwo, 6], [burnDown, 3], [capsize, 1]],
    [Blow.Torpedo]: [[holed, 6], [breakInTwo, 3], [capsize, 1]],
    [Blow.Heat]: [[burnDown, 7], [breakInTwo, 3]],
    [Blow.Shake]: [[capsize, 6], [holed, 2]],
};
/** Without ammunition nothing breaks them but a torpedo or a bomb. */
const LINER: Record<Blow, Chances> = {
    [Blow.Light]: [[burnDown, 4], [capsize, 6]],
    [Blow.Shell]: [[burnDown, 5], [capsize, 5]],
    [Blow.Bomb]: [[burnDown, 5], [breakInTwo, 5]],
    [Blow.Torpedo]: [[holed, 7], [breakInTwo, 3]],
    [Blow.Heat]: [[burnDown, 1]],
    [Blow.Shake]: [[capsize, 1]],
};
/** A flight deck is too long to break often, and what rolls off it has to be seen. */
const CARRIER: Record<Blow, Chances> = {
    [Blow.Light]: [[capsize, 6], [burnDown, 4]],
    [Blow.Shell]: [[capsize, 5], [burnDown, 4], [breakInTwo, 2]],
    [Blow.Bomb]: [[capsize, 3], [burnDown, 4], [breakInTwo, 3]],
    [Blow.Torpedo]: [[capsize, 5], [holed, 4], [breakInTwo, 1]],
    [Blow.Heat]: [[burnDown, 1]],
    [Blow.Shake]: [[capsize, 1]],
};
/** Weapon, kind of ship and chance decide how it goes down. */
export function chooseFate(vessel: Vessel, blow: Blow, isPulledDown: boolean, random: VfxRandom): Fate {
    if (isPulledDown) {
        return dragUnder;
    }
    switch (vessel) {
        case Vessel.Submarine:
            return implode;
        case Vessel.Lander:
            return swamp;
        case Vessel.Boat:
            return somersault;
        case Vessel.Aircraft:
            return ditch;
        case Vessel.Carrier:
            return pick(CARRIER[blow], random);
        case Vessel.Liner:
            return pick(LINER[blow], random);
        default:
            return pick(WARSHIP[blow], random);
    }
}
function pick(chances: Chances, random: VfxRandom): Fate {
    let left = random.next() * chances.reduce((sum, [, weight]) => sum + weight, 0);
    return (chances.find(([, weight]) => (left -= weight) < 0) ?? chances[0])[0];
}
