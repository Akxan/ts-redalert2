import { ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { landPoison } from "../terrain/paint/LandPoison";
import { ParchedLayer } from "./layers/ParchedLayer";
import { ShimmerLayer } from "./layers/ShimmerLayer";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { Order, type WeatherStage } from "./WeatherStage";
/** Heat from which on dust stays in the air. */
const DUSTY = 0.25;
const DUSTY_GROUND = new Set(["earth", "grass", "sand", "paved"]);
/** Great heat: the air wobbles, the ground dries out, and dust hangs behind everything that drives. */
export class HeatWave implements WeatherPart {
    private parched: ParchedLayer;
    private shimmer: ShimmerLayer;
    private haze: ParticleType;
    private time = 0;
    constructor(private ctx: VfxContext, private stage: WeatherStage) {
        const { shared, highest } = stage;
        const { view, root, kit, palette, signals, weather, random, particles, ground } = ctx;
        this.parched = new ParchedLayer(view, highest, shared, Order.Ground);
        this.shimmer = new ShimmerLayer(view, highest, shared, Order.Shimmer);
        root.add(this.parched.mesh, this.shimmer.mesh);
        this.haze = new ParticleType({
            sprite: kit.sprites.puff, palettes: [palette.row("sand")], life: [2.6, 4.6], drag: 1.6, gravity: -5, wind: 0.5, jitter: 24,
            coverage: [0.2, 0.34, 0.28, 0.16, 0], priority: 0,
        });
        signals.roll.on(({ x, y, z, on, speed, heft }) => {
            if (weather.heat > DUSTY && weather.wetness < 0.2 && DUSTY_GROUND.has(on) && random.chance(weather.heat * Math.min(1, speed / 500) * (on === "grass" || on === "paved" ? 0.3 : 0.8))) {
                particles.spawn(this.haze, x + random.spread(50), y + 14, z + random.spread(50), random.spread(30), 20 + 25 * heft, random.spread(30), 1, kit.surfaceRow(ground.surfaceAt(x, z)));
            }
        });
    }
    update({ dt, air, ground }: WeatherFrame): void {
        this.time += dt;
        const { fogLayers, postProcess } = this.ctx.quality;
        this.parched.update(this.time, fogLayers > 0 ? ground.parched : 0, fogLayers > 0 ? air.heat : 0);
        const isWobbling = postProcess && !this.stage.isGentle;
        this.shimmer.update(dt, isWobbling ? air.heat : 0, isWobbling && landPoison.isHot);
    }
    dispose(): void {
        this.parched.dispose();
        this.shimmer.dispose();
    }
}
