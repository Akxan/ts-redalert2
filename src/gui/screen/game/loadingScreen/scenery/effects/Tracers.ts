import { blend, type Color } from '../colors';
import type { Layer } from '../Layer';
import { between, chance } from './chance';
export interface TracersOptions {
    /** Guns stand between these columns in this row. */
    from: readonly [left: number, right: number, row: number];
    /** Seconds between two bursts. */
    every: number;
    /** Way per second of a round. */
    speed: number;
    /** Degrees to the right of straight up. */
    lean: readonly [number, number];
    color: Color;
    glow: Color;
    seed?: number;
}
const ROUNDS = 9, LIFE = 2.1;
/** Bursts of anti-aircraft fire that rise in a chain of lights. */
export function tracers(layer: Layer, time: number, { from: [left, right, row], every, speed, lean, color, glow, seed = 0 }: TracersOptions): void {
    for (let i = Math.ceil((time - LIFE - 1) / every) - 1; i * every <= time; i++) {
        const start = (i + chance(i, seed, 1) * 0.6) * every, x = between(left, right, chance(i, seed, 2)), angle = (between(lean[0], lean[1], chance(i, seed, 3)) * Math.PI) / 180, own = speed * between(0.8, 1.15, chance(i, seed, 4));
        for (let k = 0; k < ROUNDS; k++) {
            const age = time - start - k * 0.085, t = age / LIFE;
            if (age < 0 || t >= 1) {
                continue;
            }
            const bent = angle + (k - ROUNDS / 2) * 0.004, way = own * age * (1 - t * 0.35), dx = Math.sin(bent), dy = -Math.cos(bent), px = x + dx * way, py = row + dy * way + 9 * age * age, long = 1 + Math.round(3 * (1 - t));
            layer.touch(px - 5, py - 5, px + 5, py + 5);
            for (let n = 0; n <= long; n++) {
                layer.mix(Math.round(px - dx * n), Math.round(py - dy * n), n ? glow : blend(color, glow, Math.round(t * 200)), Math.round((n ? 190 - n * 34 : 256) * (1 - t * t)));
            }
        }
    }
}
