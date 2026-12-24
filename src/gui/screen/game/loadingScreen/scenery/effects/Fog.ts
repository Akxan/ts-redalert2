import { Noise } from '@/gui/screen/mainMenu/backdrop/Noise';
import { Random } from '@/gui/screen/mainMenu/backdrop/Random';
import type { Color } from '../colors';
import type { Layer } from '../Layer';
import type { Motion } from '../Scene';
import { limit } from './chance';
export interface FogOptions {
    color: Color;
    /** Opacity of the thickest places, 0..255. */
    share: number;
    /** Lumps side by side in a round, and rows of one lump. */
    lumps: number;
    high: number;
    /** How much of the plane is covered, 0..1. */
    cover: number;
    seed: number;
}
/** Columns after which a bank repeats. */
const ROUND = 768, STEPS = 9;
/** Room for a bank of fog across a picture of this width. */
export const fogRoom = (width: number, y: number, height: number) => [0, y, width + ROUND, height] as const;
/** @param seconds For one round, less than 0 to the left */
export const fogDrift = (seconds: number, ahead = 0): Motion => ({ period: Math.abs(seconds), ahead, path: seconds > 0 ? [[0, -ROUND, 0], [1, 0, 0]] : [[0, 0, 0], [1, -ROUND, 0]] });
/** Fog, dust or smoke over the ground. Painted once, then only its plane is moved. */
export function paintFog(layer: Layer, { color, share, lumps, high, cover, seed }: FogOptions): void {
    const noise = new Noise(new Random(seed)), plain = color & 0xffffff;
    for (let j = 0; j < layer.height; j++) {
        const middle = Math.sin((Math.PI * (j + 0.5)) / layer.height) ** 0.8;
        for (let i = 0; i < layer.width; i++) {
            const u = (i / ROUND) * lumps, bend = noise.at(u, j / high / 3 + 40, lumps) * 1.4, thick = noise.fbm(u, j / high + bend, 4, lumps) - 1 + cover;
            const step = Math.floor(limit(thick * 3 * middle) * STEPS + 0.5);
            if (step > 0) {
                layer.pixels[j * layer.width + i] = ((Math.round((step / STEPS) * share) << 24) | plain) >>> 0;
            }
        }
    }
    layer.touchAll();
    layer.settle();
}
