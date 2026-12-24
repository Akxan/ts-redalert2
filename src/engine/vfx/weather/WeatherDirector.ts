import type { TheaterType } from "@/engine/TheaterType";
import type { GroundWeather } from "@/game/weather/GroundWeather";
import type { MudClimate } from "@/game/weather/MudClimate";
import { createSky, WeatherPlan } from "@/game/weather/WeatherPlan";
import { WeatherMode } from "@/performance/quality/VisualQuality";
import type { VfxRandom } from "../core/VfxRandom";
import type { WeatherKind } from "../WeatherInfo";
import type { Air } from "./climate";
/** The weather of a match and how far it has come. Everybody in the match sees the same one. */
export interface MatchWeather {
    readonly plan: WeatherPlan;
    readonly tick: number;
}
/**
 * Says what the weather does right now: which kind, how strong, with smooth changes in between. In a match it only shows what
 * the match has planned. Without one, like on the test page and in recordings from before, it makes a weather of its own.
 */
export class WeatherDirector {
    /** 0 to 1, warm light between the clouds after rain. */
    sunBreak = 0;
    private readonly sky = createSky();
    private plan: WeatherPlan;
    private tick: number;
    /** Somebody in the lab has chosen the weather, which stays then. */
    private isHeld = false;
    /** @param mode The setting of the player, where the match has no weather. */
    constructor(random: VfxRandom, theater: TheaterType, mode: WeatherMode, private match?: MatchWeather) {
        this.plan = match?.plan ?? new WeatherPlan(Math.floor(random.next() * 2 ** 32), theater, mode);
        this.tick = match?.tick ?? 0;
        this.look();
    }
    /** What is in the air right now. */
    get air(): Air {
        return this.sky.air;
    }
    get isOn(): boolean {
        return this.plan.mode !== WeatherMode.Off;
    }
    get kind(): WeatherKind {
        return this.sky.kind;
    }
    /** 0 to 1, falls and rises again while the weather changes. */
    get intensity(): number {
        return this.sky.intensity;
    }
    /** The match decides, the setting of the player does not matter. */
    get isShared(): boolean {
        return !!this.match;
    }
    /** Follows the setting of the player, unless the match decides. */
    setMode(mode: WeatherMode): void {
        if (!this.match) {
            this.isHeld = false;
            this.plan.pick(mode, this.tick);
            this.look();
        }
    }
    /** For tests and the lab: this weather draws in and stays, whatever the match has planned. @param strength 0 to 1 */
    change(kind: WeatherKind, strength: number, seconds: number = 40): void {
        if (this.match) {
            this.match = undefined;
            this.plan = this.plan.fork();
        }
        this.isHeld = true;
        this.plan.force(kind, strength, seconds, this.tick);
        this.look();
        this.sunBreak = this.sky.sunBreak;
    }
    /** @param seconds Match time, 0 while paused. Only a weather of its own needs it. */
    update(seconds: number): void {
        if (this.match) {
            this.tick = this.match.tick;
        }
        else if (seconds > 0) {
            this.tick += seconds * this.plan.ticksPerSecond;
        }
        this.look();
    }
    /** What lies on the ground in the weather of the match. @returns Whether there is one */
    readGround(ground: GroundWeather, soil: MudClimate): boolean {
        if (!this.match) {
            return false;
        }
        this.plan.readGround(this.tick, this.sky, ground, soil);
        return true;
    }
    private look(): void {
        const { sunBreak } = this.plan.skyAt(this.tick, this.sky);
        // The lab may switch that light off.
        this.sunBreak = this.isHeld ? Math.min(this.sunBreak, sunBreak) : sunBreak;
    }
}
