import { Shine } from "../core/cloudShader";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { SpriteRef } from "../core/SpriteBank";
import { BatchMode, SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { defineLifeSprites } from "../life/lifeSprites";
import { defineNatureSprites, type NatureSprites } from "../wreck/sprites/natureSprites";
import { defineRubbleSprites } from "../wreck/sprites/rubbleSprites";
import { defineClothSprites, type ClothSprites } from "./sprites/clothSprites";
import { defineHouseSprites, type HouseSprites } from "./sprites/houseSprites";
import { defineLooseSprites, type LooseSprites } from "./sprites/looseSprites";
import { defineSnowSprites, type SnowSprites } from "./sprites/snowSprites";
import { defineWaterSprites, type WaterSprites } from "./sprites/waterSprites";
import { defineWireSprite } from "./sprites/wireSprites";
/** Speed of a leaf compared to the wind. Everything light is faster than the air, or it would creep over a map of this size. */
const HASTE = 1.35;
/** Size of a glittering drop in the 3D view. As large as in the classic view it would be a star of half a metre. */
const SMALL_GLINT = 0.4;
/** Pictures and particles of this module. */
export class OutdoorsTypes {
    readonly loose: LooseSprites;
    readonly water: WaterSprites;
    readonly snow: SnowSprites;
    readonly house: HouseSprites;
    readonly cloth: ClothSprites;
    readonly wire: SpriteRef;
    readonly nature: NatureSprites;
    /** A leaf that a gust has torn off, by `LeafKind`. It is gone soon and light enough for whole swarms. */
    readonly leaves: readonly ParticleType[];
    /** A drop from an edge or a twig, it leaves a ring. */
    readonly drip: ParticleType;
    /** A hailstone that jumps on a roof. */
    readonly hop: ParticleType;
    /** The same in the 3D view, where it really jumps. */
    readonly hailstone: ParticleType;
    /** Snow that falls down in one piece and bursts. */
    readonly slab: ParticleType;
    /** Fine snow in the air. */
    readonly powder: ParticleType;
    /** Fine snow that the wind blows over an edge. */
    readonly spindrift: ParticleType;
    readonly glass: ParticleType;
    readonly iceShard: ParticleType;
    readonly icicle: ParticleType;
    /** Water that the sun takes back. */
    readonly vapor: ParticleType;
    readonly twinkle: ParticleType;
    constructor(ctx: VfxContext) {
        const { sprites: bank, palette, kit, particles, random } = ctx;
        this.loose = defineLooseSprites(bank);
        this.water = defineWaterSprites(bank);
        this.snow = defineSnowSprites(bank);
        this.house = defineHouseSprites(bank);
        this.cloth = defineClothSprites(bank);
        this.wire = defineWireSprite(bank);
        this.nature = defineNatureSprites(bank);
        const row = (name: string) => palette.row(name);
        const master = row("master"), snow = row("snow");
        this.leaves = defineLifeSprites(bank).leaves.map((sprite) => new ParticleType({
            sprite, palettes: [master], animation: Animation.Loop, fps: 13, life: [1.2, 3.6], gravity: 95, drag: 1.1, wind: HASTE, jitter: 1600,
            ground: GroundRule.Bounce, bounce: 0.6, coverage: [1, 1, 1, 0.5], nearer: 8, priority: 0,
        }));
        const ring = new ParticleType({
            sprite: this.water.ring, palettes: [master], life: [0.35, 0.5], coverage: [0.8, 0.6, 0.3], flags: SpriteFlag.Ground, nearer: 2, priority: 0, shine: Shine.Crown,
        });
        this.drip = new ParticleType({
            sprite: this.water.drop, palettes: [row("water")], life: [1.6, 1.6], gravity: 1300, drag: 0.1, wind: 0.25,
            ground: GroundRule.Die, nearer: 6, priority: 0, single: true, shine: Shine.Crown,
            onGround: (x, y, z) => particles.spawn(ring, x, y + ctx.ground.poolDepth(x, z, y), z, 0, 0, 0),
        });
        this.hop = new ParticleType({ sprite: this.water.hop, palettes: [master], life: [0.55, 0.9], coverage: [1, 1, 1, 0.5], nearer: 7, priority: 0 });
        this.hailstone = new ParticleType({ sprite: kit.sprites.dot, palettes: [snow], life: [0.3, 0.5], gravity: 1300, wind: 0.05, nearer: 7, priority: 0, single: true });
        this.powder = new ParticleType({
            sprite: kit.sprites.puff, palettes: [snow], life: [0.7, 1.7], drag: 2.4, gravity: 45, wind: 0.7, jitter: 60, coverage: [0.8, 0.6, 0.35, 0.12],
            nearer: 10, priority: 0,
        });
        this.spindrift = new ParticleType({
            sprite: kit.sprites.wisp, palettes: [snow], life: [0.4, 1], drag: 3.5, gravity: 120, wind: 1, jitter: 180, coverage: [0.5, 0.4, 0.2],
            nearer: 10, priority: 0,
        });
        this.slab = new ParticleType({
            sprite: this.snow.lump, palettes: [snow], animation: Animation.Still, life: [2.2, 2.2], gravity: 1400, drag: 0.1, wind: 0.05, ground: GroundRule.Die,
            nearer: 9, onGround: (x, y, z) => {
                kit.burst(this.powder, ctx.amount(1.6), x, y + 8, z, 170, 90);
                kit.burst(kit.chip, ctx.amount(1.2), x, y + 4, z, 130, 190, 1, snow);
            },
        });
        const { glass } = defineRubbleSprites(bank);
        this.glass = new ParticleType({
            sprite: glass, palettes: [master], animation: Animation.Loop, fps: 14, life: [0.7, 1.5], gravity: 1500, wind: 0.15,
            ground: GroundRule.Bounce, bounce: 0.3, coverage: [1, 1, 1, 0.4], nearer: 8,
        });
        this.iceShard = new ParticleType({
            sprite: kit.sprites.chip, palettes: [row("water")], animation: Animation.Still, life: [0.4, 0.9], gravity: 1500, turned: true, spin: 9,
            ground: GroundRule.Bounce, bounce: 0.35, coverage: [1, 1, 0.5], nearer: 8, priority: 0,
        });
        this.icicle = new ParticleType({
            sprite: this.water.icicle, palettes: [master], animation: Animation.Still, life: [2, 2], gravity: 1500, ground: GroundRule.Die, nearer: 9,
            onGround: (x, y, z, speed) => {
                kit.burst(this.iceShard, ctx.amount(4), x, y + 4, z, 170, 240);
                if (random.chance(0.35)) {
                    ctx.signals.clatter.emit({ x, y, z, speed: speed * 0.5, material: "glass", surface: ctx.ground.surfaceAt(x, z, y) });
                }
            },
        });
        this.vapor = new ParticleType({
            sprite: kit.sprites.puff, palettes: [row("steam")], mode: BatchMode.Glow, lit: true, life: [1.4, 2.8], gravity: -30, drag: 1.4, wind: 0.7, jitter: 26,
            coverage: [0, 0.24, 0.2, 0.08, 0], nearer: 10, priority: 0,
        });
        this.twinkle = new ParticleType({
            sprite: this.house.twinkle, palettes: [row("water")], mode: BatchMode.Glow, life: [0.3, 0.6], nearer: 14, coverage: [0.8, 1, 0.8], priority: 0,
            shine: Shine.Star,
        });
    }
    /** How large a `twinkle` is. */
    get glint(): number {
        return viewFrame.isSolid ? SMALL_GLINT : 1;
    }
}
