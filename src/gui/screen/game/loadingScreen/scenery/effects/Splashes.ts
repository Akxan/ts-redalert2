import type { Color } from '../colors';
import type { Layer } from '../Layer';
import { between, chance } from './chance';
/** A drop that hits: the crown rises, falls apart and leaves a ring. */
const LARGE = [[[0, 0], [0, -1]], [[-1, -1], [1, -1], [0, 0]], [[-2, -2], [2, -2], [0, -3], [-1, 0], [1, 0]], [[-3, -1], [3, -1], [-2, 0], [2, 0], [-1, 0], [1, 0]], [[-3, 0], [3, 0], [-2, 1], [2, 1]]] as const;
const SMALL = [[[0, 0]], [[-1, -1], [1, -1]], [[-1, 0], [1, 0]], [[-2, 0], [2, 0]]] as const;
/** Where drop `i` hits in its round, and whether it is close. Nothing if it hits something hidden. */
export type SplashPlace = (i: number, round: number) => readonly [x: number, y: number, near: boolean] | undefined;
const LIFE = 0.3;
/** Drops that hit the ground. */
export function splashes(layer: Layer, time: number, count: number, color: Color, place: SplashPlace): void {
    for (let i = 0; i < count; i++) {
        const period = between(0.5, 1, chance(i, 11)), turn = time / period + chance(i, 12), round = Math.floor(turn), age = (turn - round) * period;
        const at = age < LIFE ? place(i, round) : undefined;
        if (!at) {
            continue;
        }
        const [x, y, near] = at, frames = near ? LARGE : SMALL, frame = Math.floor((age / LIFE) * frames.length);
        layer.touch(x - 3, y - 3, x + 3, y + 1);
        for (const [dx, dy] of frames[frame]) {
            layer.mix(x + dx, y + dy, color, 230 - frame * 38);
        }
    }
}
/** Drops on level ground: somewhere in `area` (left, top, right, bottom), more of them far away, where `free` agrees. */
export function onGround([x0, y0, x1, y1]: readonly number[], free: (x: number, y: number) => boolean): SplashPlace {
    return (i, round) => {
        const x = Math.floor(between(x0, x1, chance(i, round, 1))), depth = chance(i, round, 2) ** 1.5, y = Math.floor(between(y0, y1, depth));
        return free(x, y) ? [x, y, depth > 0.35] : undefined;
    };
}
/** Drops on the upper edge of everything that a plane shows. */
export function onTop(source: Layer): SplashPlace {
    const tops: (readonly [number, number, boolean])[] = [];
    for (let i = 0; i < source.width; i++) {
        for (let j = 0; j < source.height; j++) {
            if (source.rest[j * source.width + i] >>> 24) {
                tops.push([source.x + i, source.y + j - 1, false]);
                break;
            }
        }
    }
    return (i, round) => tops[Math.floor(chance(i, round, 7) * tops.length)];
}
