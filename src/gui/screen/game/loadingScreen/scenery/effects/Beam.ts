import type { Color } from '../colors';
import { mixed, type Layer } from '../Layer';
export interface BeamOptions {
    length: number;
    /** Half the width at the lamp and at the end. */
    width: readonly [number, number];
    color: Color;
    /** Opacity at the lamp, 0..1. */
    strength: number;
    /** How fast it fades on its way. */
    fade?: number;
    rings?: number;
    /** Nothing is painted where the plane is nearer than this step of depth. */
    step?: number;
}
/** Light that is seen in haze. @param angle Degrees to the right of straight up */
export function beam(layer: Layer, x: number, y: number, angle: number, { length, width: [from, to], color, strength, fade = 1.2, rings = 7, step = 0 }: BeamOptions): void {
    const a = (angle * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), ex = x + dx * length, ey = y + dy * length, wide = Math.max(from, to);
    const x0 = Math.max(layer.x, Math.floor(Math.min(x, ex) - wide)), x1 = Math.min(layer.x + layer.width, Math.ceil(Math.max(x, ex) + wide)), y0 = Math.max(layer.y, Math.floor(Math.min(y, ey) - wide)), y1 = Math.min(layer.y + layer.height, Math.ceil(Math.max(y, ey) + wide));
    layer.touch(x0, y0, x1, y1);
    for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
            const u = (px + 0.5 - x) * dx + (py + 0.5 - y) * dy;
            if (u < 0 || u > length) {
                continue;
            }
            const t = u / length, v = Math.abs((px + 0.5 - x) * dy - (py + 0.5 - y) * dx) / (from + (to - from) * t);
            if (v >= 1) {
                continue;
            }
            const value = (1 - v * v) * (1 - t) ** fade * rings, share = (Math.floor(value + ((px + py) & 1 ? 0.7 : 0.3)) / rings) * strength;
            if (share <= 0) {
                continue;
            }
            const i = (py - layer.y) * layer.width + px - layer.x;
            if (!step || !layer.depth[i] || layer.depth[i] >= step) {
                layer.pixels[i] = mixed(layer.pixels[i], color, Math.round(share * 256));
            }
        }
    }
}
