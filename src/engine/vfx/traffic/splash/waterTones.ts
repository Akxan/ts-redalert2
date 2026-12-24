import { Surface } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import { Family } from "../../core/VfxPalette";
/** Colour tables of everything that is wet. Rain water is as grey as the puddles, foam is a warm white. */
export interface WaterTones {
    readonly water: number;
    /** Water of a crater, with earth in it. */
    readonly murky: number;
    /** Water with some blood in it, and with a lot. */
    readonly pink: number;
    readonly bloody: number;
    /** Half-melted snow with the dirt in it. */
    readonly slush: number;
    /** Ground that is wet in places, per `Surface`. Tones 2 and 3 are darker than the dry ground. */
    readonly damp: readonly number[];
}
const WATER = [0x263c49, 0x35525f, 0x4b6b7a, 0x6d8f9b, 0x94b2b9, 0xbdd2d2, 0xe2eae2, 0xfffdf2];
const PINK = [0x2c1513, 0x401f1b, 0x572b25, 0x703b32, 0x8a4f43, 0xa56b5c, 0xc19082, 0xdfc0b3];
const BLOODY = [0x1c0505, 0x2f0908, 0x440e0b, 0x5a140f, 0x701d16, 0x872b21, 0xa24538, 0xc27464];
const SLUSH = [0x35302a, 0x4b453d, 0x645d54, 0x7f7970, 0x9b9891, 0xb6b6b1, 0xd2d5d2, 0xecefee];
const WET_GRASS = [0x1c2710, 0x2a3815, 0x3b4d1b, 0x4b5f22, 0x5c712a, 0x6f8533, 0x86993f, 0x9dae4e];
/** The colour tables are shared by all effects. When there is none left, the usual ones have to do. */
export function createWaterTones({ palette, kit }: VfxContext): WaterTones {
    const ramp = (name: string, spare: string, colors: number[], family = Family.Water) => palette.addRamp("splash:" + name, colors, family) ?? palette.row(spare);
    const damp = [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Rock, Surface.Sand, Surface.Snow, Surface.Water]
        .map((surface) => kit.surfaceRow(surface));
    damp[Surface.Grass] = ramp("grass", "dust", WET_GRASS, Family.Air);
    return {
        damp,
        water: ramp("water", "water", WATER),
        murky: palette.row("murky"),
        pink: ramp("pink", "blood", PINK),
        bloody: ramp("bloody", "blood", BLOODY),
        slush: ramp("slush", "smoke", SLUSH),
    };
}
