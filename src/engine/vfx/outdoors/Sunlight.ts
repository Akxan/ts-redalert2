import * as THREE from "three";
import { shade } from "@/engine/gfx/lighting/shade";
import type { VfxContext } from "../core/VfxContext";
import { WeatherKind } from "../WeatherInfo";
/** Share of the light of the sun, at night of the moon, that comes through. */
const SUN: Record<WeatherKind, number> = {
    [WeatherKind.Clear]: 1, [WeatherKind.Cloudy]: 0.85, [WeatherKind.Rain]: 0.25, [WeatherKind.Storm]: 0.05, [WeatherKind.Fog]: 0.15, [WeatherKind.Snow]: 0.3,
    [WeatherKind.Sand]: 0.35, [WeatherKind.Gale]: 0.65, [WeatherKind.Hail]: 0.15, [WeatherKind.Blizzard]: 0, [WeatherKind.FreezingRain]: 0.2,
    [WeatherKind.Heat]: 1, [WeatherKind.SunShower]: 0.9, [WeatherKind.Tornado]: 0.1, [WeatherKind.Aurora]: 0.6,
};
/** Strength of the shadows without any sun: the light of a grey sky does not reach below things either. */
const FAINTEST = 0.36;
/** Seconds until most of a change is done. */
const CHANGE_SECONDS = 7;
/** Snow shines back what the sky sends into the shadow. */
const SKY = new THREE.Color(0x1a2f5c);
/** Shadows fade when clouds hide the sun, and those on snow are blue. */
export class Sunlight {
    private sun?: number;
    constructor(private readonly ctx: VfxContext) { }
    update(dt: number): void {
        const { weather: { kind, snow }, ground } = this.ctx, goal = SUN[kind], blue = ground.isSnowy ? 1 : snow;
        this.sun ??= goal;
        this.sun += (goal - this.sun) * (1 - Math.exp(-dt / CHANGE_SECONDS));
        shade.value.set(SKY.r * blue, SKY.g * blue, SKY.b * blue, FAINTEST + (1 - FAINTEST) * this.sun);
    }
    dispose(): void {
        shade.value.set(0, 0, 0, 1);
    }
}
