import { BodyType } from "../core/BodyPool";
import { Surface } from "../core/GroundModel";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
/** What a storm does to dust, water and vapour near the ground. */
export class StormDust {
    private readonly blown: ParticleType;
    private readonly plume: ParticleType;
    private readonly clod: ParticleType;
    private readonly spark: ParticleType;
    private readonly drop: ParticleType;
    /** Of a trunk that bursts, still smoking. */
    private readonly wood: BodyType;
    constructor(private readonly ctx: VfxContext) {
        const { kit: { sprites }, palette } = ctx, row = (name: string) => palette.row(name);
        this.blown = new ParticleType({
            sprite: sprites.puff, palettes: [row("dust")], life: [0.8, 1.7], drag: 1.2, gravity: -12, wind: 1, jitter: 120, coverage: [0.2, 0.55, 0.4, 0.12], priority: 0,
        });
        this.plume = new ParticleType({
            sprite: sprites.puff, palettes: [row("steam")], life: [1.2, 2.6], drag: 1.5, gravity: -85, wind: 0.9, jitter: 70, coverage: [0.7, 0.75, 0.5, 0.18], priority: 0,
        });
        this.clod = new ParticleType({
            sprite: sprites.chip, palettes: [row("dust")], life: [0.8, 1.5], animation: Animation.Still, gravity: 1500, ground: GroundRule.Bounce, bounce: 0.3, spin: 16, turned: true,
            coverage: [1, 1, 1, 0.5], nearer: 2,
        });
        this.spark = new ParticleType({
            sprite: sprites.spark, palettes: [row("electric"), row("electric"), row("fire")], life: [0.25, 0.7], lit: false, streak: true, gravity: 1200, drag: 0.8,
            ground: GroundRule.Bounce, bounce: 0.45, nearer: 8,
        });
        this.wood = new BodyType({
            sprite: sprites.chip, palette: row("dust"), radius: 20, weight: 0.4, bounce: 0.28, floats: true, after: "vanish", rest: 7, trail: { type: ctx.kit.wisp, perSecond: 16, seconds: 1.2 },
            models: [{ model: "PC_SPLINTER", size: 2 }, { model: "PC_SPLINTER", size: 3.1, soot: 0.5 }, { model: "PC_BRANCH_DRY", size: 0.8 }, { model: "PC_SPLINTER", size: 1.4, soot: 0.8 }, { model: "PC_PLANK_SHORT", size: 0.7 }],
            onImpact: ({ x, y, z, speed, surface, contact }) => contact === 1 && ctx.signals.clatter.emit({ x, y, z, speed: speed * 0.6, material: "wood", surface }),
        });
        this.drop = new ParticleType({ sprite: sprites.splash, palettes: [row("water")], life: [0.16, 0.26], nearer: 2, priority: 0, coverage: [0.6] });
    }
    /** Where a bolt goes into the ground. */
    throw(x: number, y: number, z: number, isWater: boolean, isSand: boolean): void {
        const { ctx, spark, clod, plume, blown } = this, { kit, random, particles, ground, weather, signals, terrain } = ctx;
        kit.burst(spark, ctx.amount(26), x, y + 14, z, 620, 940);
        if (isWater) {
            // The water boils where it was hit, and swings.
            signals.ripple.emit({ x, z, radius: 230, height: -34 });
            signals.splash.emit({ x, y, z, size: 3 });
            kit.splash(x, y, z, 2.6);
            for (let i = ctx.amount(20); i > 0; i--) {
                const angle = random.next() * Math.PI * 2, far = 130 * Math.sqrt(random.next());
                particles.spawn(plume, x + Math.cos(angle) * far, y + 10, z + Math.sin(angle) * far, Math.cos(angle) * 60, random.range(60, 380), Math.sin(angle) * 60, random.range(0.8, 1.6));
            }
            return;
        }
        const row = kit.surfaceRow(ground.surfaceAt(x, z, y)), isHard = ground.surfaceAt(x, z, y) === Surface.Hard;
        kit.burst(clod, ctx.amount(isHard ? 9 : 20), x, y + 10, z, 330, 900, 1, row);
        for (let i = ctx.amount(isHard ? 8 : 16); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, speed = random.range(180, 560);
            particles.spawn(blown, x + Math.cos(angle) * 30, y + 12, z + Math.sin(angle) * 30, Math.cos(angle) * speed, random.range(20, 160), Math.sin(angle) * speed, random.range(0.8, 1.4), row);
        }
        const damp = Math.max(weather.wetness, weather.rain, weather.snow);
        for (let i = ctx.amount(3 + 9 * damp + (isSand ? 4 : 0)); i > 0; i--) {
            particles.spawn(plume, x + random.spread(50), y + 12, z + random.spread(50), random.spread(40), random.range(60, 240), random.spread(40), random.range(0.7, 1.2));
        }
        terrain.scorch(x, z, 95, 0.55);
    }
    /** Where a bolt goes into something that stands on the ground. @param floor Height of that */
    shatter(x: number, y: number, z: number, floor: number): void {
        const { ctx, spark, clod, plume } = this, { kit, random, particles } = ctx;
        kit.burst(spark, ctx.amount(34), x, y + 6, z, 560, 520);
        kit.burst(clod, ctx.amount(8), x, y + 4, z, 300, 460);
        for (let i = ctx.amount(9); i > 0; i--) {
            particles.spawn(plume, x + random.spread(26), y + 6, z + random.spread(26), random.spread(80), random.range(40, 190), random.spread(80), random.range(0.6, 1.1));
        }
        // The current jumps off below.
        kit.burst(spark, ctx.amount(12), x, floor + 10, z, 480, 260);
    }
    /** A bolt runs down a trunk: its sap boils, the bark flies off on all sides and the wood bursts. @param top Height at which it went in @param floor Of the ground */
    splinter(x: number, top: number, z: number, floor: number, girth: number): void {
        const { ctx, spark, plume, wood } = this, { kit, random, particles, bodies } = ctx, height = top - floor;
        for (let i = ctx.amount(17); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, speed = random.range(140, 620), cos = Math.cos(angle), sin = Math.sin(angle), share = random.range(0.08, 0.75);
            bodies.spawn(wood, x + cos * 14, floor + height * share, z + sin * 14, cos * speed, random.range(120, 620) * (0.5 + share), sin * speed);
        }
        for (let share = 0.06; share < 1; share += 0.13) {
            const y = floor + height * share;
            kit.burst(spark, ctx.amount(8), x, y, z, 460, 380);
            for (let i = ctx.amount(2.4); i > 0; i--) {
                particles.spawn(random.chance(0.6) ? plume : kit.smoke, x + random.spread(20), y, z + random.spread(20), random.spread(150), random.range(20, 160), random.spread(150), random.range(0.7, 1.2));
            }
            if (random.chance(0.7)) {
                particles.spawn(kit.flame, x + random.spread(girth * 0.3), y, z + random.spread(girth * 0.3), random.spread(30), random.range(20, 90), random.spread(30), random.range(0.9, 1.5));
            }
        }
    }
    /** What hangs over the hot place for a while. @param heat 0..1 */
    smoke(x: number, y: number, z: number, heat: number, dt: number): void {
        const { random, particles, kit } = this.ctx;
        for (let i = random.round(this.ctx.amount(9) * heat * dt); i > 0; i--) {
            particles.spawn(random.chance(0.35) ? this.plume : kit.smoke, x + random.spread(40), y + 10, z + random.spread(40), random.spread(20), random.range(20, 90), random.spread(20), random.range(0.5, 0.9));
        }
    }
    /** The storm draws in the air near the ground, and drops hit it. @param pull Below 0 it blows outwards */
    stir(x: number, y: number, z: number, radius: number, pull: number, rain: number, dt: number): void {
        const { ctx, blown, drop } = this, { random, particles, ground, kit, view } = ctx;
        const damp = Math.min(1, ctx.weather.wetness + rain * 0.7);
        for (let i = random.round(ctx.amount(46) * Math.abs(pull) * (1 - 0.8 * damp) * dt); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, far = radius * Math.sqrt(random.range(0.12, 1)), cos = Math.cos(angle), sin = Math.sin(angle), px = x + cos * far, pz = z + sin * far;
            const py = ground.floorY(px, pz, y), surface = ground.surfaceAt(px, pz, py), speed = random.range(260, 620) * pull;
            if (surface !== Surface.Water && view.contains(px, py, pz, 40)) {
                particles.spawn(blown, px, py + 10, pz, -cos * speed - sin * speed * 0.8, random.range(10, 90), -sin * speed + cos * speed * 0.8, random.range(0.7, 1.4), kit.surfaceRow(surface));
            }
        }
        for (let i = random.round(ctx.amount(150) * rain * dt); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, far = radius * Math.sqrt(random.next()), px = x + Math.cos(angle) * far, pz = z + Math.sin(angle) * far, py = ground.floorY(px, pz, y);
            if (view.contains(px, py, pz, 0)) {
                particles.spawn(drop, px, py, pz, 0, 0, 0, 0.5);
            }
        }
    }
}
