import { color } from '../colors';
import type { Layer } from '../Layer';
import { FIRE } from './Blast';
import { between, chance, limit } from './chance';
import { glow } from './glow';
import type { Puffs } from './Puffs';
export interface FlakOptions {
    /** Where shells burst: left, top, right, bottom. */
    area: readonly [number, number, number, number];
    /** Seconds between two of them, and until a cloud is gone. */
    every: number;
    life: number;
    size: number;
    tones: Uint32Array;
    wind?: number;
    seed?: number;
}
const FLASH = 0.09, LIGHT = color('#ffcf8a');
/** Shells that burst in the air: a flash, then a cloud that the wind takes along. */
export class Flak {
    constructor(private readonly puffs: Puffs, private readonly options: FlakOptions) { }
    draw(layer: Layer, time: number): void {
        const { area: [x0, y0, x1, y1], every, life, size, tones, wind = 3, seed = 0 } = this.options;
        for (let i = Math.ceil((time - life) / every) - 1; i * every <= time; i++) {
            const age = time - (i + chance(i, seed, 1) * 0.9) * every, t = age / life;
            if (age < 0 || t >= 1) {
                continue;
            }
            const near = between(0.45, 1, chance(i, seed, 2)), r = size * near, x = between(x0, x1, chance(i, seed, 3)) + wind * near * age, y = between(y0, y1, chance(i, seed, 4)) - age * 0.5, grown = 1 - Math.exp(-age * 6);
            for (let k = 0; k < 4; k++) {
                const a = k * 1.9 + i, far = k ? r * 0.62 * grown : 0;
                this.puffs.draw(layer, x + Math.cos(a) * far * 1.25, y + Math.sin(a) * far * 0.8, r * between(0.34, 0.72, grown) * (k ? 0.72 : 1) * (1 + t * 0.35), i * 5 + k, tones, limit((t - 0.25) / 0.75) * 0.95, Math.round(256 - t * 170));
            }
            if (age < FLASH) {
                glow(layer, x, y, { radius: r * 2.2, color: LIGHT, strength: 0.7, rings: 4, power: 1.4 });
                glow(layer, x, y, { radius: r * 0.7, color: FIRE[0], strength: 1, rings: 3, power: 0.8 });
            }
        }
    }
}
