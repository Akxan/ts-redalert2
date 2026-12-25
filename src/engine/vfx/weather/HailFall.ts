import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { PACE } from "./GustFront";
import { HailCoverLayer } from "./layers/HailCoverLayer";
import { HailLayer } from "./layers/HailLayer";
import { toViewPixels } from "./places";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { Order, type WeatherStage } from "./WeatherStage";
/** Stones for a million pixels of the map at full strength on a good device. */
const STONES = 1150;
/** Heavy stones drift less than drops. */
const WIND_SHARE = 0.45;
/** Stones of the 3D view fall so many times faster than in life, 14 m/s. The wind takes them along as much faster, so that they lean as they do there. */
const SOLID_PACE = 5.6;
/** Seconds in which the number of stones follows. */
const FOLLOW_SECONDS = 1.2;
/** Hail: the stones that fall and jump, and the ones that lie on the ground until they have melted. */
export class HailFall implements WeatherPart {
    private stones: HailLayer;
    private cover: HailCoverLayer;
    private last = 0;
    private density = 0;
    constructor(private ctx: VfxContext, { shared, highest }: WeatherStage) {
        this.stones = new HailLayer(ctx.view, highest, shared, Order.Pale);
        this.cover = new HailCoverLayer(ctx.view, highest, shared, Order.Ground);
        ctx.root.add(this.stones.mesh, this.cover.mesh);
    }
    update({ dt, air, wind, ground }: WeatherFrame): void {
        // In the 3D view every place has gusts of its own.
        const { isSolid } = viewFrame, { x, y } = isSolid ? toViewPixels(wind.steadyX, wind.steadyZ) : toViewPixels(wind.x, wind.z), pace = isSolid ? SOLID_PACE : PACE * WIND_SHARE;
        if (dt > 0) {
            // It breaks loose at once and gets thin slowly.
            const target = air.hail < this.last ? air.hail ** 1.6 : Math.sqrt(air.hail);
            this.last = air.hail;
            this.density += (target - this.density) * (1 - Math.exp(-dt / FOLLOW_SECONDS));
        }
        const { quality, weather: { falling = 1 } } = this.ctx;
        this.stones.update(dt, (this.density > 0.01 ? this.density : 0) * falling * STONES * quality.weatherDensity, x * pace, y * pace);
        this.cover.update(ground.hailstones);
    }
    dispose(): void {
        this.stones.dispose();
        this.cover.dispose();
    }
}
