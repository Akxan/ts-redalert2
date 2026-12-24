import { Noise } from '@/gui/screen/mainMenu/backdrop/Noise';
import { Random } from '@/gui/screen/mainMenu/backdrop/Random';
import type { Color } from '../colors';
import type { Layer } from '../Layer';
import { chance, limit } from './chance';
/** Fire behind an engine: a bright core with knots in it, a cooler coat that flickers. */
export class Afterburner {
    private readonly noise = new Noise(new Random(17));
    /** @param colors From the core to the coat */
    constructor(private readonly colors: Uint32Array) { }
    /** @param dx, dy Direction of the flame, one pixel long */
    draw(layer: Layer, x: number, y: number, dx: number, dy: number, length: number, width: number, time: number, seed = 0): void {
        const { colors, noise } = this, beat = Math.floor(time * 24), long = length * (0.86 + 0.24 * chance(beat, seed)), wide = width * 1.5;
        const x0 = Math.floor(Math.min(x, x + dx * long) - wide), x1 = Math.ceil(Math.max(x, x + dx * long) + wide), y0 = Math.floor(Math.min(y, y + dy * long) - wide), y1 = Math.ceil(Math.max(y, y + dy * long) + wide);
        layer.touch(x0, y0, x1, y1);
        for (let py = y0; py <= y1; py++) {
            for (let px = x0; px <= x1; px++) {
                const u = (px + 0.5 - x) * dx + (py + 0.5 - y) * dy, v = Math.abs((px + 0.5 - x) * dy - (py + 0.5 - y) * dx);
                if (u < 0 || u > long) {
                    continue;
                }
                const t = u / long, rough = noise.at(u * 0.22 - time * 26, v * 0.4 + seed * 9 + 30, 64) - 0.5, half = width * (1 + t * 0.35) * (1 - t) ** 0.55 * (1 + rough * 0.7);
                if (v > half) {
                    continue;
                }
                // Knots stand still while the fire runs through them.
                const knot = 0.16 * Math.cos((u / width) * 2.1), heat = (1 - v / Math.max(0.5, half)) * 0.75 + (1 - t) * 0.55 + knot * (1 - t) - 0.18;
                const tone = colors[limit(Math.floor((1 - heat) * colors.length), 0, colors.length - 1)];
                layer.mix(px, py, tone, Math.round(256 * limit(0.35 + heat * 0.9)));
            }
        }
    }
}
/** A thin line of mist behind the tip of a wing. */
export function vapour(layer: Layer, x: number, y: number, dx: number, dy: number, length: number, color: Color, time: number): void {
    layer.touch(Math.min(x, x + dx * length) - 1, Math.min(y, y + dy * length) - 1, Math.max(x, x + dx * length) + 1, Math.max(y, y + dy * length) + 1);
    for (let i = 0; i < length; i++) {
        const t = i / length, gust = Math.sin(i * 0.13 - time * 11) + Math.sin(i * 0.071 - time * 6.3 + 2);
        if (gust > 1.1 - t * 0.5) {
            continue;
        }
        layer.mix(Math.round(x + dx * i), Math.round(y + dy * i), color, Math.round(170 * (1 - t) ** 1.3));
    }
}
/** The lamp of an aircraft: two short flashes per round. */
export const strobe = (time: number, period = 1.3): boolean => {
    const t = ((time % period) + period) % period;
    return t < 0.06 || (t > 0.16 && t < 0.22);
};
