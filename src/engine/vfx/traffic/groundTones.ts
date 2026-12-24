import { TheaterType } from "@/engine/TheaterType";
import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { RAMPS } from "../core/VfxPalette";
import { FROZEN_EARTH, LOAM, MUD_TONES, SAND } from "../terrain/terrainTones";
import { Smear } from "./Soles";
/** Fine sand in the air has less colour than on the ground. */
const SAND_DUST = [0x8c7b5b, 0x988766, 0xa49371, 0xb09f7d, 0xbbab8a, 0xc6b798, 0xd1c4a7, 0xdcd1b8];
/** Colour tables of what comes off the ground. The lists have one entry per `Surface`. */
export interface GroundTones {
    /** Lumps, and foot prints on everything but snow. */
    readonly solid: readonly number[];
    /** Dust is duller than the ground that it comes from. */
    readonly dust: readonly number[];
    /** Dust of the damp earth in a crater. */
    readonly dug: number;
    /** Wet earth and the water in it. */
    readonly mud: number;
    /** The same in the air: dark, with a few places that shine. */
    readonly spatter: number;
    /** Foot prints in snow, with more contrast than the shades of the snow around them. */
    readonly trodden: number;
    /** What sticks to soles. */
    readonly smears: Readonly<Record<Smear.Blood | Smear.Mud, number>>;
}
export function createGroundTones({ palette, kit, source }: VfxContext): GroundTones {
    const { olive, smoke, earth, snow } = RAMPS;
    const loam = source.theater === TheaterType.Snow ? FROZEN_EARTH : LOAM;
    const solid = [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Rock, Surface.Sand, Surface.Snow, Surface.Water]
        .map((surface) => kit.surfaceRow(surface));
    const ramp = (name: string, spare: Surface, colors: number[]) => palette.addRamp("traffic:" + name, colors) ?? solid[spare];
    solid[Surface.Soil] = solid[Surface.Grass] = ramp("loam", Surface.Soil, loam);
    solid[Surface.Sand] = ramp("dune", Surface.Sand, SAND);
    const dust = [...solid];
    dust[Surface.Soil] = ramp("soil", Surface.Soil, dull([loam[3], loam[4], loam[5], loam[5], loam[6]], [smoke[3], smoke[3], smoke[4], smoke[4], smoke[5]]));
    dust[Surface.Grass] = ramp("grass", Surface.Grass, dull([olive[2], olive[3], olive[3], earth[4], earth[4]], [smoke[3], smoke[3], smoke[4], smoke[4], smoke[5]]));
    dust[Surface.Sand] = ramp("sand", Surface.Sand, SAND_DUST);
    dust[Surface.Hard] = ramp("road", Surface.Hard, [smoke[3], smoke[3], smoke[4], smoke[4], smoke[4], smoke[5], smoke[5], smoke[5]]);
    dust[Surface.Rock] = dust[Surface.Hard];
    const mud = ramp("mud", Surface.Soil, MUD_TONES.slice(1, 7));
    const [soaked, dark, brown, light, pale, , shine] = MUD_TONES;
    return {
        solid, dust, mud,
        spatter: ramp("spatter", Surface.Soil, [soaked, soaked, dark, brown, brown, light, pale, shine]),
        dug: ramp("dug", Surface.Soil, dull([loam[2], loam[3], loam[3], loam[4], loam[5]], [smoke[2], smoke[2], smoke[3], smoke[3], smoke[4]])),
        trodden: ramp("trodden", Surface.Snow, [snow[0], snow[0], snow[1], snow[2], snow[3], snow[4], snow[4], snow[4]]),
        smears: { [Smear.Blood]: palette.row("blood"), [Smear.Mud]: mud },
    };
}
/** Halfway between a colour and a grey. */
function dull(colors: readonly number[], greys: readonly number[]): number[] {
    return colors.map((color, i) => ((color & 0xfefefe) + (greys[i] & 0xfefefe)) >> 1);
}
