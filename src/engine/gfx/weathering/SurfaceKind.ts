import type { Palette } from "@/data/Palette";
/** What a place in a picture is made of. */
export enum SurfaceKind {
    /** Lamps, plants, flames: never changes. */
    None,
    Paint,
    Metal,
    Masonry,
    Wood,
    Glass,
    Copper
}
export const SURFACE_KINDS = 7;
/** Tones of a player colour. `Palette.remap` gives the last one 8/63 and the one in the middle 33/63 of the first. */
const TEAM = { first: 16, middle: 24, last: 31, middleShare: 33 / 63, lastShare: 8 / 63 };
const LUMA = [0.3, 0.59, 0.11] as const;
export interface PaletteReading {
    /** `SurfaceKind` by palette index. Joints and openings are too dark to tell, they are left at -1. */
    readonly kinds: Int8Array;
    /** Brightness as the eye sees it, 0 to 1, by palette index. */
    readonly tones: Float32Array;
}
const readings = new WeakMap<Palette, PaletteReading>();
/** What the colours of a palette say about the material. */
export function readPalette(palette: Palette): PaletteReading {
    let reading = readings.get(palette);
    if (!reading) {
        reading = { kinds: new Int8Array(256), tones: new Float32Array(256) };
        const hasTeam = hasTeamColors(palette);
        for (let index = 1; index < 256; index++) {
            const { r, g, b } = palette.getColor(index);
            const isTeam = hasTeam && index >= TEAM.first && index <= TEAM.last;
            // One picture serves all players, so the tone must not depend on their colour.
            const light = isTeam ? 0.75 * (1 - ((index - TEAM.first) / (TEAM.last - TEAM.first)) * (1 - TEAM.lastShare)) : luminance(r, g, b);
            reading.tones[index] = Math.sqrt(light);
            reading.kinds[index] = isTeam ? SurfaceKind.Paint : kindOfColor(r, g, b);
        }
        readings.set(palette, reading);
    }
    return reading;
}
function hasTeamColors(palette: Palette): boolean {
    const brightness = (index: number) => {
        const { r, g, b } = palette.getColor(index);
        return r + g + b;
    };
    const first = brightness(TEAM.first);
    return first > 0 && Math.abs(brightness(TEAM.middle) / first - TEAM.middleShare) < 0.06 &&
        Math.abs(brightness(TEAM.last) / first - TEAM.lastShare) < 0.06;
}
function luminance(r: number, g: number, b: number): number {
    return (r * LUMA[0] + g * LUMA[1] + b * LUMA[2]) / 255;
}
export function kindOfColor(r: number, g: number, b: number): number {
    const high = Math.max(r, g, b), spread = high - Math.min(r, g, b);
    const light = luminance(r, g, b), vivid = high ? spread / high : 0;
    if (light < 0.075) {
        return -1;
    }
    if (vivid < 0.1) {
        return SurfaceKind.Metal;
    }
    const hue = hueOf(r, g, b, high, spread);
    if (hue > 185 && hue < 260) {
        return vivid > 0.3 ? SurfaceKind.Glass : SurfaceKind.Metal;
    }
    if (hue >= 70 && hue <= 185) {
        return hue > 135 && vivid < 0.5 ? SurfaceKind.Copper : SurfaceKind.Paint;
    }
    if (light > 0.72 && vivid > 0.35) {
        return SurfaceKind.None;
    }
    if (vivid < 0.36) {
        return SurfaceKind.Masonry;
    }
    if (hue < 20 || hue > 300) {
        return vivid > 0.75 ? SurfaceKind.Paint : SurfaceKind.Masonry;
    }
    if (vivid > 0.74) {
        return SurfaceKind.Paint;
    }
    if (hue < 34 && vivid > 0.62 && light > 0.26) {
        return SurfaceKind.Copper;
    }
    return light < 0.55 ? SurfaceKind.Wood : SurfaceKind.Masonry;
}
function hueOf(r: number, g: number, b: number, high: number, spread: number): number {
    const sector = high === r ? (g - b) / spread : high === g ? 2 + (b - r) / spread : 4 + (r - g) / spread;
    return (sector * 60 + 360) % 360;
}
