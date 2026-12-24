import type { Layer } from '../Layer';
import type { Color } from '../colors';
import { between, chance, limit } from './chance';
import { glow } from './glow';
import { GRAIN, grain, noise } from './grain';
export interface SurgeOptions {
    /** 1 = close to the viewer. */
    size: number;
    /** Columns per second. */
    wind: number;
    /** Rows that the edge of the wall goes down for every column to the right. */
    slope: number;
    tones: Uint32Array;
    drops: Uint32Array;
    mist: Color;
}
/** Pixels per second and second of what falls close to the viewer, and half the length of wall that a wave hits. */
const FALL = 300, HALF = 54;
/** The sheets of water that go up one after the other: late, strength, width. */
const SHEETS = [[0.17, 0.62, 1.25], [0.07, 0.84, 1.05], [0, 1, 0.8]] as const;
/**
 * A wave that breaks against a wall: the water shoots up, tears into strands and drops and comes down with the wind.
 * For every pixel follows from the time how fast its water must have left the wall; the pattern lives in those speeds,
 * so that it opens and falls by itself.
 */
export class Surge {
    /** Seconds until everything is down again. */
    static readonly LIFE = 2.9;
    constructor(private readonly options: SurgeOptions) { }
    draw(layer: Layer, x: number, y: number, age: number, seed: number): void {
        const { size, wind, slope, drops, mist } = this.options, power = between(320, 410, chance(seed, 1));
        // Mist that stays in the air
        for (let i = 0; i < 3; i++) {
            const t = age - i * 0.1, share = t / (Surge.LIFE - 0.3);
            if (t > 0 && share < 1) {
                glow(layer, Math.round(x + ((i - 1) * 34 + wind * t * 0.8) * size), Math.round(y - (30 + 50 * (1 - (1 - share) ** 3) * (1 + chance(i, seed, 4))) * size), { radius: Math.round(between(34, 78, Math.sqrt(share)) * size), color: mist, strength: 0.42 * Math.min(1, t * 4) * (1 - share), rings: 7, power: 1.4 });
            }
        }
        SHEETS.forEach(([late, strength, width], i) => this.sheet(layer, x, y, age - late, seed * 5 + i, power * strength, width, i));
        for (let i = 0; i < 190; i++) {
            const from = chance(i, seed, 14) * 2 - 1, t = age - chance(i, seed, 12) * 0.2, up = power * (1 - from * from * 0.5) * between(0.45, 1.16, chance(i, seed, 13)), life = (2 * up) / FALL;
            if (t <= 0 || t >= life) {
                continue;
            }
            const px = Math.round(x + (from * HALF * (0.8 + 1.5 * t) + wind * t * t * 0.8) * size), py = Math.round(y + (px - x) * slope - (up * t - (FALL * t * t) / 2) * size), value = drops[Math.floor(chance(i, 15) * drops.length)];
            const long = size > 0.5 ? Math.round(limit(Math.abs(up - FALL * t) / 130, 0, 2)) : 0;
            layer.touch(px, py - long, px, py);
            for (let k = 0; k <= long; k++) {
                layer.set(px, py - k, value);
            }
        }
    }
    private sheet(layer: Layer, x: number, y: number, t: number, seed: number, power: number, width: number, order: number): void {
        const { size, wind, slope, tones } = this.options, highest = t < power / FALL ? power * t - (FALL * t * t) / 2 : (power * power) / (2 * FALL);
        if (t <= 0 || t > (2 * power) / FALL) {
            return;
        }
        const half = HALF * width * size * (0.75 + 1.25 * t), middle = x + wind * t * t * 0.7 * size, torn = grain(), thin = 1.5 - 1.75 * (t * FALL * 0.5 / power) ** 1.05;
        layer.touch(middle - half, y - highest * size - half * Math.abs(slope), middle + half, y + half * Math.abs(slope));
        for (let px = Math.ceil(middle - half); px < middle + half; px++) {
            const s = (px + 0.5 - middle) / half, foot = Math.round(y + (px - x) * slope), fine = Math.floor(s * 640 + seed * 91) & (GRAIN - 1);
            // Every strand has a strength of its own.
            const limitOf = power * (1 - s * s) ** 0.9 * (0.4 + 0.45 * noise.at(s * 5 + seed * 3.3, seed * 0.61, 256) + 0.28 * noise.at(s * 17 + seed * 5.1, seed * 0.37, 256)), column = Math.floor(s * 190 + seed * 37) & (GRAIN - 1);
            for (let py = foot; py > foot - highest * size; py--) {
                const speed = (foot - py) / (size * t) + (FALL * t) / 2;
                if (speed > limitOf) {
                    break;
                }
                const share = speed / limitOf, strand = torn[(Math.floor(speed * 0.2 + seed * 53) & (GRAIN - 1)) * GRAIN + column], crumb = torn[(Math.floor(speed * 1.7 + seed * 19) & (GRAIN - 1)) * GRAIN + fine], thick = thin - share ** 3 * 0.7 + strand * 1.35 + crumb * (0.45 + 0.8 * t);
                if (thick > 0) {
                    layer.set(px, py, tones[limit(Math.floor((0.3 + order * 0.09 + thick * 0.2 + strand * 0.75 + crumb * 0.35 + share * 0.24) * tones.length), 0, tones.length - 1)]);
                }
            }
        }
    }
}
