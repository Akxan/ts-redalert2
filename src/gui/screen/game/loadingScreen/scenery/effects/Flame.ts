import type { Layer } from '../Layer';
import { FIRE } from './Blast';
import { limit } from './chance';
import { GRAIN, LUMP, grain, noise } from './grain';
export interface FlameOptions {
    x: number;
    y: number;
    width: number;
    height: number;
    /** Columns that the tip is blown aside. */
    wind?: number;
    /** Rounds per second in which the tongues rise. */
    speed?: number;
    seed?: number;
}
/** A fire that burns all the time: tongues that rise, bend, tear off and go out. */
export class Flame {
    constructor(private readonly options: FlameOptions) { }
    draw(layer: Layer, time: number): void {
        const { x, y, width, height, wind = 0, speed = 1.5, seed = 0 } = this.options;
        const half = width * 0.75 + Math.abs(wind), torn = grain(), across = (5.2 * LUMP) / width, rise = time * speed, flare = 0.9 + 0.1 * Math.sin(time * 7.3 + seed) + 0.06 * Math.sin(time * 17 + seed * 3);
        layer.touch(x - half, y - height, x + half, y + 2);
        for (let py = Math.floor(y - height); py <= y + 1; py++) {
            const v = limit((y - py) / height), lean = wind * v * v + (noise.at(seed + 3.7, v * 1.6 - rise * 0.8, 256) - 0.5) * width * 1.1 * v;
            // Narrow at the foot, widest at a fifth, then to a point
            const wide = width * 0.5 * (v < 0.2 ? 0.62 + 1.9 * v : (1 - (v - 0.2) / 0.8) ** 0.72);
            if (wide < 0.4) {
                continue;
            }
            const row = (Math.floor(py * across * 0.52 + rise * 2.6 * LUMP) & (GRAIN - 1)) * GRAIN;
            for (let px = Math.floor(x + lean - wide * 1.3); px <= x + lean + wide * 1.3; px++) {
                const u = Math.abs(px + 0.5 - x - lean) / wide;
                const heat = (1 - u) * 1.15 - v * 0.55 + torn[row + (Math.floor(px * across + seed * 80) & (GRAIN - 1))] * (0.5 + v * 1.1) * 1.5 + 0.28 * flare;
                if (heat > 0.06) {
                    layer.set(px, py, FIRE[limit(Math.floor((1 - Math.min(1, heat * 0.92)) * FIRE.length), 0, FIRE.length - 1)]);
                }
            }
        }
    }
}
