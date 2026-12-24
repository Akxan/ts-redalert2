import type { WeatherState } from "../core/VfxSignals";
/** What the greatest heat and the strongest wind add. */
const HEAT = 1.1;
const WIND = 0.4;
/**
 * How easily wood and grass outside catch fire and how fast it spreads: 1 on a mild dry day, up to 2.5 in great heat with
 * strong wind, 0 while everything is wet, frozen or below snow.
 */
export function getTinder({ rain, snowfall, hail, wetness, snow, ice, heat, gale }: Readonly<WeatherState>): number {
    const damp = Math.max(rain * 3, snowfall * 3, hail * 2, wetness * 1.5, snow * 1.5, ice * 3);
    return Math.max(0, 1 - damp) * (1 + HEAT * heat + WIND * gale);
}
