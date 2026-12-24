import type { Mover } from "./Mover";
import type { TrafficKit } from "./TrafficKit";
import { Drive, type UnitProfile } from "./UnitProfile";
/** World units of the way between two looks for remains in front of a unit. */
const STEP = 32;
/** World units beside a unit in which they wake up. */
const MARGIN = 30;
/** 1 = a soldier. */
const WALKERS: Partial<Record<Drive, number>> = { [Drive.Boots]: 1, [Drive.Jetpack]: 1, [Drive.Paws]: 0.45, [Drive.Legs]: 3 };
const HOVERCRAFT = 6;
const LIGHTEST_VEHICLE = 5;
const HEAVY_TANK = 45;
/** Wreckage, rubble and limbs in the way of units: boots kick them, hulls push them aside, tracks crush them. */
export class Litter {
    constructor(private kit: TrafficKit) { }
    update(mover: Mover): void {
        const { ctx: { bodies, ground }, footing } = this.kit;
        const { x, z, dirX, dirZ, vx, vz, way, unit: { profile } } = mover;
        const mass = getMass(profile);
        if (!mass) {
            return;
        }
        // The match has a unit in a crater above it, and a hovercraft above its skirt.
        const y = ground.floorY(x, z, mover.y) + (profile.drive === Drive.Hover ? 0 : footing.heightOf(x, mover.y, z));
        if (way.first(STEP) <= way.last(STEP)) {
            const ahead = profile.front * 0.6;
            bodies.stir(x + dirX * ahead, y, z + dirZ * ahead, profile.side + MARGIN, mass);
        }
        bodies.meet({ x, y, z, dirX, dirZ, vx, vz }, profile, mass);
    }
}
function getMass({ drive, heft }: UnitProfile): number | undefined {
    switch (drive) {
        case Drive.Tracks:
        case Drive.Wheels:
            return LIGHTEST_VEHICLE + (HEAVY_TANK - LIGHTEST_VEHICLE) * heft;
        case Drive.Hover:
            return HOVERCRAFT;
        default:
            return WALKERS[drive];
    }
}
