import type { Fallen, WeatherCover } from '@/engine/vfx/core/WeatherCover';
import type { Figure } from '../model/Figure';
/** What the air does to everything outside. Read once per frame. */
export interface Climate {
    /** Seconds of the match. */
    time: number;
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
/** Share of the snow and of the dust that holds on to something fast. */
const CLINGING = 0.26;
const CLINGING_DUST = 0.4;
/** Seconds in which falls off what a knock has loosened. */
const FALLING_SECONDS = 0.14;
/** Seconds in which what was thrown up from the ground settles on it. */
const SETTLING_SECONDS = 0.4;
/** Seconds until waves have washed something clean that swims. */
const WASH_SECONDS = 2.5;
/** How wet spray keeps something that floats. Its decks are dry enough for dust all the same. */
const AFLOAT = 0.6;
/** How wet melting snow keeps a thing, and seconds until it has made it so. */
const MELTWATER = 0.62;
const MELTWATER_SECONDS = 34;
/** What was inside of something else: the longest time that counts, and the steps in which it is made up for. */
const MOST_INSIDE = 900;
const INSIDE_STEP = 6;
const INSIDE: Exposure = { isSheltered: true, warmth: 0.6 };
const FAINT = 0.03;
export function createClimate(): Climate {
    return { time: 0, rain: 0, snowfall: 0, freezing: 0, sand: 0, heat: 0, sun: 1, wind: 0, isWinter: false, snow: 0, wetness: 0, ice: 0 };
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
    /** It swims or dives: every wave goes over it. */
    isAwash?: boolean;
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
    /** How much of the snow on it turns into water right now, 0..1: that drips off its edges. */
    melting = 0;
    /** Snow of the winter, it only goes if something moves or warms it. */
    private old = 0;
    private isNew = true;
    /** What knocks have loosened and what has not fallen off yet, as the logarithm of the share that stays. */
    private loose = 0;
    /** Water and dust that wheels and boots have thrown up, and that have not arrived yet. */
    private splashed = 0;
    private raised = 0;
    /** Second of the match at which the weather has last got to it. */
    private seenAt?: number;
    /**
     * @param stood It has been outside for long already
     * @param most Snow that it can carry, 1 = everything is white
     */
    constructor(private climate: Climate, private readonly stood: boolean, public most = 1) { }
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
    /** A knock. Snow and dust fall off within a moment, nothing is gone from one picture to the next. */
    shake(share: number): void {
        this.loose -= Math.log(1 - Math.min(0.98, Math.max(0, share)));
    }
    /** Water and dust from the ground, as shares of all that it can have. They come on within a moment as well. */
    splash(water: number, dust: number): void {
        this.splashed += water;
        this.raised += dust;
    }
    /** It was inside of something else and is seen again: nothing fell on it there, and it was warm. */
    comeOut(climate: Climate): void {
        const { seenAt = climate.time } = this;
        this.climate = climate;
        for (let left = Math.min(MOST_INSIDE, climate.time - seenAt); left > 0; left -= INSIDE_STEP) {
            this.update(Math.min(INSIDE_STEP, left), INSIDE);
        }
    }
    update(dt: number, { speed = 0, warmth = 0, isSheltered = false, isInWater = false, isAwash = false }: Exposure = {}): void {
        const { climate } = this, { isWinter } = climate;
        const rain = isSheltered ? 0 : climate.rain, sun = isSheltered ? 0 : climate.sun, heat = isSheltered ? 0 : climate.heat;
        this.seenAt = climate.time;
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
        if (this.loose > 0) {
            this.fall(dt);
        }
        if (this.splashed > 0 || this.raised > 0) {
            this.settle(dt);
        }
        if (isAwash) {
            this.wash(dt);
        }
        const ride = Math.min(1, speed / FAST), snowfall = isSheltered || isAwash ? 0 : climate.snowfall;
        let melted = 0;
        if (snowfall > FAINT) {
            this.snow += dt * (1 - warmth * 0.8) / between(SNOW_SECONDS, snowfall);
        }
        else if (this.snow > 0) {
            const rate = (isWinter ? WINTER_MELT : 1) * (1 + sun * 0.7) + rain * 4 + heat * 7 + warmth * 3;
            melted = Math.max(0, Math.min(this.snow - this.old * (1 - warmth), dt * rate / MELT_SECONDS));
            this.snow -= melted;
        }
        // One second of a thaw below the sun counts as much as it can drip.
        this.melting = Math.min(1, melted / dt * MELT_SECONDS / 1.7) * Math.min(1, this.snow * 5);
        const holds = this.most * (1 - ride * (1 - CLINGING)), shed = 1 - Math.exp(-dt / SHED_SECONDS);
        if (this.snow > holds) {
            this.snow += (holds - this.snow) * shed;
        }
        this.old = Math.min(this.old, this.snow);
        this.ice = Math.min(1, Math.max(0, this.ice + (climate.freezing > 0 && !isSheltered ? climate.freezing * dt
            : -dt / THAW_SECONDS * ((isWinter ? WINTER_MELT : 1) + sun + heat * 6 + warmth * 3 + ride * 2))));
        this.gatherWater(dt, rain, isInWater, isAwash, 1 + sun * 1.2 + heat * 6 + warmth * 2 + ride + Math.min(1, climate.wind / 600) * 0.6);
        const spray = isInWater && !isAwash ? AFLOAT : 0, soaked = Math.max(0, this.wet - spray) / (1 - spray);
        const sand = isSheltered ? 0 : climate.sand * (1 - soaked), blown = this.dust > CLINGING_DUST ? ride * 9 : 0;
        this.dust = Math.min(1, Math.max(0, this.dust + dt * (sand / SAND_SECONDS - (1 + blown) / CLEAN_SECONDS - (rain + (isAwash ? 1 : 0)) / RINSE_SECONDS)));
    }
    /** Shows it on the model. */
    apply(figure: Figure): void {
        figure.snow = this.snow;
        figure.ice = this.ice;
        figure.wet = this.wet;
        figure.dust = this.dust;
    }
    /** What a knock has loosened. */
    private fall(dt: number): void {
        const now = this.loose < 0.002 ? this.loose : this.loose * (1 - Math.exp(-dt / FALLING_SECONDS));
        this.loose -= now;
        this.snow *= Math.exp(-now);
        this.dust *= Math.exp(-now * 0.6);
        this.ice *= Math.exp(-now * 0.5);
        this.wet *= Math.exp(-now * 0.25);
    }
    /** What came up from the ground. */
    private settle(dt: number): void {
        const share = Math.max(1 - Math.exp(-dt / SETTLING_SECONDS), this.splashed + this.raised < 0.002 ? 1 : 0);
        this.wet = Math.min(1, this.wet + this.splashed * share);
        this.dust = Math.min(1, this.dust + this.raised * share);
        this.splashed *= 1 - share;
        this.raised *= 1 - share;
    }
    private wash(dt: number): void {
        const left = Math.exp(-dt / WASH_SECONDS);
        this.snow *= left;
        this.ice *= left;
        this.dust *= left;
    }
    private gatherWater(dt: number, rain: number, isInWater: boolean, isAwash: boolean, drying: number): void {
        const melt = MELTWATER * Math.min(1, this.melting * 2);
        const goal = Math.max(isAwash ? 1 : isInWater ? AFLOAT : 0, rain > FAINT ? Math.min(1, 0.5 + rain) : 0, melt);
        // Whatever makes it wet fastest counts.
        const pace = Math.max(isInWater ? 0.4 : 0, rain > FAINT ? 1 / between(SOAK_SECONDS, rain) : 0, melt > 0 ? 1 / MELTWATER_SECONDS : 0);
        this.wet = this.wet < goal ? Math.min(goal, this.wet + dt * pace) : Math.max(goal, this.wet - dt * drying / DRY_SECONDS);
    }
}
function between([weak, strong]: readonly [number, number], strength: number): number {
    return weak + (strong - weak) * Math.min(1, strength);
}
