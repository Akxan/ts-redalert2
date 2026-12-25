import { BodyType } from "../core/BodyPool";
import { CloudKind, Shine } from "../core/cloudShader";
import { Surface } from "../core/GroundModel";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import { BatchMode, SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { RAMPS } from "../core/VfxPalette";
import { defineLifeSprites, LeafKind, type LifeSprites } from "./lifeSprites";
import { defineTornSmoke } from "./tornSmoke";
/** Trees are drawn on the front edges of their tile, half of what falls from the crown is in front of that. */
const CROWN_DEPTH = 12;
/** Share of the wind that moves a leaf on water. */
const DRIFT = 0.12;
/** Everything of this module that is thrown and then left to the wind and to gravity. */
export class LifeTypes {
    readonly sprites: LifeSprites;
    /** Falls from the torch to the ground and jumps there, or hisses in a puddle. */
    readonly weldSpark: ParticleType;
    readonly chimneySmoke: ParticleType;
    readonly chimneySteam: ParticleType;
    /** What is left of them a little above the chimney. */
    readonly thinSmoke: ParticleType;
    readonly thinSteam: ParticleType;
    /** Both of them in a gale. */
    readonly tornSmoke: ParticleType;
    readonly tornSteam: ParticleType;
    /** Out of the wide opening of a cooling tower. */
    readonly towerSteam: ParticleType;
    /** Dust that rolls over the ground. */
    readonly haze: ParticleType;
    /** Pressed out of a valve or a door. */
    readonly steamJet: ParticleType;
    /** Electric arcs from short to long, along their flight direction. */
    readonly arcs: readonly ParticleType[];
    /** Strips of the colour wave, as wide as `STRIP_WIDTHS`. They live for a second, the wave shortens that. */
    readonly strips: readonly ParticleType[];
    /** Slams shut, is barred and stays for a moment. */
    readonly shutter: ParticleType;
    readonly slam: ParticleType;
    /** One type for each `LeafKind`. */
    readonly leaves: readonly ParticleType[];
    readonly snowLump: ParticleType;
    readonly glint: ParticleType;
    /** Rises instead of falling, for good news. */
    readonly goldSpark: ParticleType;
    readonly coin: ParticleType;
    readonly firefly: ParticleType;
    readonly fish: ParticleType;
    /** A small ring on the ground around a man or a pole. */
    readonly ring: ParticleType;
    readonly crate: BodyType;
    readonly plank: BodyType;
    constructor(ctx: VfxContext) {
        const { kit, palette, particles, sprites: bank } = ctx;
        const sprites = (this.sprites = defineLifeSprites(bank));
        const row = (name: string) => palette.row(name);
        const master = row("master");
        // Whiter than the steam of the kit, like the one in the pictures of the game: brown shades would show on snow.
        const vapor = palette.addRamp("vapor", [...RAMPS.steel.slice(2), RAMPS.snow[4]]) ?? row("steam");
        this.weldSpark = new ParticleType({
            sprite: kit.sprites.spark, palettes: [row("fire"), row("fire"), row("ember")], life: [0.5, 1.2], lit: false, streak: true,
            gravity: 900, drag: 0.6, ground: GroundRule.Bounce, bounce: 0.42, nearer: 6,
            onGround: (x, y, z, speed) => {
                const isWet = ctx.ground.isWater(x, z, y) || ctx.ground.poolDepth(x, z, y) > 1;
                if (isWet && speed > 150 && ctx.random.chance(0.4)) {
                    particles.spawn(kit.wisp, x, y + 4, z, 0, 50, 0, 1, row("steam"), 0.6);
                }
            },
        });
        const plume = { drag: 0.6, wind: 0.9, jitter: 60, nearer: 6, priority: 0 as const };
        this.chimneySmoke = new ParticleType({
            ...plume, sprite: sprites.plume, palettes: [row("smoke")], life: [1.8, 3], gravity: -26, coverage: [1, 1, 0.85, 0.6],
        });
        this.chimneySteam = new ParticleType({
            ...plume, sprite: sprites.plume, palettes: [vapor], life: [1.3, 2.3], gravity: -38, coverage: [1, 0.9, 0.7, 0.4],
        });
        const thin = { ...plume, sprite: sprites.plume, coverage: [1, 0.85, 0.6, 0.25] };
        this.thinSmoke = new ParticleType({ ...thin, palettes: [row("smoke")], life: [1.4, 2.4], gravity: -20 });
        this.thinSteam = new ParticleType({ ...thin, palettes: [vapor], life: [1.1, 2], gravity: -26 });
        const torn = { sprite: defineTornSmoke(bank), flags: SpriteFlag.Torn, streak: true, drag: 0.15, gravity: -20, jitter: 320, coverage: [1, 1, 0.8, 0.4], nearer: 6, priority: 0 as const };
        this.tornSmoke = new ParticleType({ ...torn, palettes: [row("smoke")], life: [0.8, 1.6] });
        this.tornSteam = new ParticleType({ ...torn, palettes: [vapor], life: [0.7, 1.3] });
        this.towerSteam = new ParticleType({
            ...plume, sprite: kit.sprites.puff, palettes: [vapor], life: [2, 3.4], gravity: -22, coverage: [0.5, 0.75, 0.6, 0.25],
        });
        this.haze = new ParticleType({
            sprite: sprites.haze, palettes: [row("dust")], life: [0.6, 1.2], drag: 2.6, wind: 0.6, jitter: 30, nearer: 2,
            coverage: [0.8, 0.75, 0.55, 0.25], priority: 0, dust: { radius: 28, thickness: 0.6 },
        });
        this.steamJet = new ParticleType({
            sprite: sprites.plume, palettes: [vapor], life: [0.45, 0.9], gravity: -60, drag: 3.2, wind: 0.6, jitter: 60, nearer: 6,
            coverage: [1, 0.8, 0.5], priority: 0,
        });
        this.arcs = sprites.arcs.map((sprite) => new ParticleType({
            sprite, palettes: [row("electric")], mode: BatchMode.Glow, life: [0.06, 0.11], streak: true, nearer: 10, shine: Shine.Arc,
        }));
        this.strips = sprites.strips.map((sprite) => new ParticleType({
            sprite, palettes: [master], life: [0.95, 1.05], lit: false, coverage: [1, 0.8, 0.5, 0.2], nearer: 10, single: true,
        }));
        this.shutter = new ParticleType({
            sprite: sprites.shutter, palettes: [master], life: [1.3, 1.5], coverage: [1, 1, 1, 1, 0.5], nearer: 4,
        });
        this.slam = new ParticleType({ sprite: sprites.rays, palettes: [row("dust")], life: [0.22, 0.28], nearer: 6, cloud: CloudKind.Shape });
        this.leaves = sprites.leaves.map((sprite, kind) => {
            const isNeedle = kind === LeafKind.Needle;
            const fallen = new ParticleType({
                sprite, palettes: [master], animation: Animation.Still, life: [1.5, 4], coverage: [1, 1, 0.4], nearer: 1, priority: 0,
            });
            return new ParticleType({
                sprite, palettes: [master], animation: Animation.Loop, fps: isNeedle ? 11 : 7, life: [4, 7],
                gravity: isNeedle ? 260 : 120, drag: 2.2, wind: 0.9, jitter: 700, nearer: CROWN_DEPTH, priority: 0,
                ground: GroundRule.Die, onGround: (x, y, z) => {
                    const depth = ctx.ground.poolDepth(x, z, y);
                    // On water a leaf swims and drifts a little.
                    const drift = depth > 1 || ctx.ground.isWater(x, z, y) ? DRIFT : 0;
                    particles.spawn(fallen, x, y + depth, z, ctx.wind.x * drift, 0, ctx.wind.z * drift);
                },
            });
        });
        const powder = new ParticleType({
            sprite: kit.sprites.dot, palettes: [row("snow")], life: [0.35, 0.8], animation: Animation.Still, gravity: 190, drag: 2, wind: 0.9,
            jitter: 160, coverage: [1, 0.8, 0.4], nearer: CROWN_DEPTH, priority: 0,
        });
        this.snowLump = new ParticleType({
            sprite: kit.sprites.chip, palettes: [row("snow")], life: [0.8, 1.6], animation: Animation.Still, gravity: 1000, drag: 0.5,
            ground: GroundRule.Die, nearer: CROWN_DEPTH, priority: 0, trail: { type: powder, perSecond: 26, inherit: 0.3 },
            onGround: (x, y, z) => {
                for (let i = ctx.amount(2); i > 0; i--) {
                    particles.spawn(kit.wisp, x, y + 6, z, ctx.random.spread(110), 45, ctx.random.spread(110), 1, row("snow"));
                }
            },
        });
        this.glint = new ParticleType({
            sprite: sprites.glint, palettes: [row("gold")], life: [0.35, 0.5], lit: false, nearer: 5, priority: 0, shine: Shine.Star,
        });
        this.goldSpark = new ParticleType({
            sprite: kit.sprites.dot, palettes: [row("gold")], life: [0.4, 0.8], lit: false, gravity: -40, drag: 2.2, nearer: 8,
        });
        this.coin = new ParticleType({
            sprite: sprites.coin, palettes: [master], animation: Animation.Loop, fps: 16, life: [0.9, 1.5], lit: false, gravity: 1300,
            ground: GroundRule.Bounce, bounce: 0.5, coverage: [1, 1, 1, 0.4], nearer: 6, single: true,
        });
        this.firefly = new ParticleType({
            sprite: kit.sprites.dot, palettes: [row("toxic")], mode: BatchMode.Glow, life: [3, 6], drag: 2.4, jitter: 260, wind: 0.2, nearer: 5,
            coverage: [0, 1, 0.9, 0, 0, 1, 0.8, 0, 0, 1, 0], priority: 0,
        });
        this.fish = new ParticleType({
            sprite: sprites.fish, palettes: [master], life: [0.62, 0.62], gravity: 1100, ground: GroundRule.Die, nearer: 4, priority: 0, single: true,
            onGround: (x, y, z) => kit.splash(x, y, z, 0.7),
        });
        this.ring = new ParticleType({
            sprite: kit.sprites.ripple, palettes: [row("gold")], life: [0.45, 0.55], lit: false, coverage: [1, 0.9, 0.5], flags: SpriteFlag.Ground, cloud: CloudKind.Shape,
        });
        const wood = {
            palette: master, bounce: 0.3, floats: true, after: "vanish" as const,
            onImpact: ({ x, y, z, speed, surface, contact }: { x: number; y: number; z: number; speed: number; surface: Surface; contact: number }) => {
                if (contact === 1) {
                    ctx.signals.clatter.emit({ x, y, z, speed, material: "wood", surface });
                }
            },
        };
        this.crate = new BodyType({ ...wood, sprite: sprites.crate, radius: 40, weight: 0.9, friction: 0.7, rest: 1.2, models: ["PC_CRATE", "PC_CRATE", "PC_CRATE_BROKEN", "PC_PALLET"] });
        this.plank = new BodyType({ ...wood, sprite: sprites.plank, radius: 18, weight: 0.5, rest: 2, models: ["PC_PLANK_SHORT", "PC_PLANK", { model: "PC_PLANK_SHORT", size: 0.7 }] });
    }
}
