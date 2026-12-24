import type { VfxContext } from "../core/VfxContext";
import { ParticleType } from "../core/ParticlePool";
import { viewFrame } from "../core/ViewFrame";
import { TRACES, type OreKit } from "./OreKit";
/** Speed of the wind in world units per second from which on it takes dust along, and at which it takes most. */
const BREEZE = 130;
const STORM = 620;
/** Places on the screen that are looked at per second, in a breeze and in a storm. */
const LOOKS = [3, 16] as const;
/** Wetter than this and nothing flies. */
const DAMP = 0.12;
/** Dry wind lifts the fine dust off a field of ore. */
export class OreAir {
    private readonly veil: ParticleType;
    constructor(private readonly ctx: VfxContext, private readonly ore: OreKit) {
        this.veil = new ParticleType({
            sprite: ctx.kit.sprites.wisp, palettes: [ore.dustRow(0)], life: [0.9, 1.9], drag: 1.2, gravity: -8, wind: 0.85, jitter: 30, coverage: [0.25, 0.5, 0.4, 0.15], priority: 0,
        });
    }
    update(dt: number): void {
        const { ctx: { random, view, wind, weather, ground, particles, terrain, quality }, ore } = this;
        const speed = Math.hypot(wind.x, wind.z), share = Math.min(1, (speed - BREEZE) / (STORM - BREEZE));
        if (share <= 0 || !ore.isShown || !ore.field.size || weather.rain > 0.02 || weather.wetness > DAMP || weather.snow > 0.15 || particles.count > quality.maxParticles * 0.5) {
            return;
        }
        for (let i = random.round(this.ctx.amount(1) ? (LOOKS[0] + (LOOKS[1] - LOOKS[0]) * share) * dt : 0); i > 0; i--) {
            const screenX = view.centerX + random.spread(view.halfWidth), screenY = view.centerY + random.spread(view.halfHeight);
            viewFrame.toPlace(screenX, screenY, spot);
            // High ground is seen further down than its place on the map.
            viewFrame.toPlace(screenX, screenY, spot, ground.groundY(spot.x, spot.z));
            const { x, z } = spot, rich = ore.field.richnessAt(x, z);
            if (rich > TRACES && random.chance(0.3 + rich) && terrain.mudAt(x, z) < 0.1) {
                particles.spawn(this.veil, x, ground.groundY(x, z) + 6, z, wind.x * 0.4, random.range(8, 40), wind.z * 0.4, 1, ore.dustRow(ore.kindAt(x, z)));
            }
        }
    }
}
const spot = { x: 0, y: 0, z: 0 };
