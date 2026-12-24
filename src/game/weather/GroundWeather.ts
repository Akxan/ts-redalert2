import { TheaterType } from "@/engine/TheaterType";
import type { Air } from "./climate";
import { getShare, mix } from "./ranges";
/** Seconds until the ground is soaked in drizzle and in a downpour. */
const SOAK_SECONDS = [75, 32] as const;
/** Seconds it takes to dry under clouds without wind. Puddles outlast the rain by several minutes. */
const DRY_SECONDS = 480;
/** Seconds of light and heavy snowfall until everything is white, and how much faster that is when the wind drives it along. */
const COVER_SECONDS = [300, 150] as const;
const BLOWN_COVER = 0.6;
const MELT_SECONDS = 400;
/** Snow stays longer where it is cold, and shorter where it hardly ever falls. */
const MELT_RATE: Partial<Record<TheaterType, number>> = { [TheaterType.Snow]: 0.45, [TheaterType.Desert]: 2.5 };
const STRONG_WIND = 600;
/** Seconds of the heaviest hail until the ground is full of it, and until it has melted under clouds. */
const HAIL_SECONDS = 30;
const HAIL_MELT_SECONDS = 100;
/** Water in it. */
const HAIL_WATER = 0.5;
/** Seconds of a blizzard until the snow lies in waves, seconds until they are gone without wind, and the wind that builds them. */
const DRIFT_SECONDS = 110;
const SETTLE_SECONDS = 420;
const DRIFTING_WIND = [300, 800] as const;
/** Seconds of great heat until the grass is yellow and dry ground cracks, and until that is over in cool weather. */
const PARCH_SECONDS = 170;
const RECOVER_SECONDS = 300;
/** Seconds of strong freezing rain until the ice is thick, and until it is gone again. */
const FREEZE_SECONDS = 130;
const THAW_SECONDS = 260;
/**
 * What stays of the weather on the ground: it changes much slower than the weather itself. Whoever changes these numbers
 * changes a rule: the wetness decides where electric current runs. Nothing but + - x / here, so that all computers agree.
 */
export class GroundWeather {
    /** 0 to 1 */
    wetness = 0;
    /** 0 to 1 */
    snow = 0;
    /** 0 to 1, thickness of the ice on everything outside. */
    ice = 0;
    /** 0 to 1, hailstones that have not melted yet. */
    hailstones = 0;
    /** 0 to 1, how much of the snow the wind has piled up. */
    drifts = 0;
    /** 0 to 1, dry grass and cracks in dry mud. */
    parched = 0;
    /** A map where snow always lies. */
    readonly isWinter: boolean;
    private meltRate: number;
    constructor(theater: TheaterType) {
        this.meltRate = MELT_RATE[theater] ?? 1;
        this.isWinter = theater === TheaterType.Snow;
    }
    /** Whether the ground looks different because of it. Fallen snow belongs to the terrain. */
    get isMarked(): boolean {
        return this.wetness + this.ice + this.hailstones + this.drifts + this.parched > 0;
    }
    /** A match begins with its weather: nothing lies on the ground yet, only a hot day has left its traces already. */
    settle({ heat }: Air): void {
        this.parched = heat * 0.15;
    }
    /** Goes on from the ground of another one. */
    copy({ wetness, snow, ice, hailstones, drifts, parched }: Readonly<GroundWeather>): this {
        this.wetness = wetness;
        this.snow = snow;
        this.ice = ice;
        this.hailstones = hailstones;
        this.drifts = drifts;
        this.parched = parched;
        return this;
    }
    /** @param wind World units per second */
    update(seconds: number, air: Air, wind: number): void {
        if (seconds <= 0) {
            return;
        }
        const { rain, snowfall, freezing } = air;
        const sun = 1 - Math.min(1, air.clouds);
        let melted = 0;
        if (freezing > 0.03) {
            this.ice = Math.min(1, this.ice + (seconds / FREEZE_SECONDS) * freezing);
        }
        else if (this.ice > 0) {
            const thawed = Math.min(this.ice, (seconds / THAW_SECONDS) * (this.meltRate + sun + air.heat * 6 + rain * 2));
            this.ice -= thawed;
            melted = thawed * 0.4;
        }
        if (snowfall > 0.03) {
            this.snow = Math.min(1, this.snow + (seconds * (1 + BLOWN_COVER * getShare(DRIFTING_WIND, wind))) / mix(COVER_SECONDS, snowfall));
        }
        else if (this.snow > 0) {
            const gone = Math.min(this.snow, (seconds / MELT_SECONDS) * (this.meltRate * (1 + sun * 0.5) + rain * 4 + air.heat * 7));
            this.snow -= gone;
            melted += gone;
        }
        if (air.hail > 0.03) {
            this.hailstones = Math.min(1, this.hailstones + (seconds / HAIL_SECONDS) * air.hail);
        }
        else if (this.hailstones > 0) {
            const gone = Math.min(this.hailstones, (seconds / HAIL_MELT_SECONDS) * (Math.max(0.6, this.meltRate) + sun * 0.4 + rain + air.heat * 2));
            this.hailstones -= gone;
            melted += gone * HAIL_WATER;
        }
        this.pileUp(seconds, snowfall, wind);
        const drought = air.heat > 0.05 && this.wetness < 0.3 ? (seconds / PARCH_SECONDS) * air.heat : -(seconds / RECOVER_SECONDS) * (1 + rain * 9 + this.snow * 4);
        this.parched = Math.min(1, Math.max(0, this.parched + drought));
        if (rain > 0.03) {
            const limit = Math.min(1, 0.55 + rain);
            this.wetness = Math.max(Math.min(limit, this.wetness + seconds / mix(SOAK_SECONDS, rain)), this.wetness - seconds / DRY_SECONDS);
        }
        else {
            const drying = (1 + sun * 0.5 + air.heat * 7 + Math.min(1, wind / STRONG_WIND) * 0.5) / DRY_SECONDS;
            this.wetness = Math.min(1, Math.max(0, this.wetness - seconds * drying + melted * 1.8));
        }
    }
    /** Waves of snow need wind and something to blow. They lose their shape when it calms down, and go with the snow. */
    private pileUp(seconds: number, snowfall: number, wind: number): void {
        const force = getShare(DRIFTING_WIND, wind);
        const most = this.isWinter ? 1 : Math.min(1, this.snow * 1.4);
        const growth = force * (0.25 + snowfall) * (seconds / DRIFT_SECONDS);
        this.drifts = Math.min(most, Math.max(0, this.drifts + (force > 0.1 ? growth : -seconds / SETTLE_SECONDS)));
    }
}
