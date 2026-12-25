import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import type { VfxContext, VfxFrame } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { WeatherKind } from "../WeatherInfo";
import { Rides } from "./rides";
import { Waterline } from "./Waterline";
const TICKS_PER_SECOND = 15;
/** Share of a pixel by which nobody sees something jump. */
const UNSEEN = 0.2;
/** Seconds until driving at a new speed feels normal. */
const HABIT_SECONDS = 0.17;
/** World units per second. */
const STORM_WIND = 520;
const SWELL_SECONDS = 4;
/** Reads as calm and never quite still. */
const CALM_SWELL = 0.16;
/** What a gale adds to the waves of a storm. */
const GALE_SWELL = 0.85;
/** What everything that moves needs to know about the current frame. */
export class MotionStage {
    readonly rides = new Rides();
    readonly waterline = new Waterline();
    dt = 0;
    time = 0;
    /** Real seconds since the last frame and between two steps of the match. */
    realDt = 0;
    tick = 1 / 30;
    /** Share of the way to go in this frame. */
    habit = 0;
    /** False on old devices, they do without the small movements nobody misses. */
    detailed = true;
    /** Waves and gusts, 1 = a storm. */
    swell = CALM_SWELL;
    /** World units that are too small to be seen. The pictures of the classic view move by whole pixels, there every change counts. */
    unseen = 0;
    /** Direction of the wind as a unit vector. */
    windX = 0.8;
    windZ = 0.6;
    constructor(readonly ctx: VfxContext) {
        ctx.root.add(this.waterline.mesh);
        this.applyQuality();
    }
    applyQuality(): void {
        this.detailed = this.ctx.quality.tier >= EffectsQuality.Medium;
    }
    begin(frame: VfxFrame): void {
        const { wind, weather, source, view } = this.ctx;
        this.dt = frame.dt;
        this.time = frame.time;
        this.realDt = frame.dt > 0 ? frame.realDt : 0;
        this.tick = 1 / (TICKS_PER_SECOND * Math.max(0.5, source.speed.value));
        this.habit = 1 - Math.exp(-frame.dt / HABIT_SECONDS);
        this.unseen = viewFrame.isSolid ? (UNSEEN * PIXEL_IN_WORLD) / view.zoom : 0;
        this.rides.prepare(frame.dt);
        this.waterline.begin();
        const force = Math.hypot(wind.x, wind.z);
        const storm = weather.kind === WeatherKind.Storm ? weather.intensity * 0.35 : 0;
        const swell = Math.min(1, CALM_SWELL + force / STORM_WIND + storm) + weather.gale * GALE_SWELL;
        this.swell += (swell - this.swell) * (1 - Math.exp(-frame.dt / SWELL_SECONDS));
        if (force > 1) {
            this.windX = wind.x / force;
            this.windZ = wind.z / force;
        }
    }
}
