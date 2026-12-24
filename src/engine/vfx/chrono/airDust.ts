import { Surface } from "../core/GroundModel";
import { Animation, ParticleType } from "../core/ParticlePool";
import type { ChronoContext } from "./ChronoContext";
/** Dust that a ball of bent light draws in and throws out again, and what glows in it. */
export class AirDust {
    private readonly drawn: ParticleType;
    private readonly thrown: ParticleType;
    private readonly crumb: ParticleType;
    private readonly mote: ParticleType;
    private readonly cold: ParticleType;
    private readonly drop: ParticleType;
    constructor(private readonly ctx: ChronoContext) {
        const { kit: { sprites }, palette } = ctx, dust = [palette.row("dust")], electric = [palette.row("electric")];
        this.drawn = new ParticleType({
            sprite: sprites.puff, palettes: dust, life: [0.42, 0.75], gravity: -150, coverage: [0, 0.4, 0.62, 0.45, 0.1], priority: 0,
        });
        this.thrown = new ParticleType({
            sprite: sprites.puff, palettes: dust, life: [0.7, 1.5], drag: 4.2, gravity: -22, wind: 0.6, jitter: 50, coverage: [0.85, 0.75, 0.45, 0.15], priority: 0,
        });
        this.crumb = new ParticleType({
            sprite: sprites.chip, palettes: dust, life: [0.4, 0.7], animation: Animation.Still, gravity: -260, spin: 16, turned: true, nearer: 2, priority: 0,
        });
        this.mote = new ParticleType({
            sprite: sprites.dot, palettes: electric, life: [0.3, 0.9], lit: false, drag: 2.6, gravity: -30, jitter: 520, nearer: 6, priority: 0,
        });
        this.cold = new ParticleType({
            sprite: sprites.wisp, palettes: [palette.row("steam")], life: [1.1, 2.4], drag: 1.4, gravity: -26, wind: 0.8, jitter: 40, coverage: [0.1, 0.5, 0.4, 0.15], priority: 0,
        });
        this.drop = new ParticleType({ sprite: sprites.dot, palettes: electric, life: [0.45, 0.65], lit: false, streak: true, nearer: 6, priority: 0 });
    }
    /** One moment in which the air streams into a point. @param pull 0..1 */
    draw(x: number, y: number, z: number, radius: number, pull: number, dt: number): void {
        const { random, particles, kit, ground } = this.ctx, count = random.round(this.ctx.amount(70) * dt * (0.3 + 0.7 * pull) * Math.sqrt(radius / 500));
        for (let i = 0; i < count; i++) {
            const angle = random.next() * Math.PI * 2, far = radius * random.range(0.75, 1.5), cos = Math.cos(angle), sin = Math.sin(angle);
            const px = x + cos * far, pz = z + sin * far, py = ground.floorY(px, pz, y), surface = ground.surfaceAt(px, pz, py);
            const seconds = 0.6, speed = far / seconds * (0.7 + 0.5 * pull), aside = speed * 0.55, row = kit.surfaceRow(surface);
            const type = surface !== Surface.Water && random.chance(0.4) ? this.crumb : this.drawn;
            particles.spawn(type, px, py + 6, pz, -cos * speed - sin * aside, random.range(90, 260) * (0.5 + pull), -sin * speed + cos * aside, type === this.crumb ? 1 : random.range(0.6, 1.1), row);
        }
    }
    /** The bang with which the air rushes back. @param force 1 = the whole chronosphere */
    burst(x: number, y: number, z: number, radius: number, force: number): void {
        const { random, particles, kit, ground, amount } = this.ctx, count = amount(64 * Math.sqrt(force));
        for (let i = 0; i < count; i++) {
            const angle = (i + random.next()) / count * Math.PI * 2, cos = Math.cos(angle), sin = Math.sin(angle), far = radius * random.range(0.35, 0.95);
            const px = x + cos * far, pz = z + sin * far, py = ground.floorY(px, pz, y), surface = ground.surfaceAt(px, pz, py), speed = radius * random.range(1.4, 3.6);
            if (surface === Surface.Water) {
                particles.spawn(kit.droplet, px, py + 8, pz, cos * speed * 0.7, random.range(180, 520), sin * speed * 0.7);
                continue;
            }
            particles.spawn(this.thrown, px, py + 10, pz, cos * speed, random.range(10, 130), sin * speed, random.range(0.8, 1.6), kit.surfaceRow(surface));
        }
        this.motes(x, y + radius * 0.3, z, radius * 0.4, 26 * force);
    }
    /** Sparks of light that lose their way. */
    motes(x: number, y: number, z: number, radius: number, count: number): void {
        const { random, particles, amount } = this.ctx;
        for (let i = amount(count); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, far = radius * Math.sqrt(random.next()), cos = Math.cos(angle), sin = Math.sin(angle);
            particles.spawn(this.mote, x + cos * far, y + random.spread(radius * 0.6), z + sin * far, cos * 160, random.range(-20, 160), sin * 160);
        }
    }
    /** Drops of light fall into a point from all sides. @param power 0..1 */
    drink(x: number, y: number, z: number, radius: number, power: number, dt: number): void {
        const { random, particles } = this.ctx;
        for (let i = random.round(this.ctx.amount(26) * power * dt); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, far = radius * random.range(0.8, 1.6), cos = Math.cos(angle), sin = Math.sin(angle), up = random.range(-0.5, 0.7) * radius;
            particles.spawn(this.drop, x + cos * far, y + up, z + sin * far, -cos * far * 1.7 - sin * far * 0.5, -up * 1.7, -sin * far * 1.7 + cos * far * 0.5);
        }
    }
    /** Something that has just given away all its warmth steams. @param power 0..1 */
    steam(x: number, y: number, z: number, radius: number, power: number, dt: number): void {
        const { random, particles } = this.ctx;
        for (let i = random.round(this.ctx.amount(30) * power * dt); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, far = radius * random.range(0.3, 1);
            particles.spawn(this.cold, x + Math.cos(angle) * far, y + random.range(-0.3, 0.3) * radius, z + Math.sin(angle) * far, Math.cos(angle) * 40, random.range(-110, 10), Math.sin(angle) * 40, random.range(0.8, 1.5));
        }
    }
    /** Cold air creeps over the frozen ground. */
    chill(x: number, y: number, z: number, radius: number, dt: number): void {
        const { random, particles, ground } = this.ctx;
        for (let i = random.round(this.ctx.amount(9) * dt * radius / 500); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, far = radius * Math.sqrt(random.next()) * 0.9, px = x + Math.cos(angle) * far, pz = z + Math.sin(angle) * far;
            particles.spawn(this.cold, px, ground.floorY(px, pz, y) + 8, pz, random.spread(26), random.range(4, 26), random.spread(26), random.range(0.7, 1.3));
        }
    }
}
