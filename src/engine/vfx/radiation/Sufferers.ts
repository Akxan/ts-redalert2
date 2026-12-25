import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { SceneScan } from "../core/SceneScan";
import type { VfxContext } from "../core/VfxContext";
import { landPoison } from "../terrain/paint/LandPoison";
import type { PoisonParticles } from "./poisonParticles";
/** Seconds between two looks for somebody who has come into it. */
const LOOK_SECONDS = 0.2;
/** Seconds in which the strongest poison covers somebody, and those until it has left him again: what lies on a hull has to drip off. */
const SOAKING = 1.6;
const SKIN_SECONDS = 7;
const HULL_SECONDS = 15;
/** Times faster in heavy rain, and in water. */
const RINSED = 4;
/** Share of it that gets to somebody in a suit. */
const PROTECTED = 0.45;
/** World units above the ground from which on nothing of it reaches somebody. */
const REACH = 170;
/** What one of them sheds per second, and all of them together. */
const PER_PERSON = 3.2;
const PER_HULL = 6;
const MOST = 70;
/** Level from which on a hull crackles. */
const CHARGED = 0.22;
/** World units from the middle of a hull to its sides, and its height. */
const HULL = 82;
const HULL_HEIGHT = 95;
const PERSON = 13;
const PERSON_HEIGHT = 92;
/** By unit of the match. */
const marks = new WeakMap<object, number>();
/** How much of the poison is on a unit of the match, 0 to 1. */
export function taintOf(unit: object): number {
    return marks.get(unit) ?? 0;
}
/** What a level of the poison leaves on a unit in the end. */
function goalOf(unit: any, level: number): number {
    return level > 0 ? Math.min(1, 0.3 + 0.9 * level) * (unit.rules?.immuneToRadiation ? PROTECTED : 1) : 0;
}
/** Units in radiation: it shines through their skin or lies on their hull, drips off them, and crackles on what is of steel. */
export class Sufferers {
    private readonly units = new Set<any>();
    /** Everybody whom the last look found on the screen, and room for those of the next one. */
    private known = new Set<any>();
    private met = new Set<any>();
    /** There was a look since it began to glow. */
    private isWatching = false;
    private look = 0;
    /** What all of them would like to shed per second. */
    private wanted = 0;
    constructor(private readonly ctx: VfxContext, private readonly types: PoisonParticles) { }
    /** @param dt Match seconds @param isHot Is there any radiation at all? */
    update(dt: number, scan: SceneScan, isHot: boolean): void {
        const { units, ctx: { quality, view } } = this;
        this.look += dt;
        this.isWatching &&= isHot;
        if (isHot && this.look > LOOK_SECONDS) {
            const { known, met } = this;
            this.look = 0;
            met.clear();
            this.find(scan.infantry);
            this.find(scan.vehicles);
            this.known = met;
            this.met = known;
            this.isWatching = true;
        }
        if (!units.size || !dt) {
            return;
        }
        // All of them get their share if there are more than one can show.
        const share = Math.min(1, MOST / (this.wanted || 1)) * dt;
        this.wanted = 0;
        for (const unit of units) {
            const taint = this.soak(unit, dt);
            if (taint <= 0) {
                units.delete(unit);
                marks.delete(unit);
                continue;
            }
            marks.set(unit, taint);
            if (!unit.isSpawned || quality.tier === EffectsQuality.Minimal || unit.cloakableTrait?.isCloaked()) {
                continue;
            }
            const { x, y, z } = unit.position.worldPosition;
            if (view.contains(x, y, z, 100)) {
                const rate = taint * (unit.isInfantry() ? PER_PERSON : PER_HULL);
                this.wanted += rate;
                this.shed(unit, x, y, z, rate * share);
            }
        }
    }
    clear(): void {
        this.units.forEach((unit) => marks.delete(unit));
        this.units.clear();
        this.known.clear();
        this.met.clear();
        this.isWatching = false;
    }
    private find(units: readonly any[]): void {
        for (const unit of units) {
            this.met.add(unit);
            if (this.units.has(unit)) {
                continue;
            }
            const level = this.levelAt(unit);
            if (level > 0) {
                this.units.add(unit);
                if (this.isWatching && !this.known.has(unit)) {
                    // The picture has just come to him, and he has been standing there for a while.
                    marks.set(unit, goalOf(unit, level));
                }
            }
        }
    }
    /** Strength of the poison where he is. High above the ground there is none. */
    private levelAt(unit: any): number {
        const { x, y, z } = unit.position.worldPosition;
        return y - this.ctx.ground.floorY(x, z, y) < REACH ? landPoison.glowAt(x, z) : 0;
    }
    /** @returns How much of it is on him now */
    private soak(unit: any, dt: number): number {
        const { ctx: { ground, weather } } = this, taint = taintOf(unit);
        let level = 0, water = weather.rain;
        if (unit.isSpawned) {
            const { x, y, z } = unit.position.worldPosition;
            level = this.levelAt(unit);
            water = ground.isWater(x, z, y) ? 1 : water;
        }
        const goal = goalOf(unit, level);
        if (taint < goal) {
            return Math.min(goal, taint + dt * (0.15 + level) / SOAKING);
        }
        return Math.max(goal, taint - dt / (unit.isInfantry() ? SKIN_SECONDS : HULL_SECONDS) * (1 + RINSED * water));
    }
    /** @param count How much of it leaves him in this frame */
    private shed(unit: any, x: number, y: number, z: number, count: number): void {
        const { ctx: { random, particles, kit, palette, amount }, types } = this, isPerson = unit.isInfantry();
        const wide = isPerson ? PERSON : HULL, high = isPerson ? PERSON_HEIGHT : HULL_HEIGHT;
        for (let left = random.round(count); left > 0; left--) {
            if (!amount(1)) {
                continue;
            }
            const angle = random.next() * Math.PI * 2, outX = Math.cos(angle), outZ = Math.sin(angle), dice = random.next();
            const px = x + outX * wide * random.range(0.6, 1), pz = z + outZ * wide * random.range(0.6, 1), py = y + random.range(0.15, 1) * high;
            if (dice < 0.52) {
                particles.spawn(types.drip, px, py, pz, outX * 12, random.range(-10, 25), outZ * 12, random.range(0.45, 0.8));
            }
            else if (dice < 0.7) {
                particles.spawn(isPerson ? types.breath : types.fume, px, py, pz, outX * 14, random.range(15, 45), outZ * 14, isPerson ? 0.7 : 1);
            }
            else if (isPerson || landPoison.glowAt(x, z) < CHARGED) {
                particles.spawn(types.mote, px, py, pz, random.spread(18), random.range(20, 60), random.spread(18), random.range(0.6, 1.2));
            }
            else if (dice < 0.9) {
                particles.spawnAimed(types.arc, px, py, pz, -outZ, random.spread(0.9), outX, 0, 0, 0, random.range(0.6, 1.3));
            }
            else {
                kit.burst(kit.spark, 3, px, py, pz, 130, 150, 1, palette.row("acid-cold"));
            }
        }
    }
}
