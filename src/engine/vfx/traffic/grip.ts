import { Surface } from "../core/GroundModel";
import type { Bed } from "../traction/Traction";
import type { Footing } from "./Footing";
import type { Mover } from "./Mover";
import { Drive } from "./UnitProfile";
/** What dry ground holds before tracks slip, as a share of the weight on them. */
const GRIP: Record<Surface, number> = {
    [Surface.Soil]: 0.78,
    [Surface.Grass]: 0.74,
    [Surface.Hard]: 0.95,
    [Surface.Rock]: 0.85,
    [Surface.Sand]: 0.56,
    [Surface.Snow]: 0.4,
    [Surface.Water]: 0.6,
};
/** What the ground holds back, in the same measure. */
const DRAG: Record<Surface, number> = {
    [Surface.Soil]: 0.05,
    [Surface.Grass]: 0.05,
    [Surface.Hard]: 0.02,
    [Surface.Rock]: 0.03,
    [Surface.Sand]: 0.1,
    [Surface.Snow]: 0.1,
    [Surface.Water]: 0.08,
};
const ICE_GRIP = 0.17;
const MUD_GRIP = 0.36;
const SLUSH_GRIP = 0.28;
const WET_GRASS = 0.35;
const WET_ROAD = 0.15;
const BLOOD_LOSS = 0.35;
/** Earth that a shell has turned over. */
const DUG_GRIP = 0.8;
const DUG = -8;
/** Share of the grip on clean ground that a tread full of mud or snow loses until it has thrown it off. */
const CLOGGED = 0.35;
/** Share that the running gear makes of the grip. */
const GEAR: Partial<Record<Drive, number>> = {
    [Drive.Tracks]: 1,
    [Drive.Wheels]: 0.78,
    [Drive.Legs]: 1.25,
    [Drive.Paws]: 1.1,
    [Drive.Boots]: 1,
};
/** World units of water that hold a vehicle back with its whole weight. */
const FLOOD = 400;
/** An air cushion has hardly any hold on the ground, and a ship has little in the water. */
const FLOATING: Partial<Record<Drive, Pick<Bed, "grip" | "drag" | "loose">>> = {
    [Drive.Hover]: { grip: 0.3, drag: 0.01, loose: 0 },
    [Drive.Ship]: { grip: 0.22, drag: 0.1, loose: 0 },
    [Drive.Fins]: { grip: 0.35, drag: 0.08, loose: 0 },
};
/**
 * Works out what the ground is worth for the drive of a unit.
 * @param footing Must have read this place last
 * @param relief How far the ground is below the map
 */
export function measureGround(footing: Footing, relief: number, { soles, traction: { bed }, unit: { profile: { drive, heft } } }: Mover): void {
    const floating = FLOATING[drive];
    if (floating) {
        Object.assign(bed, floating);
        return;
    }
    const { surface, mud, wet, blood, puddle, slush, ice, onDeck } = footing;
    const isDug = !onDeck && relief < DUG;
    let grip = GRIP[surface];
    if (slush) {
        grip = SLUSH_GRIP;
    }
    else if (mud) {
        grip += (MUD_GRIP - grip) * mud;
    }
    else if (surface === Surface.Grass) {
        grip *= 1 - WET_GRASS * wet;
    }
    else if (surface === Surface.Hard) {
        grip *= 1 - WET_ROAD * wet;
    }
    if (puddle && surface !== Surface.Hard) {
        grip = Math.min(grip, MUD_GRIP * 1.15);
    }
    else if (!footing.snow && !footing.muddy) {
        grip *= 1 - CLOGGED * soles.clogged;
    }
    grip += (Math.min(grip, ICE_GRIP) - grip) * ice;
    bed.care = ice;
    bed.grip = grip * (1 - BLOOD_LOSS * blood) * (isDug ? DUG_GRIP : 1) * (GEAR[drive] ?? 1);
    // Heavy ones sink in deeper.
    bed.drag = DRAG[surface] + (0.07 * mud + (isDug ? 0.03 : 0) + (footing.snow ? 0.04 : 0)) * (0.6 + 0.5 * heft) + puddle / FLOOD;
    bed.loose = surface === Surface.Hard && !footing.snow ? 0.1 : isDug || mud || footing.snow ? 1 : 0.5;
}
