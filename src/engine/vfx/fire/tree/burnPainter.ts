import type { VfxPalette } from "../../core/VfxPalette";
import { CLIMB_STEPS, getMoment } from "./charMap";
/** Part of the scale in which a tree burns, in the rest what is left of it falls to dust. */
const BURN_SCALE = 0.8;
/** For the coverage of a sprite. @param burnt, crumbled 0 to 1 */
export function encodeBurn(burnt: number, crumbled: number): number {
    return Math.min(1, burnt) * BURN_SCALE + Math.min(1, crumbled) * (1 - BURN_SCALE);
}
/**
 * Paints a tree that burns: the leaves turn brown before the fire gets to them, glow, turn black and are gone,
 * the wood stays. Right of the picture of the tree lies its char map.
 */
export function createBurnPainter(palette: VfxPalette, smokeRow: number): string {
    const row = (name: string) => `${palette.row(name)}.0`;
    const tone = (value: string) => `(${value}) / 255.0`;
    return `
vec3 paint(ivec2 at, vec2 texel) {
    float burnt = min(1.0, vTint.a / ${BURN_SCALE});
    float crumbled = max(0.0, vTint.a - ${BURN_SCALE}) / ${(1 - BURN_SCALE).toFixed(2)};
    float index = readAtlas(at);
    int code = int(readAtlas(at + ivec2(int(vRect.z + 0.5), 0)) * 255.0 + 0.5);
    int wood = code >> 6;
    float age = burnt - (${getMoment(0).toFixed(4)} + float((code & 63) - 1) * ${((getMoment(CLIMB_STEPS) - getMoment(0)) / CLIMB_STEPS).toFixed(6)});
    float clump = lumps(texel);
    float grain = scatter(texel);
    // Changes with every step of the fire.
    float flicker = scatter(texel + floor(vTint.a * 255.0));
    bool isLeaf = index > 0.002;
    if ((!isLeaf && wood == 0) || crumbled > 0.02 + clump * 0.97) {
        discard;
    }
    if (isLeaf && age < 0.02 + 0.06 * grain) {
        vec3 color = readPalette(index, vLook.x);
        float light = dot(color, vec3(0.3, 0.59, 0.11));
        float singed = age + 0.02 + 0.16 * clump;
        return (singed < 0.0 ? color : readPalette(${tone("1.0 + floor(light * 8.0 + 0.6 * grain)")}, ${row("dust")})) * vTint.rgb;
    }
    if (isLeaf && age < 0.13 + 0.05 * clump) {
        float heat = 8.6 - (age - 0.02) * 52.0 + (flicker - 0.5) * 2.6;
        return readPalette(${tone("clamp(floor(heat), 2.0, 8.0)")}, ${row("fire")});
    }
    if (isLeaf && age < 0.17 + 0.27 * clump) {
        if (flicker > 0.985) {
            return readPalette(${tone("5.0")}, ${row("fire")});
        }
        return readPalette(${tone("1.0 + floor(grain * 2.6)")}, ${smokeRow}.0) * vTint.rgb;
    }
    if (wood == 0 || age < 0.0) {
        discard;
    }
    // Cracks in the wood go on glowing for a while.
    if (grain > 0.8 && age < 0.72 && flicker > 0.35) {
        return readPalette(${tone("flicker > 0.75 ? 5.0 : 3.0")}, ${row("fire")});
    }
    return readPalette(${tone("float(wood) * 1.4 - 0.4")}, ${smokeRow}.0) * vTint.rgb;
}`;
}
