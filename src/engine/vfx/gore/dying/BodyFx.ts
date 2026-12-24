import { Animation, ParticleType } from "../../core/ParticlePool";
import type { VfxContext } from "../../core/VfxContext";
import { getPoisonParticles, type PoisonParticles } from "../../radiation/poisonParticles";
import { getSmokes } from "../bodySmoke";
import type { GoreSprites } from "../goreSprites";
import type { Victim } from "./Victim";
/** Compared to a burning tank. */
const FIRE_SIZE = 0.25;
const SCORCHED = 125;
/** The same for what is left of somebody whom radiation has dissolved, and how much of him drips off per second meanwhile. */
const CORRODED = 74;
const DRIPS = 18;
/** Share of it that glows. The rest is what he was made of. */
const GLOWING = 0.35;
const spot = { x: 0, y: 0, z: 0 };
/** Fire, smoke, sparks and fumes on somebody who dies. */
export class BodyFx {
    private flame: ParticleType;
    private smoke: ParticleType;
    private readonly poison: PoisonParticles;
    constructor(private ctx: VfxContext, sprites: GoreSprites) {
        this.smoke = getSmokes(ctx).strand;
        this.poison = getPoisonParticles(ctx);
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
        if (victim.rotting && victim.rot < 1) {
            victim.rot = Math.min(1, victim.rot + victim.rotting * dt);
            this.drip(victim, this.ctx.random.round(DRIPS * dt));
            this.fume(victim, this.ctx.random.chance(5 * dt) ? 1 : 0);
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
    /** What he was made of has gone into the ground. */
    corrode({ x, y, z }: Victim): void {
        this.ctx.terrain.scorch(x, z, CORRODED, 0.6);
        this.ctx.signals.corrode.emit({ x, y, z, strength: 0.7 });
    }
    /** Light on the ground around him. */
    shine({ x, y, z }: Victim, seconds: number, color: "electric" | "acid" = "electric"): void {
        this.ctx.kit.flash(x, y, z, 230, color, seconds, 0.9);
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
    /** Fumes of what eats him. */
    fume(victim: Victim, count: number = 1): void {
        const { particles, random } = this.ctx;
        for (let i = 0; i < count; i++) {
            const [x, y, z] = this.somewhereOn(victim, 90);
            particles.spawn(this.poison.breath, x, y, z, random.spread(18), random.range(12, 45), random.spread(18), random.range(0.45, 0.8));
        }
    }
    /** It runs off him and glows on where it has dripped. */
    drip(victim: Victim, count: number = 1): void {
        const { particles, random, amount } = this.ctx;
        for (let i = amount(count * victim.detail); i > 0; i--) {
            const [x, y, z] = this.somewhereOn(victim, 100);
            particles.spawn(random.chance(GLOWING) ? this.poison.drip : this.poison.slime, x, y, z, random.spread(22), random.range(-20, 30), random.spread(22), random.range(0.45, 0.85));
        }
    }
    /** He bursts, and it is not blood. */
    splashSlime(victim: Victim, count: number): void {
        const { kit, palette, amount } = this.ctx;
        kit.burst(kit.droplet, amount(count * victim.detail), victim.x, victim.y + 70, victim.z, 260, 420, 1, palette.row("acid-slime"));
        this.drip(victim, count);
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
