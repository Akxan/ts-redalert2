import type { Techno } from '../gameobject/Techno';
import { LocomotorType } from '../type/LocomotorType';
import { SpeedType } from '../type/SpeedType';
/** People and animals, up to the waist in it. */
const BODY = 100;
/** Vehicles that float on a cushion of air or drive into the water. */
const AMPHIBIOUS = 50;
/** A hull of steel leads the current around the crew. */
const SHIP = 35;
/** Wheels and tracks in a puddle. */
const VEHICLE = 25;
/** Percent of the current that a unit in the liquid feels. */
export function getExposure(unit: Techno): number {
    const { rules } = unit;
    if (unit.isAircraft() || rules.consideredAircraft || isInsulated(unit)) {
        return 0;
    }
    if (unit.isInfantry() || rules.organic) {
        return BODY;
    }
    if (rules.locomotor === LocomotorType.Hover || rules.speedType === SpeedType.Amphibious || rules.speedType === SpeedType.FloatBeach) {
        return AMPHIBIOUS;
    }
    return rules.naval ? SHIP : VEHICLE;
}
/** Who fires electric bolts himself is protected against them: Tesla troopers, Tesla tanks, also an IFV with such a trooper in it. */
function isInsulated(unit: Techno): boolean {
    return !!unit.armedTrait?.getWeapons().some(({ rules }) => rules.isElectricBolt);
}
