import { Animation, ParticleType } from "../../core/ParticlePool";
import type { VfxContext } from "../../core/VfxContext";
import { getSmokes } from "../bodySmoke";
import type { GoreSprites } from "../goreSprites";
import type { Victim } from "./Victim";
/** Compared to a burning tank. */
const FIRE_SIZE = 0.25;
const SCORCHED = 125;
const spot = { x: 0, y: 0, z: 0 };
/** Fire, smoke, sparks and fumes on somebody who dies. */
export class BodyFx {
    private flame: ParticleType;
    private smoke: ParticleType;
    constructor(private ctx: VfxContext, sprites: GoreSprites) {
        this.smoke = getSmokes(ctx).strand;
        this.flame = new ParticleType({
            sprite: sprites.flame, palettes: [ctx.palette.row("fire")], life: [0.18, 0.4], lit: false, animation: Animation.Loop,
            fps: 14, gravity: -260, drag: 3, nearer: 7, priority: 2,
        });
    }
    /** What goes on all the time. */
    update(victim: Victim, dt: number): void {
        if (victim.burning) {
            this.burn(victim, dt);
        }
        if (victim.smoking && this.ctx.random.chance(victim.smoking * dt)) {
            this.puff(victim, "smoke", 90);
        }
    }
    /** Tells everybody that he burns: light and sound follow it. */
    ignite(victim: Victim, seconds: number, strength: number = 1): void {
        const { x, y, z, detail } = victim;
        victim.burning = strength;
        if (detail >= 0.5) {
            this.ctx.signals.fire.emit({ x, y, z, seconds, size: FIRE_SIZE });
        }
    }
    scorch({ x, z }: Victim): void {
        this.ctx.terrain.scorch(x, z, SCORCHED, 0.75);
    }
    /** Electric light on the ground around him. */
    shine({ x, y, z }: Victim, seconds: number): void {
        this.ctx.kit.flash(x, y, z, 230, "electric", seconds, 0.9);
    }
    /** Sparks jump out of him. */
    crackle(victim: Victim, count: number): void {
        const { kit, palette } = this.ctx;
        const [x, y, z] = this.somewhereOn(victim, 130);
        kit.burst(kit.spark, count, x, y, z, 170, 190, 1, palette.row("electric"));
    }
    /** Sparks of hot metal. */
    glint(victim: Victim, count: number, height: number): void {
        const { kit, palette } = this.ctx;
        kit.burst(kit.spark, count, victim.x, victim.y + height, victim.z, 230, 200, 1, palette.row("gold"));
    }
    /** Ash blows away. */
    dustOff(victim: Victim, count: number): void {
        for (let i = 0; i < count; i++) {
            this.puff(victim, "smoke", 70);
        }
    }
    /** Green fumes. */
    fume(victim: Victim, count: number = 1): void {
        for (let i = 0; i < count; i++) {
            this.puff(victim, "toxic", 60);
        }
    }
    /** He bursts, and it is not blood. */
    splashSlime(victim: Victim, count: number): void {
        const { kit, palette, amount } = this.ctx;
        kit.burst(kit.droplet, amount(count * victim.detail), victim.x, victim.y + 70, victim.z, 260, 420, 1, palette.row("toxic"));
    }
    private burn(victim: Victim, dt: number): void {
        const { particles, random, weather } = this.ctx;
        const { vx, vz, burning } = victim;
        const flames = 26 * burning * (1 - weather.rain * 0.4) * Math.max(0.4, victim.detail) * dt;
        for (let i = random.round(flames); i > 0; i--) {
            const [x, y, z] = this.somewhereOn(victim, 105);
            particles.spawn(this.flame, x, y, z, vx * 0.5, 30, vz * 0.5);
        }
        if (random.chance(10 * dt * burning)) {
            this.puff(victim, "oil", 110);
        }
    }
    private puff(victim: Victim, row: string, rise: number): void {
        const { particles, palette, random } = this.ctx;
        const [x, y, z] = this.somewhereOn(victim, 90);
        particles.spawn(this.smoke, x, y, z, random.spread(40), rise, random.spread(40), 1, palette.row(row));
    }
    private somewhereOn({ x, y, z, isUpright, stretch, look, doll }: Victim, height: number): [number, number, number] {
        const { random } = this.ctx;
        if (doll) {
            doll.findSpot(random, spot);
            return [spot.x, spot.y, spot.z];
        }
        const isLow = !isUpright || look.animal;
        const width = isLow ? 45 : 20;
        return [x + random.spread(width), y + (isUpright ? random.range(4, (look.animal ? 45 : height) * stretch) : random.range(2, 14)),
            z + random.spread(width)];
    }
}
