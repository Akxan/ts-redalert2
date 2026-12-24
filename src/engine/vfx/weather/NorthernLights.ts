import type { VfxContext } from "../core/VfxContext";
import { AuroraLight } from "./layers/AuroraLight";
import { AuroraMirror } from "./layers/AuroraMirror";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { Order, type WeatherStage } from "./WeatherStage";
/** Seconds of a breath in which the light swells and sinks, and how much. */
const BREATH_SECONDS = 11;
const BREATH_DEPTH = 0.16;
/** A clear night with northern lights that slide over the snow and stand in the water. */
export class NorthernLights implements WeatherPart {
    private light: AuroraLight;
    private mirror: AuroraMirror;
    private time: number;
    constructor(private ctx: VfxContext, { shared, highest }: WeatherStage) {
        this.light = new AuroraLight(shared, Order.Glow);
        this.mirror = new AuroraMirror(ctx.view, highest, shared, Order.Ice);
        ctx.root.add(this.light.mesh, this.mirror.mesh);
        this.time = ctx.random.range(0, 600);
    }
    update({ dt, air, ground, light }: WeatherFrame): void {
        this.time += dt;
        const breath = 1 - BREATH_DEPTH * (0.5 - 0.5 * Math.cos((this.time / BREATH_SECONDS) * Math.PI * 2));
        const strength = this.ctx.quality.fogLayers > 0 ? air.aurora * light * breath : 0;
        this.light.update(this.time, strength);
        this.mirror.update(this.time, strength, ground.ice);
    }
    dispose(): void {
        this.light.dispose();
        this.mirror.dispose();
    }
}
