import type { VfxRandom } from "../../core/VfxRandom";
import type { WeatherCover } from "../../core/WeatherCover";
import { getPressure, type Elements } from "../Elements";
import type { Cover } from "./FigureCover";
/** Seconds until somebody is soaked, white or dusty, and until it is gone again. */
const SOAK_SECONDS = 14;
const DRY_SECONDS = 80;
const SNOW_SECONDS = 70;
const THAW_SECONDS = 90;
const DUST_SECONDS = 50;
const ICE_SECONDS = 45;
/** Share of the snow that stays on somebody who runs. */
const RUN_SNOW = 0.55;
/** Snow on a model that counts as much as somebody can carry. */
const SOLID_SNOW = 0.42;
/** What rain, snow, ice and dust leave on one soldier. */
export class Skin {
    readonly cover: Cover = { wet: 0, snow: 0, ice: 0, dust: 0 };
    /** What lies on his model in the 3D view. */
    private own?: WeatherCover;
    /** Everybody can carry another amount of snow. */
    private readonly most: number;
    /** Whoever comes out of a barracks or a vehicle is clean and dry at first. */
    constructor(private readonly random: VfxRandom) {
        this.most = random.range(0.7, 1);
    }
    get isClean(): boolean {
        const { wet, snow, ice, dust } = this.cover;
        return wet < 0.06 && snow < 0.1 && ice < 0.06 && dust < 0.08;
    }
    /** Everything that falls off him falls off his model too. */
    follow(own: WeatherCover): void {
        const { cover } = this;
        this.own = own;
        cover.wet = own.wet;
        cover.snow = Math.min(1, own.snow / SOLID_SNOW);
        cover.ice = own.ice;
        cover.dust = own.dust;
    }
    step(dt: number, { rain, snowfall, ice, sand, heat, windSpeed }: Elements, isMoving: boolean): void {
        const { cover } = this;
        const storm = 1 + Math.min(1, getPressure(windSpeed));
        cover.wet = rain > 0.03
            ? Math.min(1, cover.wet + (rain * storm * dt) / SOAK_SECONDS)
            : Math.max(0, cover.wet - ((1 + heat * 4) * dt) / DRY_SECONDS);
        const most = this.most * (isMoving ? RUN_SNOW : 1);
        cover.snow = snowfall > 0.03 && cover.snow < most
            ? Math.min(most, cover.snow + (snowfall * storm * dt) / SNOW_SECONDS)
            : Math.max(0, cover.snow - (((snowfall > 0.03 ? 0.4 : 1) + rain * 8 + heat * 5) * dt) / THAW_SECONDS);
        cover.ice += Math.min(dt / ICE_SECONDS, Math.max(-dt / THAW_SECONDS, ice * (isMoving ? 0.5 : 1) - cover.ice));
        // Dust sticks to what is wet, and rain washes it off.
        const dusty = Math.min(0.85, sand + heat * 0.35);
        cover.dust = rain > 0.03
            ? Math.max(0, cover.dust - (rain * dt) / SOAK_SECONDS)
            : cover.dust + Math.min((dt * (0.5 + cover.wet)) / DUST_SECONDS, Math.max(-dt / DRY_SECONDS, dusty - cover.dust));
    }
    /** Snow and ice fall off. Returns how much of the snow it was, 0 to 1. */
    shakeOff(share: number): number {
        const { cover } = this;
        const lost = cover.snow * share * this.random.range(0.6, 1);
        cover.snow -= lost;
        cover.ice *= 1 - share * 0.7;
        this.own?.shake(Math.min(1, share));
        return lost;
    }
}
