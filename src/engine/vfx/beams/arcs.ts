import type { GlowStrokes } from "../glow/GlowStrokes";
/** Repeatable noise, 0 to 1. */
export function hash(index: number, salt = 0): number {
    const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
    return value - Math.floor(value);
}
const KINKS = 6;
/**
 * Short arcs that jump over the hull of something round. Half of them change with every beat.
 * @param x, y, z Its foot @param low, high Radius down there and at the top
 * @param from, to Shares of its height between which they jump
 * @param beat Goes up 15 times a second
 */
export function strokeArcs(strokes: GlowStrokes, x: number, y: number, z: number, height: number, low: number, high: number, from: number, to: number, count: number,
    beat: number, salt: number, color: number, power: number, core = 2, reach = 44): void {
    for (let i = 0; i < count; i++) {
        const seed = Math.floor((beat + i) / 2) * 13 + i * 57 + salt, angle0 = hash(seed) * Math.PI * 2, angle1 = angle0 + (hash(seed, 1) < 0.5 ? -1 : 1) * (0.5 + hash(seed, 2) * 1.5);
        const up0 = from + (to - from) * hash(seed, 3), up1 = Math.min(to, up0 + (to - from) * (0.2 + 0.5 * hash(seed, 4))), fresh = (beat + i) & 1 ? 0.6 : 1;
        let px = 0, py = 0, pz = 0;
        for (let step = 0; step <= KINKS; step++) {
            const t = step / KINKS, up = up0 + (up1 - up0) * t, angle = angle0 + (angle1 - angle0) * t, bow = 1 + 0.35 * Math.sin(t * Math.PI) * hash(seed, 5);
            const free = step === 0 || step === KINKS ? 0 : 1, wide = (low + (high - low) * up) * (bow + (hash(seed + step, 6) - 0.5) * 0.4 * free);
            const nx = x + Math.cos(angle) * wide, nz = z + Math.sin(angle) * wide, ny = y + (up + (hash(seed + step, 7) - 0.5) * 0.14 * free) * height;
            if (step) {
                strokes.add(px, py, pz, nx, ny, nz, core, reach, color, power * fresh, power * fresh, 0, 30);
            }
            px = nx;
            py = ny;
            pz = nz;
        }
    }
}
/** One arc between two places. @param sway World units that it strays */
export function strokeArc(strokes: GlowStrokes, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, sway: number, seed: number, color: number, power: number, core = 2, reach = 44): void {
    const steps = Math.max(4, Math.min(14, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 34)));
    let px = x0, py = y0, pz = z0;
    for (let step = 1; step <= steps; step++) {
        const t = step / steps, free = step < steps ? sway * Math.sin(t * Math.PI) ** 0.5 : 0;
        const nx = x0 + (x1 - x0) * t + (hash(step, seed) - 0.5) * 2 * free, ny = y0 + (y1 - y0) * t + (hash(step, seed + 3) - 0.5) * 2 * free, nz = z0 + (z1 - z0) * t + (hash(step, seed + 5) - 0.5) * 2 * free;
        strokes.add(px, py, pz, nx, ny, nz, core, reach, color, power, power, 0, 30);
        px = nx;
        py = ny;
        pz = nz;
    }
}
