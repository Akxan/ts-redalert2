import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { PACE } from "./GustFront";
import { GustPuffs } from "./GustPuffs";
import { DriftLayer } from "./layers/DriftLayer";
import { GustLayer } from "./layers/GustLayer";
import { toGroundPixels } from "./places";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { DUST, Order, type WeatherStage } from "./WeatherStage";
import { WindLitter } from "./WindLitter";
import { WindRibbons } from "./WindRibbons";
/** How easily the wind takes dust from soil, grass, roads, rock, sand and snow. */
const LOOSE_DUST = [1, 0.42, 0.72, 0.4, 1, 0];
/** The brightest dust, it has to show on a beach too. */
const PALE = [1, 0.94, 0.76] as const;
const DRY = 0.25;
/** The wind as one sees it on the ground: gusts that come over the map, and what they take along. */
export class Gale implements WeatherPart {
    private gusts: GustLayer;
    private dust: DriftLayer;
    private parts: readonly WeatherPart[];
    constructor(private ctx: VfxContext, private stage: WeatherStage) {
        const { shared, highest, front } = stage;
        this.gusts = new GustLayer(ctx.view, highest, front.direction, shared, Order.Ground);
        this.dust = new DriftLayer(ctx.view, highest,
            { rise: 6, tones: [DUST[2], DUST[3], PALE], cover: [0.13, 0.27], loose: LOOSE_DUST }, shared, Order.Sheet, stage.veil);
        ctx.root.add(this.gusts.mesh, this.dust.mesh);
        this.parts = [WindLitter, WindRibbons, GustPuffs].map((Part) => new Part(ctx, stage));
    }
    connect(world: VfxWorld): void {
        this.parts.forEach((part) => part.connect?.(world));
    }
    update(frame: WeatherFrame): void {
        const { dt, wind, ground } = frame;
        const { weather, quality } = this.ctx;
        const force = quality.fogLayers > 0 ? weather.gale : 0;
        const { x, y } = toGroundPixels(wind.steadyX, wind.steadyZ);
        this.gusts.update(dt, Math.sqrt(force), Math.hypot(x, y) * PACE, ground.snow, this.stage.hasPuddles);
        const dryness = Math.max(0, 1 - Math.max(ground.wetness, ground.snow, weather.rain * 4) / DRY);
        this.dust.update(dt, Math.min(0.72, force) * dryness, x * PACE * wind.force, y * PACE * wind.force, this.stage.hasWater ? force * (1 - ground.snow * 0.3) : 0);
        this.parts.forEach((part) => part.update(frame));
    }
    dispose(): void {
        this.gusts.dispose();
        this.dust.dispose();
        this.parts.forEach((part) => part.dispose());
    }
}
