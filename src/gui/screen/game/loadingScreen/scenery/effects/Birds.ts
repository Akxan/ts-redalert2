import type { Color } from '../colors';
import type { Layer } from '../Layer';
import { between, chance } from './chance';
const WINGS = [
    [[-2, -2], [-1, -1], [0, 0], [1, -1], [2, -2]],
    [[-2, -1], [-1, -1], [0, 0], [1, -1], [2, -1]],
    [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0]],
    [[-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1]],
];
/** Course of the wings through one beat: a quick stroke, then a short glide. */
const BEAT = [0, 1, 2, 3, 3, 2, 1, 0, 0, 0];
export interface FlockOptions {
    count: number;
    x: number;
    y: number;
    /** Way per second. */
    speed: readonly [number, number];
    spread: readonly [number, number];
    color: Color;
    seed?: number;
}
/** Birds that cross the picture together, each with its own beat. */
export function flock(layer: Layer, age: number, { count, x, y, speed, spread, color, seed = 0 }: FlockOptions): void {
    if (age < 0) {
        return;
    }
    for (let i = 0; i < count; i++) {
        const own = between(0.86, 1.14, chance(i, seed, 1)), late = age - chance(i, seed, 2) * 0.5;
        if (late < 0) {
            continue;
        }
        const px = Math.round(x + speed[0] * late * own + (chance(i, seed, 3) - 0.5) * spread[0] * Math.min(1, 0.3 + late * 0.5));
        const py = Math.round(y + speed[1] * late * own * Math.exp(-late * 0.1) + (chance(i, seed, 4) - 0.5) * spread[1] * Math.min(1, late) + Math.sin(late * 2.1 + i) * 2);
        const wing = WINGS[BEAT[Math.floor((late * between(1.5, 2.1, chance(i, seed, 5)) + chance(i, seed, 6)) * BEAT.length) % BEAT.length]], small = chance(i, seed, 7) < 0.35;
        layer.touch(px - 2, py - 2, px + 2, py + 2);
        for (const [dx, dy] of wing) {
            if (!small || Math.abs(dx) < 2) {
                layer.set(px + dx, py + dy, color);
            }
        }
    }
}
