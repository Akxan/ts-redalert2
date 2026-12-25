import { TheaterType } from "@/engine/TheaterType";
import { Surface } from "../../core/GroundModel";
import type { GroundTones } from "../../traffic/groundTones";
/**
 * Dust in full daylight. Fine grains throw nearly all light back, so it is much brighter than the ground it comes from, but it keeps its
 * hue: grey would look like smoke.
 */
const TONES: Readonly<Record<Surface, number>> = {
    [Surface.Soil]: 0xe0b888, [Surface.Grass]: 0xd2c194, [Surface.Hard]: 0xe0d8c8, [Surface.Rock]: 0xd9cdb8, [Surface.Sand]: 0xffe6ba, [Surface.Snow]: 0xf4f8ff, [Surface.Water]: 0xf0f4f6,
};
/** The damp earth in a crater, and what frozen earth gives. */
const DUG = 0xc89c70;
const FROZEN = 0xd6c6b2;
/** @returns Colour of the dust for every colour table of `tones` that dust can have */
export function createDustTones({ dust, dug, mud }: Pick<GroundTones, "dust" | "dug" | "mud">, theater: TheaterType): Map<number, number> {
    const colors = new Map<number, number>([[mud, DUG], [dug, DUG]]);
    for (const surface of [Surface.Rock, Surface.Hard, Surface.Grass, Surface.Soil, Surface.Sand, Surface.Snow]) {
        const isEarth = surface === Surface.Soil || surface === Surface.Grass;
        colors.set(dust[surface], isEarth && theater === TheaterType.Snow ? FROZEN : TONES[surface]);
    }
    return colors;
}
/** Whatever else falls to dust: as bright as that, with a hint of its own colour. @param color 0xRRGGBB */
export function getPale(color: number): number {
    const red = color >> 16 & 255, green = color >> 8 & 255, blue = color & 255, most = Math.max(red, green, blue, 1), bright = 150 + 0.38 * most;
    const change = (value: number, tint: number) => Math.min(255, Math.round((0.45 + 0.55 * value / most) * bright * tint));
    return change(red, 1.02) << 16 | change(green, 1) << 8 | change(blue, 0.97);
}
