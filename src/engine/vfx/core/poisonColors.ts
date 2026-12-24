import { Color } from "three";
/** Hues of a circle of 1. The green of most rules would drown in the grass: it turns into the acid yellow of the glow. */
const ACID = 72 / 360;
const GREENS = [75 / 360, 165 / 360] as const;
/** Light of particles that are faster than light, seen where the poison is strongest. It suits every hue but its own. */
const COLD = 262 / 360;
const COLD_TWIN = 178 / 360;
const BLUES = [200 / 360, 310 / 360] as const;
/** Colour of radiation in the rules of the game, 0xRRGGBB. */
export const RAD_GREEN = 0x00ff00;
/** Colour of radiation in the rules of a match. */
export function readRadColor(rules: { radiation?: { radColor?: readonly number[] } } | undefined): number {
    const color = rules?.radiation?.radColor;
    return color?.length === 3 ? color[0] << 16 | color[1] << 8 | color[2] : RAD_GREEN;
}
const WHITE = new Color(1, 1, 1);
const EARTH = new Color(0.42, 0.38, 0.33);
/** What radiation of a colour of the rules looks like, sRGB. */
export interface PoisonColors {
    /** The last glimmer before it goes out. */
    readonly last: Color;
    readonly body: Color;
    /** Nearly white. */
    readonly core: Color;
    /** The cold shimmer above the strongest places. */
    readonly cold: Color;
}
export function mixPoison(color: number): PoisonColors {
    const { h, s } = new Color().setHex(color, "").getHSL({ h: 0, s: 0, l: 0 }, "");
    const isGrey = s < 0.08, isGreen = h > GREENS[0] && h < GREENS[1], isBlue = h > BLUES[0] && h < BLUES[1];
    const hue = isGrey || isGreen ? ACID : h, cold = isBlue ? COLD_TWIN : COLD;
    const make = (h: number, s: number, l: number) => new Color().setHSL((h + 1) % 1, s, l, "");
    return { last: make(hue - 0.025, 0.95, 0.17), body: make(hue, 1, 0.48), core: make(hue - 0.014, 1, 0.92), cold: make(cold, 0.95, 0.66) };
}
/** Ramps of the particles from dark to light: what glows, what crackles, fumes that are lit from below, and slime. */
export function getPoisonRamps(color: number): Record<"acid" | "acid-cold" | "acid-fume" | "acid-slime", number[]> {
    const { last, body, core, cold } = mixPoison(color);
    return {
        acid: [shade(last, 0.55), shade(last, 1), blend(last, body, 0.5), shade(body, 0.85), blend(body, core, 0.25), blend(body, core, 0.6), core.getHex("")],
        "acid-cold": [shade(cold, 0.3), shade(cold, 0.7), cold.getHex(""), blend(cold, WHITE, 0.5), blend(cold, WHITE, 0.9)],
        "acid-fume": [0x17131c, 0x29232d, 0x443e44, blend(EARTH, body, 0.12), blend(EARTH, body, 0.35), blend(EARTH, body, 0.6)],
        // It is what is left of somebody: dark, with a sick shine.
        "acid-slime": [0x120b0c, 0x2a1a12, 0x4a3414, blend(last, body, 0.25), blend(last, body, 0.6), blend(body, core, 0.35)],
    };
}
function shade(color: Color, strength: number): number {
    return color.clone().multiplyScalar(strength).getHex("");
}
function blend(from: Color, to: Color, share: number): number {
    return from.clone().lerp(to, share).getHex("");
}
