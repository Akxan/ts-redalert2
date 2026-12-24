import type { Color } from '../colors';
import type { Layer } from '../Layer';
import type { Motion } from '../Scene';
import { between, chance } from './chance';
export interface SnowOptions {
    /** Flakes per round of the pattern. */
    count: number;
    /** Pixels across. */
    size: readonly [number, number];
    color: Color;
    /** Opacity, 0..255. */
    share: readonly [number, number];
    lean: number;
    seed?: number;
}
/** Rows after which the pattern repeats, columns to both sides in a gust. */
const ROUND = 320, GUST = 14, MOMENTS = 12;
const FLAKES = [[[0, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]], [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [-1, 1], [0, -1], [1, -1], [2, 0], [2, 1], [0, 2], [1, 2]]] as const;
/** Room for a plane of snow. @param lean Columns to the left per row, less than 0 to the right. `ROUND * lean` has to be whole */
export const snowRoom = (width: number, height: number, lean: number) => [Math.min(0, ROUND * lean) - GUST, 0, width + Math.abs(ROUND * lean) + GUST * 2, height + ROUND] as const;
/** The plane is painted once and then only moved, like rain, but it swings on its way. */
export const snowfall = (seconds: number, lean: number): Motion => ({
    period: seconds,
    path: Array.from({ length: MOMENTS + 1 }, (_, i) => { const t = i / MOMENTS; return [t, -ROUND * lean * t + GUST * Math.sin(t * Math.PI * 2), ROUND * (t - 1)] as const; }),
});
export function paintSnow(layer: Layer, { count, size, color, share, lean, seed = 0 }: SnowOptions): void {
    const across = layer.width + layer.height * Math.abs(lean), left = layer.x + Math.min(0, layer.height * lean);
    for (let i = 0; i < count; i++) {
        const near = chance(i, seed, 1) ** 1.6, shape = FLAKES[Math.min(FLAKES.length, Math.round(between(size[0], size[1], near))) - 1], value = ((Math.round(between(share[0], share[1], near)) << 24) | (color & 0xffffff)) >>> 0;
        const x = left + chance(i, seed, 2) * across, y = Math.floor(chance(i, seed, 3) * ROUND);
        for (let row = y - ROUND; row < layer.height + ROUND; row += ROUND) {
            for (const [dx, dy] of shape) {
                layer.set(Math.round(x - row * lean) + dx, layer.y + row + dy, value);
            }
        }
    }
    layer.settle();
}
