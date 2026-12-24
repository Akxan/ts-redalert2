import type { LightColor } from "../core/VfxKit";
import { mixPoison } from "../core/poisonColors";
import { RAMPS } from "../core/VfxPalette";
/** Four steps from the middle of a beam to its edge, 0xRRGGBB. */
export interface BeamColors {
    readonly core: number;
    readonly light: number;
    readonly bright: number;
    readonly dark: number;
}
const { blue, green, red, amber, snow } = RAMPS;
export const ELECTRIC: BeamColors = { core: snow[4], light: blue[5], bright: blue[4], dark: blue[2] };
export const TOXIC: BeamColors = { core: green[5], light: green[4], bright: green[3], dark: green[1] };
export const RED: BeamColors = { core: amber[5], light: red[5], bright: red[4], dark: red[2] };
export const GOLD: BeamColors = { core: snow[4], light: amber[4], bright: amber[3], dark: amber[1] };
const RAMP_COLORS: readonly { hue: number; colors: BeamColors }[] = [
    { hue: 206, colors: ELECTRIC }, { hue: 122, colors: TOXIC }, { hue: 6, colors: RED }, { hue: 40, colors: GOLD },
];
const HUE_TOLERANCE = 16;
const known = new Map<number, BeamColors>(), poisons = new Map<number, BeamColors>();
/** Steps for a colour that comes from the game: of a player, of a palette or of the rules. */
export function getBeamColors(color: number): BeamColors {
    let colors = known.get(color);
    if (!colors) {
        colors = createBeamColors(color);
        known.set(color, colors);
    }
    return colors;
}
/** Radiation has a white heart, and around it a black that swallows the light. @param color Of radiation in the rules, 0xRRGGBB */
export function getPoisonColors(color: number): BeamColors {
    let colors = poisons.get(color);
    if (!colors) {
        const { body, core, cold } = mixPoison(color);
        const light = mix(body.getHex(""), core.getHex(""), 0.55);
        colors = { core: mix(core.getHex(""), 0xffffff, 0.5), light, bright: body.getHex(""), dark: mix(0, cold.getHex(""), 0.17) };
        poisons.set(color, colors);
    }
    return colors;
}
function createBeamColors(color: number): BeamColors {
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    const strongest = Math.max(1, r, g, b);
    if (strongest - Math.min(r, g, b) > strongest * 0.35) {
        const hue = getHue(r, g, b);
        const ramp = RAMP_COLORS.find((entry) => Math.abs(((hue - entry.hue + 540) % 360) - 180) < HUE_TOLERANCE);
        if (ramp) {
            return ramp.colors;
        }
    }
    const bright = mix(0, color, 235 / strongest);
    return { core: mix(bright, 0xffffff, 0.88), light: mix(bright, 0xffffff, 0.5), bright, dark: mix(0, bright, 0.4) };
}
/** The light of the kit that comes closest to a colour. */
export function getLightColor(color: number): LightColor {
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    if (Math.max(r, g, b) - Math.min(r, g, b) < 40) {
        return "steam";
    }
    const hue = getHue(r, g, b);
    return hue < 22 || hue > 318 ? "blood" : hue < 75 ? "gold" : hue < 165 ? "toxic" : "electric";
}
/** Degrees, 0 = red. */
function getHue(r: number, g: number, b: number): number {
    const strongest = Math.max(r, g, b);
    const range = strongest - Math.min(r, g, b);
    const sector = strongest === r ? (g - b) / range : strongest === g ? 2 + (b - r) / range : 4 + (r - g) / range;
    return (sector * 60 + 360) % 360;
}
function mix(from: number, to: number, share: number): number {
    const channel = (shift: number) => {
        const a = (from >> shift) & 255;
        const b = (to >> shift) & 255;
        return Math.min(255, Math.round(a + (b - a) * share)) << shift;
    };
    return channel(16) | channel(8) | channel(0);
}
