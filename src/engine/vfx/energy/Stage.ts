import { BatchMode, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import { NEUTRAL_TINT } from "../core/LightGrid";
import { Shine } from "../core/cloudShader";
import { GroundRule, ParticleType } from "../core/ParticlePool";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext, VfxFrame } from "../core/VfxContext";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { defineEnergySprites, type EnergySprites } from "./energySprites";
import { createPuffMaterial } from "./PixelPuffs";
import { getStrokeMaterial, PixelStrokes } from "./PixelStrokes";
import { createPrimer } from "./shaderPrimer";
import { Beams } from "../beams/Beams";
import { STROKE_ORDER } from "./StrokeFx";
import type { Point } from "./ScreenLine";
/** Something that lives for a while and is drawn anew in every frame. */
export interface Act {
    /** Moves on by `dt` seconds and draws itself. Returns false when it is over. */
    play(stage: Stage, dt: number): boolean;
}
const MAX_ACTS = 64;
const FRONT_CAPACITY = 2400;
const FLOOR_CAPACITY = 900;
const SPRITE_CAPACITY = 128;
const TICKS_PER_SECOND = 15;
/** World units around a drop of acid that it burns black. */
const EATEN = 15;
/** Particles that only this module needs. */
interface EnergyParticles {
    spark: ParticleType;
    /** Molten metal: heavier, stays red longer. */
    melt: ParticleType;
    /** Charged dust that hangs in the air for a moment. */
    mote: ParticleType;
    glint: ParticleType;
    /** What a ray of radiation spits out: it eats into the ground where it falls. */
    acid: ParticleType;
    fume: ParticleType;
    /** Strands of steam or thin smoke. */
    vapor: ParticleType;
}
/** What the parts of the energy module draw with. */
export class Stage {
    /** Lines in front of units and buildings. */
    readonly front = new PixelStrokes(FRONT_CAPACITY, STROKE_ORDER);
    /** Lines on the ground, units stand on top of them. */
    readonly floor = new PixelStrokes(FLOOR_CAPACITY, -0.4, true);
    /** Light in the air of the 3D view, where flat lines do not belong. */
    readonly beams: Beams;
    readonly sprites: EnergySprites;
    readonly kinds: EnergyParticles;
    /** Match time in ticks, stands still while the match is paused. */
    ticks = 0;
    /** Changes 15 times a second: electricity jumps to a new shape with it. */
    beat = 0;
    /** Nothing may be shown in the shroud. */
    isRevealed: (x: number, z: number) => boolean = () => true;
    private solid: SpriteBatch;
    private glow: SpriteBatch;
    /** The effects of projectiles and damaged units use the same shaders. */
    private puffMaterial = createPuffMaterial();
    private primers = [getStrokeMaterial(false), this.puffMaterial].map(createPrimer);
    private acts: Act[] = [];
    /** Ticks of the match per second of the effects. */
    private pace = 2 * TICKS_PER_SECOND;
    constructor(readonly ctx: VfxContext) {
        this.sprites = defineEnergySprites(ctx.sprites);
        this.kinds = createParticles(ctx, this.sprites);
        this.solid = new SpriteBatch(SPRITE_CAPACITY, ctx.sprites, ctx.palette, BatchMode.Solid, 4);
        this.glow = new SpriteBatch(SPRITE_CAPACITY, ctx.sprites, ctx.palette, BatchMode.Glow, 8);
        this.beams = new Beams(ctx);
        ctx.root.add(this.front.mesh, this.floor.mesh, this.solid.mesh, this.glow.mesh, ...this.primers);
        this.setQuality(ctx.quality);
    }
    get size(): number {
        return this.acts.length;
    }
    /** 0.3 on the weakest devices to 1. */
    get detail(): number {
        return Math.min(1, 0.1 + this.ctx.quality.tier * 0.225);
    }
    setQuality(profile: QualityProfile): void {
        const share = Math.min(1, profile.tier / EffectsQuality.High);
        this.front.limit = Math.round(FRONT_CAPACITY * share);
        this.floor.limit = Math.round(FLOOR_CAPACITY * share);
        this.beams.onQualityChange();
    }
    /** How long a number of ticks of the match lasts for effects. */
    secondsOf(ticks: number): number {
        return ticks / this.pace;
    }
    /** The oldest act makes room when there are too many. */
    add(act: Act): void {
        if (this.acts.length >= MAX_ACTS) {
            this.acts.shift();
        }
        this.acts.push(act);
    }
    begin({ dt, time, realDt }: VfxFrame): void {
        const ticks = dt > 0 ? realDt * TICKS_PER_SECOND * this.ctx.source.speed.value : 0;
        this.ticks += ticks;
        if (ticks) {
            this.pace = Math.min(90, Math.max(5, ticks / dt));
        }
        this.beat = Math.floor(time * TICKS_PER_SECOND);
        for (const batch of [this.front, this.floor, this.solid, this.glow]) {
            batch.begin();
        }
        this.beams.begin(time);
    }
    play(dt: number): void {
        let kept = 0;
        for (let i = 0; i < this.acts.length; i++) {
            const act = this.acts[i];
            if (act.play(this, dt)) {
                this.acts[kept++] = act;
            }
        }
        this.acts.length = kept;
        this.beams.play(dt);
    }
    end(): void {
        this.beams.end();
        for (const batch of [this.front, this.floor, this.solid, this.glow]) {
            batch.end();
        }
    }
    /** Shows an image for this frame only. */
    image(sprite: SpriteRef, image: number, palette: number, { x, y, z }: Point, size: number, coverage: number, nearer: number,
        glow: boolean = false, lit: boolean = false, flags: number = SpriteFlag.None): void {
        (glow ? this.glow : this.solid).add(sprite, image, palette, x, y, z, size, 0, coverage,
            lit ? this.ctx.light.tintAt(x, z) : NEUTRAL_TINT, nearer, flags);
    }
    dispose(): void {
        this.acts.length = 0;
        this.beams.dispose();
        for (const batch of [this.front, this.floor, this.solid, this.glow]) {
            batch.mesh.removeFromParent();
            batch.dispose();
        }
        for (const primer of this.primers) {
            primer.removeFromParent();
            primer.geometry.dispose();
        }
        this.puffMaterial.dispose();
    }
}
function createParticles({ kit, palette, particles, random, terrain }: VfxContext, sprites: EnergySprites): EnergyParticles {
    const row = (name: string) => palette.row(name);
    const { spark, dot, wisp } = kit.sprites;
    // It goes on glowing in its hole for a while.
    const hole = new ParticleType({
        sprite: dot, palettes: [row("acid")], life: [0.8, 2], lit: false, coverage: [1, 0.9, 0.5, 0.8, 0.3, 0.5, 0], nearer: 4, priority: 0, shine: Shine.Trace,
    });
    const fume = new ParticleType({
        sprite: wisp, palettes: [row("acid-fume")], life: [0.5, 1.3], drag: 2, gravity: -60, wind: 0.7, jitter: 40, coverage: [0.2, 0.8, 0.5, 0], priority: 0,
    });
    return {
        spark: new ParticleType({
            sprite: spark, palettes: [row("electric")], life: [0.18, 0.5], lit: false, streak: true, gravity: 900, drag: 1.4,
            ground: GroundRule.Bounce, bounce: 0.5, nearer: 8,
        }),
        melt: new ParticleType({
            sprite: spark, palettes: [row("fire"), row("fire"), row("ember")], life: [0.35, 0.8], lit: false, streak: true,
            gravity: 1300, drag: 0.6, ground: GroundRule.Bounce, bounce: 0.35, nearer: 8,
        }),
        mote: new ParticleType({
            sprite: dot, palettes: [row("electric")], life: [0.3, 0.9], lit: false, drag: 3, gravity: -20, jitter: 500, wind: 0.5,
            nearer: 8, priority: 0,
        }),
        glint: new ParticleType({
            sprite: sprites.glint, palettes: [row("electric")], life: [0.18, 0.4], lit: false, nearer: 10, drag: 2, shine: Shine.Star,
        }),
        fume,
        acid: new ParticleType({
            sprite: dot, palettes: [row("acid")], life: [0.9, 1.6], lit: false, gravity: 900, drag: 0.4, ground: GroundRule.Die, nearer: 8, priority: 0, shine: Shine.Trace,
            onGround: (x, y, z) => {
                particles.spawn(hole, x, y + 2, z, 0, 0, 0, random.range(1, 2.2));
                particles.spawn(fume, x, y + 4, z, random.spread(15), random.range(20, 70), random.spread(15), random.range(0.6, 1.1));
                terrain.scorch(x, z, EATEN, 0.3);
            },
        }),
        vapor: new ParticleType({
            sprite: sprites.plume, palettes: [row("steam")], life: [0.7, 1.4], coverage: [0.9, 0.8, 0.65, 0.4], gravity: -45, drag: 1.8,
            wind: 0.8, jitter: 40, priority: 0,
        }),
    };
}
