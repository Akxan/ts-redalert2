import type { Color } from '../colors';
import type { Layer } from '../Layer';
export interface RingOptions {
    /** Half its width in the picture, and how much flatter it lies there. */
    radius: number;
    flat: number;
    /** Share of the radius that is filled, from the rim inwards. */
    band: number;
    color: Color;
    /** Opacity of the rim, 0..1. */
    strength: number;
    rings?: number;
}
/** A wave that runs over the ground: sharp in front, fading behind. */
export function ring(layer: Layer, x: number, y: number, { radius, flat, band, color, strength, rings = 5 }: RingOptions): void {
    const high = radius / flat, y0 = Math.max(layer.y, Math.floor(y - high)), y1 = Math.min(layer.y + layer.height - 1, Math.ceil(y + high));
    layer.touch(x - radius, y0, x + radius, y1);
    for (let py = y0; py <= y1; py++) {
        const v = (py + 0.5 - y) / high, half = Math.sqrt(Math.max(0, 1 - v * v)) * radius, hollow = Math.sqrt(Math.max(0, (1 - band) ** 2 - v * v)) * radius;
        for (let px = Math.max(layer.x, Math.floor(x - half)); px <= Math.min(layer.x + layer.width - 1, x + half); px++) {
            if (px + 1 > x - hollow && px < x + hollow) {
                px = Math.ceil(x + hollow);
            }
            const t = (Math.hypot((px + 0.5 - x) / radius, v) - 1) / band + 1;
            if (t <= 0 || t > 1) {
                continue;
            }
            const share = (Math.floor(t * t * rings + ((px + py) & 1 ? 0.7 : 0.3)) / rings) * strength;
            if (share > 0) {
                layer.mix(px, py, color, Math.round(share * 255));
            }
        }
    }
}
