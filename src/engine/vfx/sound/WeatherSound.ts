import { EffectsQuality, WeatherMode } from "@/performance/quality/VisualQuality";
import { WeatherKind } from "../WeatherInfo";
import type { LoopName } from "./levels";
import { SoundLoop } from "./SoundLoop";
import type { SoundTools } from "./SoundTools";
/** Seconds from silence to full loudness. Gusts come faster than a change of the weather. */
const FADE_RAIN = 3;
const FADE_WIND = 1.5;
/** The three rains and how much of it falls when each of them is heard alone. */
const RAINS = [["rainSoft", 0.2], ["rainSteady", 0.52], ["rainStorm", 0.85]] as const;
/** So little rain, or as much of it as this, and it is only half as loud as a rain of its kind should be. */
const DRIZZLE = 0.12;
/** Share of the view that sounds as if all of it was that way. */
const PLENTY = { puddles: 0.12, roofs: 0.25, trees: 0.2 } as const;
type Name = Extract<LoopName,
    "rainSoft" | "rainSteady" | "rainStorm" | "rainPuddles" | "rainRoof" | "dripping" | "windSoft" | "windStrong" | "windHowl" | "windTrees" | "windSnow" | "sandStorm">;
const NAMES: readonly Name[] = [
    "rainSoft", "rainSteady", "rainStorm", "rainPuddles", "rainRoof", "dripping", "windSoft", "windStrong", "windHowl", "windTrees", "windSnow", "sandStorm",
];
/** What a weak device leaves out. */
const DETAILS: ReadonlySet<Name> = new Set<Name>(["rainPuddles", "rainRoof", "dripping", "windSoft", "windHowl", "windTrees"]);
/** Rain, wind, snow and sand, as strong as the weather in the picture and on whatever lies in the view. */
export class WeatherSound {
    private loops: Record<Name, SoundLoop>;
    private wanted = Object.fromEntries(NAMES.map((name) => [name, 0])) as Record<Name, number>;
    /** Side from which the wind is louder, -1 to 1, and how much stronger than usual it blows: rain comes down in waves then. */
    windPan = 0;
    windWave = 1;
    /** How much of the wind gets down to where one looks, 1 = as over an open meadow. Roofs and crowns have all of it. */
    windShare = 1;
    constructor(private tools: SoundTools) {
        this.loops = Object.fromEntries(NAMES.map((name) => [name, new SoundLoop(name, tools)])) as Record<Name, SoundLoop>;
    }
    update(seconds: number): void {
        const { ctx } = this.tools;
        const { wanted } = this;
        const isOn = ctx.source.settings.weather.value !== WeatherMode.Off;
        const isWeak = ctx.quality.tier <= EffectsQuality.Low;
        this.listenToRain(isWeak);
        this.listenToWind();
        for (const name of NAMES) {
            const isHeard = isOn && !(isWeak && DETAILS.has(name)), isWind = name.startsWith("wind");
            const wave = isWind || name === "dripping" ? 1 : this.windWave;
            this.loops[name].update(seconds, isHeard ? wanted[name] * wave : 0, isWind ? FADE_WIND : FADE_RAIN, isWind ? this.windPan : 0.5 * this.windPan);
        }
    }
    stop(): void {
        NAMES.forEach((name) => this.loops[name].stop());
    }
    private listenToRain(isWeak: boolean): void {
        const { wanted, tools: { ctx: { weather: { kind, rain, wetness, ice } }, surroundings } } = this;
        // Freezing rain has a sound of its own, and what it leaves on the ground does not drip.
        const freezing = kind === WeatherKind.FreezingRain ? 0.5 : 0;
        const presence = Math.sqrt(Math.min(1, rain / DRIZZLE / 2)) * (1 - freezing);
        for (let i = 0; i < RAINS.length; i++) {
            const [name, amount] = RAINS[i];
            const before = RAINS[i - 1]?.[1] ?? 0;
            const after = RAINS[i + 1]?.[1] ?? Infinity;
            // One rain gives way to the next one, and both together stay equally loud.
            const share = rain < amount ? (i ? ramp(rain, before, amount) : 1) : after === Infinity ? 1 : 1 - ramp(rain, amount, after);
            wanted[name] = presence * (isWeak ? Math.round(share) : Math.sin((share * Math.PI) / 2));
        }
        const roofs = Math.min(1, surroundings.roofs / PLENTY.roofs);
        const trees = Math.min(1, surroundings.trees / PLENTY.trees);
        wanted.rainPuddles = Math.sqrt(rain) * Math.sqrt(Math.min(1, surroundings.puddles / PLENTY.puddles));
        wanted.rainRoof = rain * Math.sqrt(roofs);
        wanted.dripping = ramp(wetness, 0.15, 0.7) * (1 - ramp(rain, 0.02, 0.2)) * (1 - ramp(ice, 0.2, 0.7)) * (0.35 + 0.65 * Math.max(roofs, trees));
    }
    private listenToWind(): void {
        const { wanted, tools: { ctx: { weather: { kind, intensity, snowfall }, wind }, surroundings } } = this;
        const speed = Math.hypot(wind.x, wind.z), low = speed * this.windShare;
        const storm = ramp(low, 230, 520);
        wanted.windSoft = ramp(low, 20, 200) * Math.cos((storm * Math.PI) / 2);
        // `Gale` takes over from there.
        wanted.windStrong = Math.sin((storm * Math.PI) / 2) * (0.6 + 0.4 * ramp(low, 520, 900)) * (1 - 0.5 * ramp(low, 700, 1150));
        wanted.windHowl = ramp(speed, 380, 800) * Math.sqrt(Math.min(1, surroundings.roofs / PLENTY.roofs));
        wanted.windTrees = ramp(speed, 90, 520) * Math.sqrt(Math.min(1, surroundings.trees / PLENTY.trees));
        wanted.windSnow = ramp(low, 110, 430) * surroundings.snow * (1 - 0.6 * ramp(snowfall, 0.45, 0.8));
        wanted.sandStorm = kind === WeatherKind.Sand ? intensity : 0;
    }
}
/** 0 below `from`, 1 above `to`, smooth in between. */
export function ramp(value: number, from: number, to: number): number {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
}
