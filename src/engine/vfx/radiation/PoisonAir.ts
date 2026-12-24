import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { getSurfaceY, getWaterDepth } from "../energy/surface";
import { HotAir } from "../exposure/HotAir";
import type { Contamination, PoisonedCell } from "./Contamination";
import type { PoisonParticles } from "./poisonParticles";
/** Places per second that something may rise from: for each cell, and for all of them. */
const PER_CELL = 1.7;
const PER_FIELD = 230;
/** White specks per second for each cell at full level, and for all of them. */
const SPECKS_PER_CELL = 0.32;
const SPECKS_PER_FIELD = 60;
/** World units above the ground that a speck can be at. */
const SPECK_HEIGHT = 300;
/** Level from which on the air itself crackles. */
const CHARGED = 0.5;
/** What is in the air above contaminated land: ash that glows, fumes, discharges, and specks as on a film that radiation has hit. */
export class PoisonAir {
    /** Nothing may be shown in the shroud. */
    isRevealed: (x: number, z: number) => boolean = () => true;
    private readonly hotAir = new HotAir(6.3);
    private due = 0;
    private specksDue = 0;
    constructor(private readonly ctx: VfxContext, private readonly land: Contamination, private readonly types: PoisonParticles) {
        ctx.root.add(this.hotAir.mesh);
    }
    /** @param dt Match seconds @param time Seconds */
    update(dt: number, time: number): void {
        const { ctx, land: { hot, total } } = this, { random } = ctx;
        this.shimmer(time);
        if (!hot.length || !dt) {
            return;
        }
        this.due = Math.min(12, this.due + dt * Math.min(PER_FIELD, hot.length * PER_CELL));
        for (; this.due >= 1; this.due--) {
            this.raise(hot[random.int(0, hot.length - 1)]);
        }
        this.specksDue = Math.min(8, this.specksDue + dt * Math.min(SPECKS_PER_FIELD, total * SPECKS_PER_CELL));
        for (; this.specksDue >= 1; this.specksDue--) {
            this.flash(hot[random.int(0, hot.length - 1)]);
        }
    }
    dispose(): void {
        this.hotAir.mesh.removeFromParent();
        this.hotAir.dispose();
    }
    /** Something leaves the ground somewhere in a cell. */
    private raise(cell: PoisonedCell): void {
        const { ctx, types } = this, { random, view, ground, particles, weather } = ctx, { glow } = cell;
        const x = cell.x + random.spread(128), z = cell.z + random.spread(128);
        if (random.next() > 0.12 + glow || !view.contains(x, 0, z, 400) || ground.hasRoof(x, z) || !ctx.amount(1) || !this.isRevealed(x, z)) {
            return;
        }
        const y = getSurfaceY(ctx, x, z), isWet = getWaterDepth(ctx, x, z, y) > 1, falls = weather.rain + 0.5 * weather.snowfall;
        if (falls > 0.05 && random.chance(0.45 * falls + 0.15)) {
            // Where a drop hits it, it hisses.
            particles.spawn(types.hiss, x, y + 4, z, random.spread(18), random.range(40, 110), random.spread(18), random.range(0.7, 1.3));
            return;
        }
        const dice = random.next();
        if (isWet && dice < 0.5) {
            particles.spawn(types.bubble, x, y, z, 0, 0, 0, random.range(1, 2.4));
        }
        else if (dice < 0.62) {
            particles.spawn(types.mote, x, y + random.range(2, 50), z, random.spread(24), random.range(18, 80), random.spread(24), random.range(0.7, 1.7));
        }
        else if (dice < 0.76) {
            particles.spawn(types.ash, x, y + random.range(4, 90), z, random.spread(30), random.range(5, 50), random.spread(30), random.range(0.7, 1.5));
        }
        else if (dice < 0.86) {
            particles.spawn(types.fume, x, y + 10, z, random.spread(14), random.range(20, 55), random.spread(14), random.range(1, 1.9));
        }
        else if (dice < 0.94 || glow < CHARGED) {
            // A blister has burst.
            for (let i = random.int(2, 5); i > 0; i--) {
                particles.spawn(types.drop, x, y + 3, z, random.spread(75), random.range(90, 230), random.spread(75), random.range(0.7, 1.4));
            }
        }
        else {
            const angle = random.next() * Math.PI * 2;
            particles.spawnAimed(types.arc, x, y + random.range(8, 60), z, Math.cos(angle), random.spread(0.7), Math.sin(angle), 0, 0, 0, random.range(0.6, 1.5));
        }
    }
    /** One white speck, as particles leave them on a film. It belongs to its place, not to the picture. */
    private flash(cell: PoisonedCell): void {
        const { ctx } = this, { random, view, particles, ground } = ctx, x = cell.x + random.spread(128), z = cell.z + random.spread(128);
        if (random.next() < cell.glow && view.contains(x, 0, z, 400) && ctx.amount(1) && this.isRevealed(x, z)) {
            particles.spawn(this.types.speck, x, ground.groundY(x, z) + random.next() * random.next() * SPECK_HEIGHT, z, 0, 0, 0, random.range(0.5, 1.7));
        }
    }
    /** The air above the worst places wavers. */
    private shimmer(time: number): void {
        const { hotAir, land: { hot }, ctx: { quality, view, ground } } = this;
        hotAir.isOn = viewFrame.isSolid && quality.tier >= EffectsQuality.High && quality.postProcess;
        hotAir.begin();
        if (hotAir.isOn) {
            for (const { isVent, glow, x, z } of hot) {
                if (isVent && glow > 0.4 && view.contains(x, 0, z, 400)) {
                    hotAir.add(x, ground.groundY(x, z) + 20, z, 0.9 * glow);
                }
            }
        }
        hotAir.end(time);
    }
}
