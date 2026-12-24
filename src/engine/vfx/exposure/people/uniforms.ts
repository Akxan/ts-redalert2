import { RAMPS, type VfxPalette } from "../../core/VfxPalette";
/** Middle tones of what soldiers and people wear. */
const COLORS = [0x9c8658, 0x6f5638, 0x5c6a34, 0x8a939b, 0x565d66, 0xc9d2d8, 0x2b2e35, 0x2f5ea6, 0x3f8a96, 0xb23a2c, 0xd0a836, 0x4b8a45] as const;
export const UNIFORMS = COLORS.length;
/** Brightness of the tones of one uniform, shadow to light. */
const TONES = [0.34, 0.62, 0.85, 1.08, 1.32] as const;
const SKIN = 1 + UNIFORMS * TONES.length;
const ROW = "exposure-uniform";
/** Inks of the pictures of arms and coats, for the palette row of `addUniformRow`. */
export const SKIN_INK = RAMPS.skin.map((_, index) => SKIN + index);
export const LEATHER_INK = [0, 1, 2].map((index) => SKIN + RAMPS.skin.length + index);
export const FLASK_INK = [0, 1, 2].map((index) => SKIN + RAMPS.skin.length + 3 + index);
/** @param tone 0 = outline to 4 = light */
export function getUniformInk(uniform: number, tone: number): number {
    return 1 + uniform * TONES.length + tone;
}
/** One row of the palette with the colours of all uniforms. */
export function addUniformRow(palette: VfxPalette): number {
    const colors = [
        ...COLORS.flatMap((color) => TONES.map((tone) => shade(color, tone))),
        ...RAMPS.skin, RAMPS.earth[0], RAMPS.earth[1], RAMPS.earth[2], RAMPS.ink[2], RAMPS.steel[1], RAMPS.steel[3],
    ];
    return palette.addGamePalette(ROW, (index) => colors[index - 1] ?? 0) ?? palette.row("dust");
}
/** The uniform whose colour comes closest. */
export function findUniform(red: number, green: number, blue: number): number {
    let best = 0;
    let least = Infinity;
    COLORS.forEach((color, index) => {
        const far = Math.hypot(red - (color >> 16), green - ((color >> 8) & 255), blue - (color & 255));
        if (far < least) {
            least = far;
            best = index;
        }
    });
    return best;
}
function shade(color: number, factor: number): number {
    const channel = (shift: number) => Math.min(255, Math.round(((color >> shift) & 255) * factor));
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
