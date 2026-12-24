import type { Layer } from '../Layer';
import { between, chance } from './chance';
/** A petal while it turns over. */
const SMALL = [[[0, 0], [1, 0]], [[0, 0], [1, 1]], [[0, 0]], [[0, 1], [1, 0]]] as const;
const LARGE = [[[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 1], [2, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]]] as const;
export interface PetalsOptions {
    count: number;
    /** Way per second. */
    wind: number;
    fall: number;
    /** Where they fly: left, top, right, bottom. */
    area: readonly [number, number, number, number];
    /** From far to near. */
    colors: Uint32Array;
}
/** Blossoms, leaves or ash that sail through the picture. */
export function petals(layer: Layer, time: number, { count, wind, fall, area: [x0, y0, x1, y1], colors }: PetalsOptions): void {
    const width = x1 - x0, height = y1 - y0;
    for (let i = 0; i < count; i++) {
        const near = chance(i, 1), speed = between(0.55, 1.35, near), turn = time * between(1.5, 3.4, chance(i, 2)) + i;
        const x = x0 + ((((chance(i, 3) * width + time * wind * speed + Math.sin(turn * 0.6) * 9) % width) + width) % width), y = y0 + ((((chance(i, 4) * height + time * fall * speed + Math.sin(turn) * 5) % height) + height) % height);
        const shape = (near > 0.72 ? LARGE : SMALL)[Math.floor(turn * 1.4) & 3], left = Math.round(x), top = Math.round(y), value = colors[Math.min(colors.length - 1, Math.floor(near * colors.length))];
        layer.touch(left, top, left + 2, top + 1);
        for (const [dx, dy] of shape) {
            layer.set(left + dx, top + dy, value);
        }
    }
}
