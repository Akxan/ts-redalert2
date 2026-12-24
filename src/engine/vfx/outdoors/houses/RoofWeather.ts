import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { Point } from "../../life/Facade";
import { WeatherKind } from "../../WeatherInfo";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import type { House } from "./House";
/** Jumping hailstones and clouds of vapor per second and house at full strength on a good device. */
const HOPS = 26;
const VAPOR = 5;
/** Vapor of a warm roof with snow on it, compared with a wet one in the sun. */
const MELTING = 0.8;
/** Gale that takes all of it away before it can be seen. */
const TOO_WINDY = 0.4;
/** Heat from which on cooling units run, how many hang at a house at most, and the drops that fall from each per second. */
const HOT = 0.15;
const MOST_COOLERS = 4;
const COOLER_DROPS = 0.8;
/** Pixels from a window down to the unit below it. */
const SILL = 6;
const spot: Point = { x: 0, y: 0, z: 0 };
/** What roofs and walls give back: hail that jumps, water that the sun or the warmth of the house takes back, drops of cooling units in the heat. */
export class RoofWeather {
    constructor(private readonly ctx: VfxContext, private readonly types: OutdoorsTypes) { }
    update(dt: number, houses: readonly House[]): void {
        const { ctx: { weather, random, particles, quality }, types } = this;
        const density = quality.weatherDensity * dt;
        const isSunny = weather.kind === WeatherKind.SunShower || weather.kind === WeatherKind.Clear || weather.kind === WeatherKind.Heat;
        const hops = weather.hail * HOPS * density;
        const drying = isSunny ? Math.min(1, weather.wetness * 1.4) * (1 - weather.ice) : 0;
        const melting = Math.min(1, weather.snow * 1.5) * MELTING;
        const rising = VAPOR * Math.max(0, 1 - weather.gale / TOO_WINDY) * density;
        const cooling = weather.heat > HOT ? weather.heat * COOLER_DROPS * density : 0;
        for (const house of houses) {
            const size = (house.shape?.roof.length ?? 0) / 120;
            for (let i = random.round(hops * size); i > 0; i--) {
                if (house.placeOnRoof(random, spot)) {
                    if (viewFrame.isSolid) {
                        particles.spawn(types.hailstone, spot.x, spot.y, spot.z, random.spread(70), random.range(120, 300), random.spread(70));
                    }
                    else {
                        particles.spawn(types.hop, spot.x, spot.y, spot.z, 0, 0, 0);
                    }
                }
            }
            for (let i = random.round(Math.max(drying, house.warmth * melting) * rising * size); i > 0; i--) {
                if (house.placeOnRoof(random, spot)) {
                    particles.spawn(types.vapor, spot.x, spot.y, spot.z, 0, random.range(15, 50), 0);
                }
            }
            if (cooling) {
                this.cool(house, cooling);
            }
        }
    }
    private cool({ building: { rules }, shape, facade, chance }: House, drops: number): void {
        const { random, particles } = this.ctx;
        const count = rules.canBeOccupied ? Math.min(shape?.windows.length ?? 0, Math.floor(chance * (MOST_COOLERS + 1))) : 0;
        if (random.chance(count * drops)) {
            const { x, y } = shape!.windows[random.int(0, count - 1)];
            facade.place(x, y + SILL, spot);
            particles.spawn(this.types.drip, spot.x, spot.y, spot.z, 0, 0, 0);
        }
    }
}
