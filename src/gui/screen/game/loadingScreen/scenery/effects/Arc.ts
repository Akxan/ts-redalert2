import type { Layer } from '../Layer';
import { between, chance } from './chance';
type Place = readonly [x: number, y: number];
export interface ArcOptions {
    /** One colour per pixel of distance from the middle, opaque or not. */
    colors: Uint32Array;
    /** How far it leaves the straight way, as a part of its length. */
    wild?: number;
    branches?: number;
}
/** Halves the way again and again and pushes every new corner aside. */
function way(from: Place, to: Place, wild: number, seed: number): Place[] {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]), rounds = Math.max(2, Math.min(6, Math.round(Math.log2(length / 4))));
    let line: Place[] = [from, to], reach = length * wild;
    for (let round = 0; round < rounds; round++) {
        const next: Place[] = [from];
        for (let i = 1; i < line.length; i++) {
            const [ax, ay] = line[i - 1], [bx, by] = line[i], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, aside = (chance(i, round, seed) * 2 - 1) * reach;
            next.push([(ax + bx) / 2 - (dy / l) * aside, (ay + by) / 2 + (dx / l) * aside], [bx, by]);
        }
        line = next;
        reach *= 0.54;
    }
    return line;
}
/** Lightning between two places. Another `strike` takes another way. */
export function arc(layer: Layer, from: Place, to: Place, strike: number, { colors, wild = 0.13, branches = 0 }: ArcOptions): void {
    const near = new Map<number, number>(), wide = colors.length - 1;
    const paint = (line: readonly Place[], thin: number): void => {
        for (let k = 1; k < line.length; k++) {
            const [ax, ay] = line[k - 1], [bx, by] = line[k], steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
            for (let s = 0; s < steps; s++) {
                const x = Math.round(ax + ((bx - ax) * s) / steps), y = Math.round(ay + ((by - ay) * s) / steps);
                for (let dy = -wide; dy <= wide; dy++) {
                    for (let dx = -wide; dx <= wide; dx++) {
                        const away = Math.round(Math.hypot(dx, dy)) + thin, at = away <= wide ? layer.at(x + dx, y + dy) : -1;
                        if (at >= 0 && away < (near.get(at) ?? 99)) {
                            near.set(at, away);
                        }
                    }
                }
            }
        }
    };
    const main = way(from, to, wild, strike), length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    paint(main, 0);
    for (let i = 0; i < branches; i++) {
        const k = 1 + Math.floor(chance(i, strike, 71) * (main.length - 3)), [x, y] = main[k], [px, py] = main[k - 1], turn = Math.atan2(y - py, x - px) + (chance(i, strike, 72) - 0.5) * 2.2, far = length * between(0.12, 0.34, chance(i, strike, 73));
        paint(way([x, y], [x + Math.cos(turn) * far, y + Math.sin(turn) * far], wild * 1.5, strike * 7 + i), 1);
    }
    near.forEach((away, at) => {
        const x = (at % layer.width) + layer.x, y = Math.floor(at / layer.width) + layer.y;
        // The outermost pixels change by turns.
        if (away < wide || (x + y) & 1) {
            layer.touch(x, y, x, y);
            layer.mix(x, y, colors[away], colors[away] >>> 24);
        }
    });
}
export interface SparksOptions {
    count: number;
    speed: number;
    /** Pixels per second and second. */
    fall: number;
    life: number;
    /** From hot to cold. */
    colors: Uint32Array;
    seed: number;
}
/** Burning grains that fly off in all directions and fall. */
export function sparks(layer: Layer, x: number, y: number, age: number, { count, speed, fall, life, colors, seed }: SparksOptions): void {
    for (let i = 0; i < count && age > 0; i++) {
        const t = age / (life * between(0.4, 1, chance(i, seed, 1)));
        if (t >= 1) {
            continue;
        }
        const turn = chance(i, seed, 2) * Math.PI * 2, fast = speed * between(0.25, 1, chance(i, seed, 3)), px = Math.round(x + Math.cos(turn) * fast * age), py = Math.round(y + (Math.sin(turn) * 0.8 - 0.45) * fast * age + (fall * age * age) / 2);
        layer.touch(px, py, px, py);
        layer.set(px, py, colors[Math.floor(t * colors.length)]);
    }
}
