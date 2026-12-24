import { TheaterType } from "@/engine/TheaterType";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { Surface } from "../../core/GroundModel";
import type { VfxContext, VfxFrame } from "../../core/VfxContext";
import type { Blast } from "../../core/VfxSignals";
import type { Point } from "../Facade";
import type { GroundDust } from "../GroundDust";
import type { LifeStage } from "../LifeStage";
import type { LifeTypes } from "../LifeTypes";
import type { LifeObject } from "../matchTypes";
import type { Pictures } from "../Pictures";
import type { Schedule } from "../Schedule";
import { Butterflies } from "./Butterflies";
import { Flocks } from "./Flocks";
import { readMood, type Mood } from "./Mood";
import { OreGlitter } from "./OreGlitter";
import { Scout } from "./Scout";
import { Trees } from "./Trees";
import { Tumbleweeds } from "./Tumbleweeds";
const MOOD_SECONDS = 0.5;
const DUSK = 0.5;
/** Per second and screen. */
const FIREFLY_SEARCHES = 5;
const FISH_SEARCHES = 2.2;
const JUMP_CHANCE = 0.22;
const TILE = 256;
/** Pixels outside of the screen up to which an explosion matters. */
const EARSHOT = 260;
const point: Point = { x: 0, y: 0, z: 0 };
/** Plants and animals. A quiet background: small, rare, never on the way of a unit, and gone when it gets loud. */
export class Nature {
    readonly scout: Scout;
    readonly trees: Trees;
    readonly flocks: Flocks;
    readonly butterflies: Butterflies;
    readonly tumbleweeds: Tumbleweeds;
    /** Units on the screen that animals are afraid of. The match sets it. */
    units: Iterable<LifeObject> = [];
    private ore: OreGlitter;
    private mood: Mood;
    private moodClock = 0;
    private rest = 0;
    private theater: TheaterType;
    constructor(private ctx: VfxContext, private types: LifeTypes, stage: LifeStage, pictures: Pictures, dust: GroundDust, schedule: Schedule) {
        this.theater = ctx.source.theater;
        this.scout = new Scout(ctx);
        this.trees = new Trees(ctx, types, pictures, this.scout, schedule);
        this.ore = new OreGlitter(ctx, types, this.scout);
        this.flocks = new Flocks(ctx, stage, types.sprites, this.scout);
        this.butterflies = new Butterflies(ctx, stage, types.sprites, this.scout);
        this.tumbleweeds = new Tumbleweeds(ctx, stage, types.sprites, this.scout, dust);
        this.mood = readMood(ctx, 0, 0);
    }
    update({ dt }: VfxFrame): void {
        if (this.ctx.quality.tier <= EffectsQuality.Minimal) {
            this.flocks.clear();
            this.butterflies.clear();
            this.tumbleweeds.clear();
            return;
        }
        if (dt > 0) {
            this.live(dt);
        }
        this.flocks.draw(dt);
        this.butterflies.draw();
        this.tumbleweeds.draw();
    }
    /** Something blew up: trees shake, animals flee. */
    startle(blast: Blast): void {
        const { x, y, z, power } = blast;
        if (this.ctx.quality.tier <= EffectsQuality.Minimal || !this.ctx.view.contains(x, y, z, EARSHOT)) {
            return;
        }
        this.trees.shake(blast);
        this.frighten(x, z, TILE * Math.min(18, 5 + power * 3));
        this.tumbleweeds.push(x, z, TILE * (1 + power), 500);
    }
    /** Animals flee from a place. */
    frighten(x: number, z: number, radius: number): void {
        this.flocks.frighten(x, z, radius);
        this.butterflies.frighten(x, z, radius * 0.6);
    }
    private live(dt: number): void {
        const { ctx, mood } = this;
        this.moodClock -= dt;
        if (this.moodClock <= 0) {
            this.moodClock = MOOD_SECONDS;
            this.scout.find(ctx.view.centerX, ctx.view.centerY, point);
            this.mood = readMood(ctx, point.x, point.z);
        }
        this.ore.update(dt, mood);
        // Nothing lives on the moon.
        if (this.theater === TheaterType.Lunar) {
            return;
        }
        this.trees.update(dt, mood);
        this.flocks.update(dt, mood, this.units);
        if (this.theater === TheaterType.Desert) {
            this.tumbleweeds.update(dt);
        }
        else if (this.theater !== TheaterType.Snow) {
            this.butterflies.update(dt, mood);
            this.glow(dt);
        }
        this.stirWater(dt);
    }
    /** Fireflies light up over the grass on a calm night. */
    private glow(dt: number): void {
        const { random, ground, particles } = this.ctx;
        const { gloom, isCalm } = this.mood;
        if (gloom > DUSK && isCalm && random.chance(FIREFLY_SEARCHES * dt) && this.scout.pick(point) &&
            ground.surfaceAt(point.x, point.z) === Surface.Grass && !ground.hasRoof(point.x, point.z)) {
            for (let i = this.ctx.amount(random.int(1, 4)); i > 0; i--) {
                particles.spawn(this.types.firefly, point.x + random.spread(160), point.y + random.range(30, 120), point.z + random.spread(160));
            }
        }
    }
    /** Fish draw rings on open water, and once in a while one of them jumps. */
    private stirWater(dt: number): void {
        this.rest += FISH_SEARCHES * dt;
        if (this.rest < 1) {
            return;
        }
        this.rest = 0;
        const { random, particles, kit, ground } = this.ctx;
        if (!this.ctx.amount(1) || !this.scout.pick(point) || !ground.isWater(point.x, point.z) || this.isNearShore(point.x, point.z)) {
            return;
        }
        const { x, y, z } = point;
        particles.spawn(kit.ripple, x, y, z);
        if (random.chance(JUMP_CHANCE)) {
            const way = random.spread(120);
            particles.spawn(this.types.fish, x, y + 2, z, way, 340, -way);
        }
    }
    private isNearShore(x: number, z: number): boolean {
        const { ground } = this.ctx;
        return !ground.isWater(x + 200, z) || !ground.isWater(x - 200, z) || !ground.isWater(x, z + 200) || !ground.isWater(x, z - 200);
    }
}
