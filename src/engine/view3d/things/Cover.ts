import type { Fallen, WeatherCover } from '@/engine/vfx/core/WeatherCover';
import type { Figure } from '../model/Figure';
/** What the air does to everything outside. Read once per frame. */
export interface Climate {
    rain: number;
    snowfall: number;
    /** Ice that grows per second, 1 = as thick as it gets. */
    freezing: number;
    /** Sand in the air. */
    sand: number;
    heat: number;
    /** 0 under clouds .. 1 below a clear sky. */
    sun: number;
    /** World units per second. */
    wind: number;
    /** Too cold for snow to melt quickly. */
    isWinter: boolean;
    /** What has gathered on things that have always stood there. */
    snow: number;
    wetness: number;
    ice: number;
}
/** What the weather has read of itself, the newer kinds are missing in older matches. */
interface Air {
    readonly rain: number;
    readonly snowfall: number;
    readonly snow: number;
    readonly wetness: number;
    readonly ice?: number;
    readonly heat?: number;
}
/** Snow on roofs and trees of a winter map, whatever the weather is. */
const WINTER_SNOW = 0.6;
/** Seconds of light and of heavy snowfall until something that stands still is white. */
const SNOW_SECONDS = [270, 125] as const;
/** Seconds until thick snow has melted under clouds, and how much slower that is in winter. */
const MELT_SECONDS = 260;
const WINTER_MELT = 0.3;
/** Seconds of drizzle and of a cloudburst until something is soaked, and seconds until it is dry again under clouds. */
const SOAK_SECONDS = [48, 15] as const;
const DRY_SECONDS = 165;
const FREEZE_SECONDS = 70;
const THAW_SECONDS = 190;
/** Seconds of a sandstorm until everything is covered, seconds until the wind has taken it away again, and until rain has. */
const SAND_SECONDS = 95;
const CLEAN_SECONDS = 420;
const RINSE_SECONDS = 11;
/** World units per second at which nearly all loose snow and dust has flown off, and the seconds that takes. */
const FAST = 300;
const SHED_SECONDS = 3.5;
/** Share of the snow that holds on to something fast. */
const CLINGING = 0.26;
const FAINT = 0.03;
export function createClimate(): Climate {
    return { rain: 0, snowfall: 0, freezing: 0, sand: 0, heat: 0, sun: 1, wind: 0, isWinter: false, snow: 0, wetness: 0, ice: 0 };
}
/** @param overcast 0 below a clear sky .. 1 */
export function readClimate(climate: Climate, air: Air, isWinter: boolean, sand: number, overcast: number, wind: number, dt: number): void {
    const { rain, snowfall, snow, wetness, ice = 0, heat = 0 } = air, grown = ice - climate.ice;
    climate.freezing = dt > 0 && grown > 0 ? grown / dt : ice > 0.98 && rain > FAINT ? 1 / FREEZE_SECONDS : 0;
    climate.rain = rain;
    climate.snowfall = snowfall;
    climate.sand = sand;
    climate.heat = heat;
    climate.sun = Math.max(0, 1 - overcast * 1.4);
    climate.wind = wind;
    climate.isWinter = isWinter;
    climate.snow = Math.max(snow, isWinter ? WINTER_SNOW : 0);
    climate.wetness = wetness;
    climate.ice = ice;
}
/** How something is exposed to the weather right now. */
export interface Exposure {
    /** World units per second: the ride blows off what lies loose. */
    speed?: number;
    /** Warmth of its own 0..1, melts snow and dries. */
    warmth?: number;
    /** Below a roof or not finished yet: nothing falls on it. */
    isSheltered?: boolean;
    isInWater?: boolean;
}
/**
 * Snow, ice, water and dust on one thing. All of it gathers while it falls and goes slowly afterwards. What is new
 * begins clean, whatever lies on the things next to it.
 */
