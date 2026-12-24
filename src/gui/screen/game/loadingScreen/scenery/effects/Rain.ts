import type { Color } from '../colors';
import type { Layer } from '../Layer';
import type { Motion } from '../Scene';
import { between, chance } from './chance';
export interface RainOptions {
    /** Drops per round of the pattern. */
    count: number;
    length: readonly [number, number];
    color: Color;
    /** Opacity, 0..255. */
    share: readonly [number, number];
    seed?: number;
}
/** Rows after which the pattern repeats, and columns to the left per row. Their product has to be whole. */
const ROUND = 320, LEAN = 0.2;
/** Room for a plane of rain over a picture of this size. */
export const rainRoom = (width: number, height: number) => [0, 0, width + ROUND * LEAN, height + ROUND] as const;
/** The plane is painted once and then only moved, so rain costs next to nothing and never stutters. */
export const rainfall = (seconds: number): Motion => ({ period: seconds, path: [[0, 0, -ROUND], [1, -ROUND * LEAN, 0]] });
export function paintRain(layer: Layer, { count, length, color, share, seed = 0 }: RainOptions): void {
    const across = layer.width + layer.height * LEAN;
    for (let i = 0; i < count; i++) {
        const near = chance(i, seed, 1), long = Math.round(between(length[0], length[1], near)), x = chance(i, seed, 2) * across, y = Math.floor(chance(i, seed, 3) * ROUND), strength = between(share[0], share[1], near);
        for (let first = y - ROUND; first < layer.height; first += ROUND) {
            for (let k = 0; k < long; k++) {
                // Faint at its upper end
                layer.set(layer.x + Math.round(x - (first + k) * LEAN), layer.y + first + k, ((Math.round(strength * (0.35 + 0.65 * (k / long))) << 24) | (color & 0xffffff)) >>> 0);
            }
        }
    }
    layer.settle();
}
