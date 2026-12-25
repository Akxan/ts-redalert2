import { weathering, WeatheringLevel } from "@/engine/gfx/weathering/weathering";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { WeatherKind } from "../WeatherInfo";
import { WearWatch, type Thing } from "./WearWatch";
/** Iron rusts this many times as fast when it is wet. */
const WET_RUST = 3.5;
/** Seconds of the heaviest snowfall until everything is covered. */
const SNOW_SECONDS = 60;
/** Milliseconds per frame for the maps of new pictures. */
const MAP_MILLISECONDS = 2;
/** Seconds until everything is covered: in a sandstorm, and in ordinary dry weather, which stops at `DRY_DUST`. */
const SAND_SECONDS = 90;
const DUST_SECONDS = 1500;
const DRY_DUST = 0.32;
/** Seconds until the dust of a sandstorm has blown away, and until heavy rain has washed it off. */
const CLEARING_SECONDS = 300;
const WASHING_SECONDS = 20;
/** Share of the snow that melts in a second when the most water runs down. */
const STRONG_THAW = 1 / 250;
/** Seconds of a change from 0 to 1, and back. */
const RUNNING_SECONDS = [4, 25] as const;
const SOAKING_SECONDS = [2, 20] as const;
const ICE_SECONDS = [60, 40] as const;
const MARK_SECONDS = 300;
/** Clumps that fall from a vehicle with a full cover of snow, and how high it lies. */
const CLUMPS = 14;
const DECK_HEIGHT = 50;
/** Rust, snow, rain and dirt on everything that is built. The materials do the drawing, see `weathering`. */
export class PatinaModule implements VfxModule {
    readonly name = "patina";
    readonly canWait = true;
    private ctx!: VfxContext;
    private lastSnow = 0;
    private marks = 0;
    private watch?: WearWatch;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        weathering.clock.value.set(0, 0, 0, levelOf(ctx.quality));
    }
    connect(world: VfxWorld): void {
        const watch = (this.watch = new WearWatch(world.scan, (thing, share) => this.dropSnow(thing, share)));
        const { signals } = this.ctx;
        signals.blast.on(({ x, z, power, kind }) => {
            if (kind !== "toxic") {
                watch.blacken(x, z, 120 + 150 * power, 0.3 * Math.min(1, power));
            }
        });
        signals.fire.on(({ x, z, size }) => watch.blacken(x, z, 120 + 100 * size, 0.2));
    }
    onQualityChange(profile: QualityProfile): void {
        weathering.clock.value.w = levelOf(profile);
    }
    onContextRestored(): void {
        weathering.atlas.invalidate();
    }
    update({ dt }: VfxFrame): void {
        if (dt) {
            this.age(dt / 60);
            this.watch?.update(dt);
        }
        if (weathering.clock.value.w !== WeatheringLevel.Off) {
            weathering.atlas.work(MAP_MILLISECONDS);
        }
    }
    /** Lets time pass for all things in the open, in the weather of the moment. */
    age(minutes: number, wetness: number = this.ctx.weather.wetness): void {
        const seconds = 60 * minutes;
        weathering.clock.value.x += minutes * (1 + (WET_RUST - 1) * wetness);
        this.letItSnow(seconds);
        this.letItRain(seconds);
        this.blowDust(seconds);
        this.lastSnow = this.ctx.weather.snow;
    }
    dispose(): void {
        weathering.clock.value.set(0, 0, 0, WeatheringLevel.Off);
        weathering.sky.value.set(0, 0, 0, 0);
        weathering.flow.value.set(0, 0, 0, 0);
    }
    private dropSnow({ position: { worldPosition: { x, y, z } } }: Thing, share: number): void {
        const { kit, palette } = this.ctx, white = palette.row("snow");
        kit.burst(kit.chip, this.ctx.amount(CLUMPS * share), x, y + DECK_HEIGHT, z, 70, 110, 1, white);
        if (share > 0.1) {
            kit.burst(kit.dust, 1, x, y + DECK_HEIGHT, z, 30, 20, 1, white);
        }
    }
    private letItSnow(seconds: number): void {
        const { snow, snowfall } = this.ctx.weather, clock = weathering.clock.value, flow = weathering.flow.value;
        clock.y = snow;
        // It also falls on what comes to a stop when the ground has been white for long.
        clock.z += Math.max(0, snow - this.lastSnow, (snowfall * seconds) / SNOW_SECONDS);
        flow.z = towards(flow.z, Math.max(0, Math.min(1, 1.6 * snow - 0.3)), seconds, ICE_SECONDS);
    }
    private letItRain(seconds: number): void {
        const { snow, rain, wetness } = this.ctx.weather, sky = weathering.sky.value, flow = weathering.flow.value;
        const thaw = Math.max(0, this.lastSnow - snow) / seconds / STRONG_THAW;
        sky.x = wetness;
        sky.y = rain;
        sky.w += seconds;
        flow.x = towards(flow.x, Math.min(1, Math.max(rain, thaw)), seconds, RUNNING_SECONDS);
        flow.w = towards(flow.w, rain > 0 ? 1 : 0, seconds, SOAKING_SECONDS);
        // The marks can only be seen when the water is gone.
        this.marks = Math.max(this.marks - seconds / MARK_SECONDS, Math.min(1, 1.5 * wetness));
        flow.y = this.marks * (1 - flow.w);
    }
    private blowDust(seconds: number): void {
        const { kind, intensity, rain, wetness, snow } = this.ctx.weather, sky = weathering.sky.value;
        const sand = kind === WeatherKind.Sand ? intensity : 0, isDry = wetness + snow < 0.1;
        sky.z = towards(sky.z, sand ? 1 : isDry ? DRY_DUST : 0, seconds, [
            sand ? SAND_SECONDS / sand : DUST_SECONDS,
            rain ? WASHING_SECONDS / rain : CLEARING_SECONDS,
        ]);
    }
}
/** @param rise Seconds of the whole way up, `fall` of the way down */
function towards(value: number, target: number, seconds: number, [rise, fall]: readonly [number, number]): number {
    return target > value ? Math.min(target, value + seconds / rise) : Math.max(target, value - seconds / fall);
}
function levelOf({ tier }: QualityProfile): WeatheringLevel {
    return tier === EffectsQuality.Minimal ? WeatheringLevel.Off
        : tier === EffectsQuality.Low ? WeatheringLevel.Simple : WeatheringLevel.Full;
}
