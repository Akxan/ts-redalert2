import { CloudKind } from "../../core/cloudShader";
import { ParticleType } from "../../core/ParticlePool";
import { viewFrame } from "../../core/ViewFrame";
import type { Current } from "./Current";
import type { CurrentTree } from "./CurrentTree";
import type { VoltContext } from "./tools";
import type { Wetland } from "./Wetland";
const TAU = Math.PI * 2;
/** World units within which birds are gone at once, for the strongest shot of a weapon. */
const FRIGHT = 1500;
/** Chance that something burns where the current cannot go on. */
const BURNS = 0.35;
/** Everything that flies up where current runs through water: drops, rings, steam and sparks. */
export class Spray {
    /** Thin shreds, one sees the arcs through them. */
    private readonly mist: ParticleType;
    private readonly fume: ParticleType;
    /** What is left when the arcs are gone: a thin cloud that rises from where the bolt went in. */
    private readonly haze: ParticleType;
    constructor(private readonly ctx: VoltContext, private readonly land: Wetland) {
        const { kit: { sprites }, palette } = ctx, cloud = { sprite: sprites.wisp, wind: 0.8, jitter: 90, priority: 0 as const };
        this.mist = new ParticleType({ ...cloud, palettes: [palette.row("steam")], life: [0.45, 1.1], drag: 1.9, gravity: -90, coverage: [0.42, 0.34, 0.2, 0.08] });
        this.haze = new ParticleType({
            sprite: sprites.puff, palettes: [palette.row("steam")], life: [1.1, 2.4], drag: 1.5, gravity: -42, wind: 0.8, jitter: 34, priority: 0, cloud: CloudKind.Puff,
            coverage: [0.08, 0.36, 0.3, 0.17, 0.05],
        });
        this.fume = new ParticleType({ ...cloud, palettes: [palette.row("smoke")], life: [0.6, 1.4], drag: 2.2, gravity: -60, coverage: [0.5, 0.4, 0.2] });
    }
    /** The bolt goes in: a flash, a crown of water and a burst of steam. */
    enter({ x, y, z, isBolt, power, isSmall }: Current): void {
        const { ctx, land } = this, { kit, random, particles, signals } = ctx, size = isBolt ? 1.6 : isSmall ? 0.5 : 0.6 + 0.5 * power;
        kit.flash(x, y + 20, z, 330 * size, "electric", 0.3, 1);
        kit.burst(kit.droplet, ctx.amount(16 * size), x, y + 4, z, 170 * size, 520 * size);
        for (let i = ctx.amount(13 * size); i > 0; i--) {
            const angle = random.next() * TAU, way = random.range(4, 60) * size, out = random.range(30, 190) * size;
            particles.spawn(this.mist, x + Math.cos(angle) * way, y + random.range(2, 26), z + Math.sin(angle) * way, Math.cos(angle) * out, random.range(70, 330) * size, Math.sin(angle) * out,
                random.range(0.6, 1.3) * size);
        }
        for (let i = ctx.amount(5 * size); i > 0; i--) {
            particles.spawn(this.haze, x + random.spread(46) * size, y + random.range(4, 30), z + random.spread(46) * size, random.spread(60) * size, random.range(50, 150) * size, random.spread(60) * size,
                random.range(0.7, 1.1) * size);
        }
        if (land.isOpen(x, z)) {
            // The hard pixels of the classic view would make a bucket of glass of the wide one.
            particles.spawn(viewFrame.isSolid && (isBolt || power > 0.6) ? kit.wideCrown : kit.splashCrown, x, y, z);
            particles.spawn(kit.wideRipple, x, y, z);
            // The water gives way there, and foam is left. The arcs themselves are too light for that.
            signals.ripple.emit({ x, z, radius: 44 * size, height: 12 * size });
        }
        signals.fright.emit({ x, z, radius: FRIGHT * size });
    }
    /** With every strike water jumps up along the arcs, and rings run out from there. */
    strike({ isBolt, isSmall }: Current, tree: CurrentTree): void {
        const { ctx } = this, { kit, random, particles } = ctx, size = isBolt ? 1.5 : isSmall ? 0.4 : 1;
        for (let i = ctx.amount(9 * size); i > 0; i--) {
            const node = random.int(0, tree.count - 1), force = 0.4 + tree.weight[node];
            if (tree.lift[node] > 0 || tree.wet[node] <= 0) {
                continue;
            }
            const x = tree.x[node], y = tree.y[node], z = tree.z[node], isDeep = tree.wet[node] >= 0.9;
            for (let drop = random.int(1, 3); drop > 0; drop--) {
                particles.spawn(kit.droplet, x, y + 3, z, random.spread(60), random.range(120, 330) * force, random.spread(60));
            }
            if (isDeep && random.chance(0.5)) {
                particles.spawn(kit.ripple, x, y, z);
            }
            if (random.chance(0.6)) {
                particles.spawn(this.mist, x, y + 5, z, random.spread(40), random.range(15, 70), random.spread(40), random.range(0.4, 0.8));
            }
        }
        // Where it cannot go on it spits sparks: at the bank, on stones and reeds. Some of that burns.
        for (let i = 0, count = ctx.amount(Math.min(6, tree.endCount)); i < count; i++) {
            const node = tree.ends[i], isHot = tree.heat[node] > 0;
            kit.burst(kit.spark, random.int(2, 4), tree.x[node], tree.y[node] + 4, tree.z[node], 130, 260, 0.7, ctx.palette.row(isHot ? "fire" : "electric"));
            if (isHot) {
                particles.spawn(this.fume, tree.x[node], tree.y[node] + 6, tree.z[node], random.spread(20), random.range(30, 60), random.spread(20), 0.6);
            }
        }
    }
    /** Steam as long as it burns, at the place where it goes in. */
    linger({ x, y, z, light, isBolt }: Current, dt: number): void {
        const { ctx, ctx: { random, particles } } = this;
        if (dt > 0 && random.chance(dt * (isBolt ? 42 : 20) * light) && ctx.amount(1)) {
            particles.spawn(random.chance(0.35) ? this.haze : this.mist, x + random.spread(60), y + 6, z + random.spread(60), random.spread(50), random.range(50, 150), random.spread(50), random.range(0.5, 1.1));
        }
    }
    /** Somebody is hit by it: the water on him flies off in all directions. */
    shake(x: number, y: number, z: number, height: number, radius: number): void {
        const { ctx, ctx: { random, particles, kit } } = this;
        for (let i = ctx.amount(Math.min(16, 6 + radius * 0.06)); i > 0; i--) {
            const angle = random.next() * TAU, speed = random.range(50, 170);
            particles.spawn(kit.droplet, x + Math.cos(angle) * radius * 0.7, y + height * random.range(0.2, 0.95), z + Math.sin(angle) * radius * 0.7, Math.cos(angle) * speed, random.range(40, 220), Math.sin(angle) * speed);
        }
    }
}
export { BURNS };
