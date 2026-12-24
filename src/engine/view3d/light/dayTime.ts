import type { LightState } from './LightState';
/** Light of the sun and in the shadow at noon and at night. The colours of the map come on top. */
const DAY = { sun: [1.12, 1.07, 0.96], shade: [0.5, 0.52, 0.72], sky: 0.07 };
const NIGHT = { sun: [0.62, 0.72, 0.98], shade: [0.27, 0.31, 0.56], sky: 0.04 };
/** Brightness of the map at which it is day, and at which it is night. */
const BRIGHT = 0.86;
const DARK = 0.5;
/**
 * @param tint Light of the map as a factor on the colours of the screen, 1 = the pictures as they were painted
 * @returns How dark it is, 0..1
 */
export function applyDayTime(light: LightState, tint: { x: number; y: number; z: number }): number {
    const brightness = tint.x * 0.35 + tint.y * 0.5 + tint.z * 0.15;
    const share = Math.min(1, Math.max(0, (BRIGHT - brightness) / (BRIGHT - DARK))), night = share * share * (3 - 2 * share);
    const mix = (from: number[], to: number[], i: number) => from[i] + (to[i] - from[i]) * night;
    light.sun.set(mix(DAY.sun, NIGHT.sun, 0), mix(DAY.sun, NIGHT.sun, 1), mix(DAY.sun, NIGHT.sun, 2));
    light.shade.set(mix(DAY.shade, NIGHT.shade, 0), mix(DAY.shade, NIGHT.shade, 1), mix(DAY.shade, NIGHT.shade, 2));
    light.sky = DAY.sky + (NIGHT.sky - DAY.sky) * night;
    light.tint.set(tint.x, tint.y, tint.z);
    return night;
}
