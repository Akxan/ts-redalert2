import type { Vector3 } from "three";
import { Surface } from "../core/GroundModel";
import type { VfxPalette } from "../core/VfxPalette";
/** Colour of the dust that a blow throws up, in daylight. */
const EARTH: Readonly<Record<Surface, readonly [number, number, number]>> = {
    [Surface.Soil]: [0.44, 0.33, 0.23],
    [Surface.Grass]: [0.41, 0.35, 0.24],
    [Surface.Hard]: [0.42, 0.40, 0.38],
    [Surface.Rock]: [0.42, 0.39, 0.36],
    [Surface.Sand]: [0.66, 0.52, 0.34],
    [Surface.Snow]: [0.74, 0.77, 0.84],
    [Surface.Water]: [0.52, 0.62, 0.66],
};
/** @param color Becomes that of the dust of a surface */
export function paintEarth(color: Vector3, surface: Surface): void {
    color.fromArray(EARTH[surface] ?? EARTH[Surface.Soil]);
}
/** Size of a puff of dust from something as small as a person, 1 = that of a vehicle. */
export const SMALL_PUFF = 0.55;
/** Row of the colours of fine rust. */
export function getRustRow(palette: VfxPalette): number {
    return palette.addRamp("iron.rust", [0x1c0d08, 0x31170c, 0x4a2310, 0x673216, 0x84461f, 0x9e5c2e]) ?? palette.row("dust");
}
