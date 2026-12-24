import type { LightState } from '@/engine/view3d/light/LightState';
type Tone = readonly [number, number, number];
interface Hour {
    sun: Tone;
    shade: Tone;
    tint: Tone;
    sky: number;
    /** Strength of lamps and windows. */
    lamps: number;
}
/** Noon, sunset and night. */
const HOURS: readonly Hour[] = [
    { sun: [1.12, 1.07, 0.96], shade: [0.5, 0.52, 0.72], tint: [1, 1, 1], sky: 0.07, lamps: 0 },
    { sun: [1.2, 0.86, 0.58], shade: [0.42, 0.37, 0.6], tint: [1, 0.96, 0.94], sky: 0.05, lamps: 0.55 },
    { sun: [0.4, 0.5, 0.76], shade: [0.17, 0.21, 0.42], tint: [0.92, 0.96, 1.06], sky: 0.03, lamps: 1 },
];
/**
 * @param hour 0 = noon, 0.5 = sunset, 1 = night
 * @returns How bright lamps shine, 0..1
 */
export function setLight(light: LightState, hour: number): number {
    const at = Math.min(1, Math.max(0, hour)) * (HOURS.length - 1), first = Math.min(HOURS.length - 2, Math.floor(at)), share = at - first;
    const from = HOURS[first], to = HOURS[first + 1], mix = (a: number, b: number) => a + (b - a) * share;
    for (const name of ['sun', 'shade', 'tint'] as const) {
        light[name].set(mix(from[name][0], to[name][0]), mix(from[name][1], to[name][1]), mix(from[name][2], to[name][2]));
    }
    light.sky = mix(from.sky, to.sky);
    return mix(from.lamps, to.lamps);
}
