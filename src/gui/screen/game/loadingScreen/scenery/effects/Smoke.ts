import type { Layer } from '../Layer';
import { between, chance, limit } from './chance';
import type { Puffs } from './Puffs';
export interface ColumnOptions {
    x: number;
    y: number;
    /** Puffs per second and seconds until one is gone. */
    rate: number;
    life: number;
    /** Radius at birth and at the end. */
    size: readonly [number, number];
    /** Way per second to the right and up; the wind grips it more the higher it is. */
    wind: number;
    rise: number;
    tones: Uint32Array;
    /** Tones of the first moments, over a fire. */
    hot?: Uint32Array;
    share?: number;
    /** Part of the opacity that is lost at the end of the way. */
    fade?: number;
    step?: number;
    seed?: number;
    /** How far puffs are born from the middle. */
    spread?: number;
    /** 0 leans evenly .. 1 rises first and bends then. */
    bend?: number;
}
/** Smoke that rises from one place all the time. */
export class Column {
    constructor(private readonly puffs: Puffs, private readonly options: ColumnOptions) { }
    draw(layer: Layer, time: number): void {
        const { x, y, rate, life, size, wind, rise, tones, hot, share = 256, fade = 0.75, step = 0, seed = 0, spread = 1, bend = 1 } = this.options;
        const last = Math.floor(time * rate);
        for (let i = Math.ceil((time - life) * rate); i <= last; i++) {
            const age = time - i / rate, t = age / life;
            if (t < 0 || t >= 1) {
                continue;
            }
            const height = rise * age * (1 - t * 0.34), side = (chance(i, seed, 1) - 0.5) * spread * 2;
            const px = x + side * (0.4 + t) + wind * age * (1 - bend * (0.88 - t)) + Math.sin(i * 1.7 + age * 0.9) * spread * t, radius = between(size[0], size[1], t ** 0.7) * between(0.75, 1.2, chance(i, seed, 2));
            this.puffs.draw(layer, px, y - height, radius, i + seed, hot && t < 0.06 + chance(i, seed, 3) * 0.05 ? hot : tones, limit((t - 0.4) / 0.6) * 0.9, Math.round(share * (1 - t * t * fade)), step);
        }
    }
}
