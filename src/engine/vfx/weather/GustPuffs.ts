import { Surface } from "../core/GroundModel";
import { GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { pickPlace } from "./places";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import type { WeatherStage } from "./WeatherStage";
/** Places looked at per second, most of them give nothing. */
const LOOKS = 420;
/** Strength of a gust that tears off spray, and that raises dust. */
const TEARING = 0.42;
const RAISING = 0.3;
const DEEP_ENOUGH = 2.5;
const DROPS = [2, 5] as const;
const GRAINS = [2, 4] as const;
/** World units between the grains that a gust lifts at one place, and their size. In the 3D view they are as fine as sand can be and still be seen. */
const APART = [70, 230] as const;
const GRAIN_SIZE = [1, 0.3] as const;
/** Dust sticks to ground that is wetter than this. */
const TOO_WET = 0.12;
/** What a gust tears off the ground when it arrives: spray from the edge of puddles and the crests of lakes, grains that hop over dry soil. */
export class GustPuffs implements WeatherPart {
    private spray: ParticleType;
    private grain: ParticleType;
    private world?: VfxWorld;
    constructor(private ctx: VfxContext, private stage: WeatherStage) {
        const { palette, kit } = ctx;
        this.spray = new ParticleType({
            sprite: kit.sprites.dot, palettes: [palette.row("water")], life: [0.25, 0.6], gravity: 620, drag: 0.6, wind: 0.9,
            ground: GroundRule.Die, coverage: [1, 1, 0.5], nearer: 4, priority: 0,
        });
        this.grain = new ParticleType({
            sprite: kit.sprites.dot, palettes: [palette.row("dust")], life: [0.35, 0.9], drag: 1.6, gravity: 420, wind: 1.9, jitter: 60,
            ground: GroundRule.Bounce, bounce: 0.4, coverage: [1, 1, 0.6], priority: 0, single: true,
        });
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    update({ dt }: WeatherFrame): void {
        const { ctx, stage, world } = this;
        const { weather, view, random, ground, terrain, particles, kit, wind } = ctx, view3d = viewFrame.isSolid ? 1 : 0;
        for (let i = weather.gale > 0.08 ? ctx.amount(LOOKS * dt) : 0; i > 0; i--) {
            const { x, z } = pickPlace(view, random, 1.05);
            const gust = stage.front.at(x, z) * (0.4 + weather.gale * 0.6);
            if (gust < RAISING || ground.indexAt(x, z) < 0 || ground.hasRoof(x, z) || !(world?.isRevealed(x, z) ?? true)) {
                continue;
            }
            const y = ground.groundY(x, z);
            const surface = stage.lookAt(x, z);
            if (surface === Surface.Water || terrain.waterAt(x, z) > DEEP_ENOUGH) {
                // In the 3D view the dust layer draws it: too fine to see single drops.
                for (let drop = gust > TEARING && !viewFrame.isSolid ? random.int(...DROPS) : 0; drop > 0; drop--) {
                    particles.spawn(this.spray, x + random.spread(26), y + 6, z + random.spread(26),
                        wind.x * random.range(0.1, 0.5), random.range(90, 260), wind.z * random.range(0.1, 0.5));
                }
            }
            else if (surface !== Surface.Grass && surface !== Surface.Rock && surface !== Surface.Snow && weather.wetness < TOO_WET && weather.snow < 0.3) {
                const apart = APART[view3d];
                for (let grain = random.int(...GRAINS); grain > 0; grain--) {
                    particles.spawn(this.grain, x + random.spread(apart), y + 4, z + random.spread(apart),
                        wind.x * random.range(0.4, 1), random.range(50, 190), wind.z * random.range(0.4, 1), GRAIN_SIZE[view3d], kit.surfaceRow(surface));
                }
            }
        }
    }
    dispose(): void { }
}
