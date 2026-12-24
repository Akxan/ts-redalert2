import { weathering } from "@/engine/gfx/weathering/weathering";
import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import { WeatherKind } from "../../WeatherInfo";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import type { House } from "./House";
import type { Shock } from "./Shocks";
/** Seconds until the icicles are as long as they get, and until they have come down in the thaw. */
const GROWING_SECONDS = 70;
const FALLING_SECONDS = 45;
/** Ice from which they begin to grow. */
const FIRST_ICE = 0.15;
/** Icicles that fall from one house per second in the thaw, and all at once when it is shaken. */
const THAWING = 1.6;
const SHAKEN = 14;
/** Pieces of ice per second that a dish throws off while it turns, and a mast in a gale. */
const TURNING = 1.1;
const SWAYING = 0.5;
/** Seconds until as many hang there again. */
const HEALING_SECONDS = 90;
/** Seconds without less ice after which the thaw is over. */
const THAW_SECONDS = 2;
/** Light that glitters in the ice under clouds. It is 1 in the sun and below northern lights. */
const DULL = 0.25;
interface Falling {
    seconds: number;
    readonly house: House;
}
const spot: Point = { x: 0, y: 0, z: 0 };
/** Glaze on walls and roofs, and icicles that grow, glitter, and shatter on the ground in the thaw or when the house is shaken. */
export class RoofIce {
    private falling: Falling[] = [];
    private lastIce = 0;
    private thaw = 0;
    constructor(private readonly ctx: VfxContext, private readonly types: OutdoorsTypes) { }
    update(dt: number, houses: readonly House[]): void {
        const { ctx: { weather: { ice, kind, gale }, random, quality } } = this;
        const frost = weathering.frost.value;
        this.thaw = ice < this.lastIce ? THAW_SECONDS : this.thaw - dt;
        this.lastIce = ice;
        const isThawing = this.thaw > 0;
        const longest = Math.max(0, (ice - FIRST_ICE) / (1 - FIRST_ICE));
        frost.x = ice;
        frost.y = isThawing ? Math.max(0, frost.y - dt / FALLING_SECONDS) : frost.y + Math.max(-dt, Math.min(dt / GROWING_SECONDS, longest - frost.y));
        frost.z = kind === WeatherKind.Clear || kind === WeatherKind.Aurora || kind === WeatherKind.SunShower ? 1 : DULL;
        if (isThawing && frost.y > 0.05) {
            for (const house of houses) {
                if (random.chance(THAWING * quality.weatherDensity * frost.y * dt)) {
                    this.drop(house);
                }
            }
        }
        for (const house of houses) {
            house.shaken -= dt / HEALING_SECONDS;
            const { radar } = house.building.rules;
            if (ice > FIRST_ICE && random.chance(ice * (radar && house.building.poweredTrait?.isPoweredOn() !== false ? TURNING : gale * SWAYING) * dt)) {
                this.crumble(house);
            }
        }
        this.falling = this.falling.filter((fall) => {
            fall.seconds -= dt;
            if (fall.seconds <= 0) {
                this.drop(fall.house);
            }
            return fall.seconds > 0;
        });
    }
    shake({ house, share, seconds }: Shock): void {
        const { random } = this.ctx;
        const length = weathering.frost.value.y * (1 - house.shaken);
        for (let i = length > 0.1 ? this.ctx.amount(SHAKEN * share) : 0; i > 0; i--) {
            this.falling.push({ house, seconds: seconds + random.next() * 0.35 });
        }
    }
    dispose(): void {
        weathering.frost.value.set(0, 0, 0, 0);
    }
    /** Ice breaks off at the highest place. */
    private crumble(house: House): void {
        const { ctx: { random, particles }, types: { iceShard, icicle } } = this;
        const { x, y, z } = house.placeOnTop(spot);
        for (let i = random.int(1, 3); i > 0; i--) {
            particles.spawn(iceShard, x + random.spread(60), y - random.range(0, 50), z + random.spread(60), random.spread(150), random.range(0, 90), random.spread(150), 1, -1, 2);
        }
        if (random.chance(0.4)) {
            particles.spawn(icicle, x, y, z, random.spread(80), 0, random.spread(80));
        }
    }
    private drop(house: House): void {
        const { ctx: { random, particles }, types: { icicle } } = this;
        const edge = house.pickEdge(random);
        if (edge) {
            const { x, y, z } = house.placeAtEdge(edge, 3, spot);
            particles.spawn(icicle, x, y, z, 0, 0, 0);
        }
    }
}
