import { Noise } from '@/gui/screen/mainMenu/backdrop/Noise';
import { Random } from '@/gui/screen/mainMenu/backdrop/Random';
/** Edge of the tile, and how many of its pixels belong to one lump. */
export const GRAIN = 256, LUMP = 16;
export const noise = new Noise(new Random(67));
let tile: Float32Array | undefined;
/** Uneven values between -0.9 and 0.9 that repeat at all four edges, worked out once for all effects. */
export function grain(): Float32Array {
    return tile ??= Float32Array.from({ length: GRAIN * GRAIN }, (_, i) => noise.fbm((i % GRAIN) / LUMP, Math.floor(i / GRAIN) / LUMP, 3, GRAIN / LUMP) - 0.875);
}
