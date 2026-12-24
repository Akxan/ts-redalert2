import type { VfxContext } from "../core/VfxContext";
import { SnowdriftLayer } from "./layers/SnowdriftLayer";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { Order, type WeatherStage } from "./WeatherStage";
/** What a blizzard leaves: waves of snow in the open, and streaks of bare road. */
export class Snowdrifts implements WeatherPart {
    private layer: SnowdriftLayer;
    constructor(private ctx: VfxContext, { shared, highest, front }: WeatherStage) {
        this.layer = new SnowdriftLayer(ctx.view, highest, front.direction, shared, Order.Ground);
        ctx.root.add(this.layer.mesh);
    }
    update({ ground }: WeatherFrame): void {
        const { quality } = this.ctx;
        this.layer.update(quality.fogLayers > 0 ? ground.drifts : 0, this.ctx.ground.isSnowy ? 1 : ground.snow);
    }
    dispose(): void {
        this.layer.dispose();
    }
}
