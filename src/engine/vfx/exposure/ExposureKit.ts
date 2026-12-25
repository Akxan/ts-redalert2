import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import { BodyType } from "../core/BodyPool";
import { NEUTRAL_TINT } from "../core/LightGrid";
import { CloudKind, Shine } from "../core/cloudShader";
import type { LampSink } from "../core/LampLight";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import { BatchMode, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
import { RAMPS } from "../core/VfxPalette";
import { HELMET_MODELS } from "../gore/goreSprites";
import { FallenCanopies } from "./air/FallenCanopies";
import type { Elements } from "./Elements";
import { defineExposureSprites, type ExposureSprites } from "./exposureSprites";
import { HotAir } from "./HotAir";
import { addUniformRow } from "./people/uniforms";
const OVERLAYS = 2200;
const LIGHTS = 320;
/** Share of the overlays that a level of quality may use. */
const ROOM: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 0.1, [EffectsQuality.Medium]: 0.45, [EffectsQuality.High]: 0.8, [EffectsQuality.Ultra]: 1,
};
/** Earth and grey of the same brightness side by side make a dull brown. */
const DUST = [RAMPS.smoke[3], RAMPS.earth[3], RAMPS.smoke[4], RAMPS.smoke[4], RAMPS.earth[4], RAMPS.smoke[5], RAMPS.smoke[5], RAMPS.smoke[6]];
/** Clouds of a few pixels fall apart in lumps, the usual dither pattern would show on them as a chequer. */
const TORN = SpriteFlag.Torn;
/** Colour of a headlight in the 3D view. */
const LAMP_COLOR = 0xffe2b0;
/** Drops that hit the ground leave a ring only now and then. */
const RING_CHANCE = 0.3;
/** Tools of everything that shows weather on units: pictures, particles and what is drawn on top of a unit. */
export class ExposureKit {
    readonly sprites: ExposureSprites;
    /** Drawn anew every frame: arms, cloth, water on armour, icicles. */
    readonly overlay: SpriteBatch;
    readonly lights: SpriteBatch;
    readonly hotAir = new HotAir(6.2);
    /** Parachutes of those who have landed, in the 3D view. */
    readonly canopies: FallenCanopies;
    readonly rows: { master: number; uniform: number; water: number; snow: number; steam: number; dust: number; sand: number; gold: number };
    /** Drops from an edge, and a spray that is torn along. */
    readonly drip: ParticleType;
    readonly spray: ParticleType;
    readonly crown: ParticleType;
    /** A wave that breaks over something. */
    readonly surge: ParticleType;
    /** White water that runs over a deck, in the 3D view. */
    readonly wash: ParticleType;
    /** Hail that jumps off something hard. */
    readonly pellet: ParticleType;
    /** The same in the 3D view, round and only a few centimetres large. */
    readonly icePea: ParticleType;
    readonly clink: ParticleType;
    readonly shard: ParticleType;
    readonly lump: ParticleType;
    readonly powder: ParticleType;
    readonly breath: ParticleType;
    readonly exhaust: ParticleType;
    readonly hiss: ParticleType;
    /** Dust that comes off a hull. */
    readonly grit: ParticleType;
    readonly litFlake: ParticleType;
    /** The same in the 3D view: a drop or a flake that lights up for a moment. */
    readonly glimmer: ParticleType;
    readonly helmet?: BodyType;
    /** Headlights of the 3D view in this frame. */
    private readonly lamps: { x: number; y: number; z: number; reach: number; strength: number }[] = [];
    constructor(readonly ctx: VfxContext, readonly elements: Elements) {
        const { sprites: bank, palette, kit, root, particles, random } = ctx;
        this.canopies = new FallenCanopies(ctx);
        const sprites = (this.sprites = defineExposureSprites(bank));
        this.overlay = new SpriteBatch(OVERLAYS, bank, palette, BatchMode.Solid, 3.1);
        this.lights = new SpriteBatch(LIGHTS, bank, palette, BatchMode.Light, 6.1);
        root.add(this.overlay.mesh, this.lights.mesh, this.hotAir.mesh);
        const rows = (this.rows = {
            master: palette.row("master"), uniform: addUniformRow(palette), water: palette.row("water"), snow: palette.row("snow"),
            steam: palette.row("steam"), dust: palette.addRamp("exposure-dust", DUST) ?? palette.row("smoke"), sand: palette.row("sand"), gold: palette.row("gold"),
        });
        this.drip = new ParticleType({
            sprite: sprites.bead, palettes: [rows.water], life: [0.5, 0.9], gravity: 1100, wind: 0.12, ground: GroundRule.Die, nearer: 2, priority: 0, single: true, shine: Shine.Crown,
            onGround: (x, y, z) => {
                if (random.chance(RING_CHANCE)) {
                    particles.spawn(this.crown, x, y, z);
                }
            },
        });
        this.spray = new ParticleType({
            sprite: kit.sprites.dot, palettes: [rows.water], life: [0.35, 0.8], gravity: 700, drag: 0.8, wind: 0.45, ground: GroundRule.Die, nearer: 3,
        });
        this.crown = new ParticleType({ sprite: sprites.crown, palettes: [rows.water], life: [0.09, 0.15], nearer: 2, priority: 0, shine: Shine.Crown });
        this.wash = new ParticleType({
            sprite: sprites.foam, palettes: [rows.water], life: [0.6, 1.1], drag: 0.9, coverage: [0.9, 0.7, 0.3], flags: SpriteFlag.Ground, nearer: 4, priority: 0, cloud: CloudKind.Foam,
        });
        this.surge = new ParticleType({ sprite: sprites.surge, palettes: [rows.water], life: [0.55, 0.8], drag: 1.2, wind: 0.2, nearer: 6 });
        this.pellet = new ParticleType({
            sprite: sprites.pellet, palettes: [rows.master], life: [0.5, 1.3], animation: Animation.Still, gravity: 1500, wind: 0.08,
            ground: GroundRule.Bounce, bounce: 0.4, coverage: [1, 1, 1, 0.3], nearer: 2,
        });
        this.icePea = new ParticleType({
            sprite: kit.sprites.dot, palettes: [rows.snow], life: [0.6, 1.4], gravity: 1500, wind: 0.05,
            ground: GroundRule.Bounce, bounce: 0.4, coverage: [1, 1, 1, 0], nearer: 2, priority: 0, single: true,
        });
        this.clink = new ParticleType({ sprite: sprites.glint, palettes: [rows.master], life: [0.07, 0.12], lit: false, nearer: 4, priority: 0 });
        this.shard = new ParticleType({
            sprite: sprites.shard, palettes: [rows.master], life: [0.5, 1.1], animation: Animation.Still, gravity: 1500, wind: 0.05,
            ground: GroundRule.Bounce, bounce: 0.3, turned: true, spin: 16, coverage: [1, 1, 1, 0.3], nearer: 2,
        });
        this.lump = new ParticleType({
            sprite: sprites.lump, palettes: [rows.snow], life: [0.5, 0.9], animation: Animation.Still, gravity: 1000, drag: 0.6, wind: 0.18,
            ground: GroundRule.Die, nearer: 3, onGround: (x, y, z) => particles.spawn(this.powder, x, y + 2, z, 0, 14, 0),
        });
        this.powder = new ParticleType({
            sprite: sprites.puff, palettes: [rows.snow], life: [0.3, 0.7], drag: 2.5, wind: 0.65, gravity: 40, coverage: [0.9, 0.5],
            flags: TORN, nearer: 3, priority: 0,
        });
        this.breath = new ParticleType({
            sprite: sprites.breath, palettes: [rows.snow], life: [0.8, 1.4], drag: 2.4, wind: 0.4, gravity: -32,
            coverage: [1, 0.8, 0.65, 0.45, 0.15], flags: TORN, nearer: 4, priority: 0, cloud: CloudKind.Puff,
        });
        this.exhaust = new ParticleType({
            sprite: sprites.fume, palettes: [rows.snow], life: [0.7, 1.4], drag: 1.8, wind: 0.75, gravity: -50, jitter: 50,
            coverage: [0.85, 0.65, 0.5, 0.35, 0.1], flags: TORN, nearer: 3, priority: 0,
        });
        this.hiss = new ParticleType({
            sprite: sprites.puff, palettes: [rows.steam], life: [0.35, 0.8], drag: 1.6, wind: 0.6, gravity: -150, coverage: [0.9, 0.7, 0.4],
            flags: TORN, nearer: 4, priority: 0,
        });
        this.grit = new ParticleType({
            sprite: sprites.grit, palettes: [rows.dust], life: [0.45, 1], drag: 2.4, wind: 0.7, gravity: 25, jitter: 60,
            coverage: [0.8, 0.6, 0.45, 0.2], flags: TORN, nearer: 4, priority: 0,
        });
        this.litFlake = new ParticleType({
            sprite: sprites.pellet, palettes: [rows.gold], life: [0.25, 0.5], lit: false, animation: Animation.Still, gravity: 60, wind: 0.8, jitter: 500,
            coverage: [0.5, 1, 0.5], nearer: 6, priority: 0,
        });
        this.glimmer = new ParticleType({
            sprite: kit.sprites.dot, palettes: [rows.steam], life: [0.12, 0.3], lit: false, gravity: 380, wind: 0.8, single: true,
            coverage: [0, 0.75, 0], nearer: 6, priority: 0,
        });
        if (bank.has("gore-helmet")) {
            this.helmet = new BodyType({
                sprite: bank.get("gore-helmet"), palette: rows.master, radius: 8, weight: 0.3, bounce: 0.55, friction: 0.16, drag: 0.15, rest: 6, models: HELMET_MODELS,
            });
        }
        this.applyQuality();
        ctx.lamps?.add(this);
    }
    applyQuality(): void {
        const { tier, postProcess } = this.ctx.quality;
        const share = ROOM[tier];
        this.hotAir.isOn = postProcess && !this.elements.steady;
        this.overlay.limit = Math.round(OVERLAYS * share);
        this.lights.limit = Math.round(LIGHTS * share);
    }
    /** Units are shown as models, which carry snow, ice and water themselves. */
    get isSolid(): boolean {
        return this.ctx.models.isShown;
    }
    begin(): void {
        this.lamps.length = 0;
        this.overlay.begin();
        this.lights.begin();
        this.hotAir.begin();
    }
    end(): void {
        this.overlay.end();
        this.lights.end();
        this.hotAir.end(this.elements.time);
    }
    dispose(): void {
        this.ctx.lamps?.delete(this);
        for (const batch of [this.overlay, this.lights, this.hotAir]) {
            batch.mesh.removeFromParent();
            batch.dispose();
        }
    }
    /** Lights up what is around a place in this frame, in the 3D view. @param reach World units */
    lamp(x: number, y: number, z: number, reach: number, strength: number): void {
        this.lamps.push({ x, y, z, reach, strength });
    }
    /** Hands them over, see `LampBatches`. */
    light(sink: LampSink): void {
        for (const { x, y, z, reach, strength } of this.lamps) {
            sink.add(x, y, z, reach, LAMP_COLOR, strength);
        }
    }
    /** Draws something that belongs to the picture of a unit, see `draw`. A model has all of that on itself, there nothing is glued on. */
    stick(...args: Parameters<ExposureKit["draw"]>): void {
        if (!this.isSolid) {
            this.draw(...args);
        }
    }
    /** Draws one picture on top of a unit in this frame. `turn` in radians clockwise on the screen. */
    draw(sprite: SpriteRef, image: number, row: number, x: number, y: number, z: number, turn: number = 0, flip: boolean = false,
        coverage: number = 1, nearer: number = 2): void {
        this.overlay.add(sprite, image, row, x, y, z, 1, turn, coverage, this.ctx.light.tintAt(x, z), nearer,
            flip ? SpriteFlag.FlipX : SpriteFlag.None);
    }
    /**
     * Brightens what is behind it.
     * @param nearer Pixels towards the viewer
     */
    shine(sprite: SpriteRef, image: number, row: number, x: number, y: number, z: number, turn: number, strength: number, nearer: number,
        flags: SpriteFlag = SpriteFlag.None): void {
        this.lights.add(sprite, image, row, x, y, z, 1, turn, strength, NEUTRAL_TINT, nearer, flags);
    }
}