export class Cover implements WeatherCover {
    snow = 0;
    ice = 0;
    wet = 0;
    dust = 0;
    /** Snow of the winter, it only goes if something moves or warms it. */
    private old = 0;
    private isNew = true;
    /**
     * @param stood It has been outside for long already
     * @param most Snow that it can carry, 1 = everything is white
     */
    constructor(private readonly climate: Climate, private readonly stood: boolean, public most = 1) { }
    /** Begins with what lay on something else, such as the thing that it was a part of. */
    take({ snow, ice, wet, dust }: Readonly<Fallen>): this {
        const { climate } = this, hasStood = snow < 0;
        this.isNew = false;
        this.snow = Math.min(this.most, hasStood ? climate.snow : snow);
        this.ice = hasStood ? climate.ice : ice;
        this.wet = wet < 0 ? climate.wetness : wet;
        this.dust = dust;
        return this;
    }
    shake(share: number): void {
        this.snow *= 1 - share;
        this.dust *= 1 - share * 0.6;
        this.ice *= 1 - share * 0.5;
        this.wet *= 1 - share * 0.25;
    }
    update(dt: number, { speed = 0, warmth = 0, isSheltered = false, isInWater = false }: Exposure = {}): void {
        const { climate } = this, { rain, sun, heat, isWinter } = climate;
        if (this.isNew) {
            this.isNew = false;
            if (this.stood) {
                this.snow = Math.min(this.most, climate.snow);
                this.old = isWinter ? Math.min(this.snow, WINTER_SNOW) : 0;
                this.wet = climate.wetness;
                this.ice = climate.ice;
            }
        }
        if (dt <= 0) {
            return;
        }
        const ride = Math.min(1, speed / FAST), snowfall = isSheltered ? 0 : climate.snowfall;
        let melted = 0;
        if (snowfall > FAINT) {
            this.snow += dt * (1 - warmth * 0.8) / between(SNOW_SECONDS, snowfall);
        }
        else if (this.snow > 0) {
            const rate = (isWinter ? WINTER_MELT : 1) * (1 + sun * 0.7) + rain * 4 + heat * 7 + warmth * 3;
            melted = Math.max(0, Math.min(this.snow - this.old * (1 - warmth), dt * rate / MELT_SECONDS));
            this.snow -= melted;
        }
        const holds = this.most * (1 - ride * (1 - CLINGING)), shed = 1 - Math.exp(-dt / SHED_SECONDS);
        if (this.snow > holds) {
            this.snow += (holds - this.snow) * shed;
        }
        this.old = Math.min(this.old, this.snow);
        this.ice = Math.min(1, Math.max(0, this.ice + (climate.freezing > 0 && !isSheltered ? climate.freezing * dt
            : -dt / THAW_SECONDS * ((isWinter ? WINTER_MELT : 1) + sun + heat * 6 + warmth * 3 + ride * 2))));
        this.gatherWater(dt, isSheltered ? 0 : rain, melted, isInWater, 1 + sun * 1.2 + heat * 6 + warmth * 2 + ride + Math.min(1, climate.wind / 600) * 0.6);
        const sand = isSheltered ? 0 : climate.sand * (1 - this.wet);
        this.dust = Math.min(1, Math.max(0, this.dust + dt * (sand / SAND_SECONDS - (1 + ride * 9) / CLEAN_SECONDS - (rain + (isInWater ? 1 : 0)) / RINSE_SECONDS)));
    }
    /** Shows it on the model. */
    apply(figure: Figure): void {
        figure.snow = this.snow;
        figure.ice = this.ice;
        figure.wet = this.wet;
        figure.dust = this.dust;
    }
    private gatherWater(dt: number, rain: number, melted: number, isInWater: boolean, drying: number): void {
        const goal = Math.max(isInWater ? 0.6 : 0, rain > FAINT ? Math.min(1, 0.5 + rain) : 0);
        this.wet = this.wet < goal ? Math.min(goal, this.wet + dt / (isInWater ? 1 : between(SOAK_SECONDS, rain)))
            : Math.max(goal, this.wet - dt * drying / DRY_SECONDS);
        this.wet = Math.min(1, this.wet + melted * 2.4);
    }
}
function between([weak, strong]: readonly [number, number], strength: number): number {
    return weak + (strong - weak) * Math.min(1, strength);
}
