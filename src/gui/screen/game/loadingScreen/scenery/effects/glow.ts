import type { Color } from '../colors';
import { mixed, type Layer } from '../Layer';
export interface GlowOptions {
    radius: number;
    color: Color;
    /** Opacity in the middle, 0..1. */
    strength: number;
    rings?: number;
    /** More than 1 presses it flat. */
    flat?: number;
    /** How fast it fades to the rim: 1 evenly, 2 faster. */
    power?: number;
    /** Nothing is painted where the plane is nearer than this step of depth. */
    step?: number;
}
/** Rings of a light around its middle: per pixel the ring for even (low half byte) and uneven places (high half byte). */
interface Halo {
    wide: number;
    high: number;
    rings: Uint8Array;
}
const halos = new Map<string, Halo>(), MOST_HALOS = 240;
function haloOf(radius: number, flat: number, rings: number, power: number): Halo {
    const key = `${radius} ${flat} ${rings} ${power}`;
    let halo = halos.get(key);
    if (!halo) {
        const wide = radius + 1, high = Math.ceil(radius / flat) + 1, width = wide * 2 + 1, table = new Uint8Array(width * (high * 2 + 1));
        for (let j = -high; j <= high; j++) {
            for (let i = -wide; i <= wide; i++) {
                const dx = i, dy = j * flat, away = Math.sqrt(dx * dx + dy * dy) / radius;
                if (away < 1.06) {
                    const uneven = 1 + 0.03 * Math.sin((dx * 9 + dy * 4) / radius) + 0.025 * Math.sin((dy * 13 - dx * 5) / radius), value = Math.max(0, 1 - away * uneven) ** power * rings;
                    // Between two rings the pixels change by turns.
                    table[(j + high) * width + i + wide] = Math.floor(value + 0.35) | (Math.floor(value + 0.7) << 4);
                }
            }
        }
        if (halos.size >= MOST_HALOS) {
            halos.clear();
        }
        halos.set(key, halo = { wide, high, rings: table });
    }
    return halo;
}
/** Light in the air: rings of falling opacity with uneven borders. */
export function glow(layer: Layer, x: number, y: number, { radius, color, strength, rings = 5, flat = 1, power = 1.6, step = 0 }: GlowOptions): void {
    const halo = haloOf(Math.max(1, Math.round(radius)), flat, rings, power), { wide, high } = halo, cx = Math.round(x), cy = Math.round(y), width = wide * 2 + 1, { pixels, depth } = layer;
    const x0 = Math.max(layer.x, cx - wide), x1 = Math.min(layer.x + layer.width - 1, cx + wide), y0 = Math.max(layer.y, cy - high), y1 = Math.min(layer.y + layer.height - 1, cy + high);
    if (x0 > x1 || y0 > y1) {
        return;
    }
    const shares = Array.from({ length: rings + 1 }, (_, ring) => Math.round((ring / rings) * strength * 256));
    layer.touch(x0, y0, x1, y1);
    for (let py = y0; py <= y1; py++) {
        let i = (py - layer.y) * layer.width + x0 - layer.x, k = (py - cy + high) * width + x0 - cx + wide;
        for (let px = x0; px <= x1; px++, i++, k++) {
            const both = halo.rings[k], share = both && shares[(px + py) & 1 ? both >> 4 : both & 15];
            if (share && (!step || !depth[i] || depth[i] >= step)) {
                pixels[i] = mixed(pixels[i], color, share);
            }
        }
    }
}
