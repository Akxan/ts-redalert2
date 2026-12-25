import { BodyType, type BodyImpact } from "../core/BodyPool";
import { CloudKind, Shine } from "../core/cloudShader";
import { Surface } from "../core/GroundModel";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import { createBlankSprite, type SpriteRef } from "../core/SpriteBank";
import { BatchMode, SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import type { Material } from "../core/VfxSignals";
import { viewFrame } from "../core/ViewFrame";
import type { Budget } from "./Budget";
import { addCombatPalettes, type CombatPalettes } from "./combatPalettes";
import { defineCombatSprites, type CombatSprites } from "./combatSprites";
import type { FlashName } from "./sprites/muzzleSprites";
/** Depth of a tall sprite at its foot, so that things in front of the foot cover it. */
const standing = (sprite: SpriteRef) => 4 - Math.max(...sprite.h) / 2;
const SPLAT_SECONDS = 40;
const FLASH_SECONDS: Record<FlashName, number> = { rifle: 0.075, auto: 0.075, needle: 0.09, flak: 0.11, cannon: 0.15, howitzer: 0.2 };
/** Length of the tracer of a shell. */
export const TRACE_PIXELS = 38;
/** Everything that flies around in a fight, besides what the kit already has. */
export class CombatTypes {
    readonly sprites: CombatSprites;
    readonly palettes: CombatPalettes;
    /** Per kind of flash and direction. */
    readonly flash: Record<FlashName, ParticleType[]>;
    /** Per kind of flash, for the 3D view: it points where it flies. */
    readonly jet: Record<FlashName, ParticleType>;
    readonly tracer: ParticleType;
    readonly glint: ParticleType;
    /** Thin smoke of small arms and hot metal. */
    readonly gunSmoke: ParticleType;
    readonly cannonSmoke: ParticleType;
    /** Fire point of a rocket, drawn anew in every frame. */
    readonly exhaust: ParticleType;
    /** The same for the 3D view, points away from the rocket. */
    readonly rocketFire: ParticleType;
    /** Tracer in the tail of a shell. */
    readonly shellTrace: ParticleType;
    readonly rocketSmoke: ParticleType;
    /** Thinnest line of smoke. */
    readonly thread: ParticleType;
    /** Rises from burnt ground and leans with the wind. */
    readonly plume: ParticleType;
    /** Heavy poisonous cloud. */
    readonly gas: ParticleType;
    /** White star, small and big. */
    readonly burst: ParticleType[];
    readonly fireball: ParticleType;
    /** Small ball of fire. */
    readonly fire: ParticleType;
    /** Low flame of a fire that dies down. */
    readonly flicker: ParticleType;
    /** Soil of a bullet, a grenade and a shell. */
    readonly fountain: ParticleType[];
    readonly column: ParticleType[];
    readonly ring: ParticleType;
    readonly foam: ParticleType;
    /** Light of a nuclear explosion on the ground. */
    readonly glare: ParticleType;
    /** Dust that rolls away over the ground. */
    readonly rollingDust: ParticleType;
    /** The same, thin and flat. */
    readonly lowDust: ParticleType;
    readonly arc: ParticleType;
    /** Glowing fragment with a tail of smoke. */
    readonly comet: ParticleType;
    readonly ricochet: ParticleType;
    readonly crumb: ParticleType;
    readonly splinter: ParticleType;
    readonly leaf: ParticleType;
    readonly ash: ParticleType;
    readonly brass: BodyType;
    readonly shell: BodyType;
    readonly magazine: BodyType;
    readonly clod: BodyType;
    /** Heavy, drips in the air and bursts where it lands. */
    readonly mudClod: BodyType;
    readonly rubble: BodyType;
    constructor(private ctx: VfxContext, private marks: Budget) {
        const sprites = (this.sprites = defineCombatSprites(ctx.sprites));
        this.palettes = addCombatPalettes(ctx.palette);
        const row = (name: string) => ctx.palette.row(name);
        const kit = ctx.kit.sprites;
        this.flash = Object.fromEntries((Object.keys(sprites.flash) as FlashName[]).map((name) => [name,
            sprites.flash[name].images.map(({ sprite, mirrored }) => new ParticleType({
                sprite, palettes: [row("fire")], life: [FLASH_SECONDS[name], FLASH_SECONDS[name] * 1.15], lit: false, nearer: 10,
                flags: mirrored ? SpriteFlag.FlipX : SpriteFlag.None, priority: 2,
            }))])) as Record<FlashName, ParticleType[]>;
        this.jet = Object.fromEntries((Object.keys(sprites.flash) as FlashName[]).map((name) => [name, new ParticleType({
            sprite: sprites.flash[name].jet, palettes: [row("fire")], life: [FLASH_SECONDS[name] * 1.1, FLASH_SECONDS[name] * 1.4], shine: Shine.Jet, lit: false,
            streak: true, nearer: 10, priority: 2,
        })])) as Record<FlashName, ParticleType>;
        this.tracer = new ParticleType({
            sprite: sprites.tracer, palettes: [row("fire")], life: [1, 1], lit: false, streak: true, nearer: 6,
        });
        this.glint = new ParticleType({
            sprite: sprites.glint, palettes: [row("gold")], life: [0.18, 0.26], lit: false, nearer: 12, shine: Shine.Star,
        });
        const smoke = { sprite: kit.wisp, palettes: [row("smoke")], wind: 0.8, jitter: 50, priority: 0 as const };
        this.gunSmoke = new ParticleType({ ...smoke, life: [0.35, 0.75], drag: 4.5, gravity: -55, coverage: [0.85, 0.65, 0.3] });
        this.cannonSmoke = new ParticleType({
            ...smoke, sprite: kit.puff, life: [0.45, 0.85], drag: 5.5, gravity: -45, coverage: [0.9, 0.7, 0.3],
        });
        this.exhaust = new ParticleType({
            sprite: sprites.exhaust, palettes: [row("fire")], life: [0.055, 0.06], lit: false, streak: true, nearer: 5, priority: 2,
        });
        this.rocketFire = new ParticleType({
            sprite: createBlankSprite("combatRocketFire", 17, 4), palettes: [row("fire")], life: [0.03, 0.045], lit: false, aimed: true, nearer: 5, priority: 2,
            shine: Shine.Burner,
        });
        this.shellTrace = new ParticleType({
            sprite: createBlankSprite("combatShellTrace", TRACE_PIXELS, 3), palettes: [row("fire")], life: [1, 1], lit: false, aimed: true, nearer: 5, priority: 2,
            shine: Shine.Trace, isMomentary: true,
        });
        this.rocketSmoke = new ParticleType({
            ...smoke, palettes: [row("fire"), row("smoke"), row("smoke"), row("smoke"), row("steam")], life: [0.45, 0.85], drag: 3,
            gravity: -20, coverage: [1, 0.95, 0.75, 0.4],
        });
        this.thread = new ParticleType({ ...smoke, sprite: sprites.thread, life: [0.25, 0.55], drag: 3, gravity: -30, coverage: [0.9, 0.7, 0.4] });
        this.plume = new ParticleType({
            ...smoke, sprite: kit.puff, palettes: [row("oil"), row("smoke"), row("smoke")], life: [1.1, 2], drag: 1, gravity: -55, wind: 0.9,
            coverage: [0.9, 0.85, 0.6, 0.25],
        });
        this.gas = new ParticleType({
            ...smoke, sprite: kit.puff, palettes: [row("acid-fume")], life: [1.4, 2.8], drag: 2.4, gravity: 6, wind: 0.7,
            coverage: [0.6, 0.5, 0.35, 0.12],
        });
        this.burst = sprites.burst.map((sprite, i) => new ParticleType({
            sprite, palettes: [row("fire")], life: i ? [0.11, 0.14] : [0.08, 0.1], lit: false, nearer: 16, priority: 2, shine: Shine.Burst,
        }));
        const ball = {
            palettes: [row("burn"), row("burn"), row("burn"), this.palettes.soot], lit: false, drag: 3, gravity: -60, priority: 2 as const,
            coverage: [1, 1, 1, 0.9, 0.4],
        };
        this.fireball = new ParticleType({ ...ball, sprite: kit.fireball, life: [0.42, 0.66], nearer: 8 });
        this.fire = new ParticleType({ ...ball, sprite: sprites.fire, life: [0.34, 0.55], nearer: 9 });
        this.flicker = new ParticleType({
            sprite: sprites.flicker, palettes: [row("fire")], life: [0.35, 0.7], lit: false, animation: Animation.Loop, fps: 12,
            coverage: [1, 0.5], nearer: 4,
        });
        this.fountain = sprites.fountain.map((sprite, i) => new ParticleType({
            sprite, palettes: [row("dust")], life: [[0.28, 0.4], [0.7, 0.85], [1.05, 1.25]][i] as [number, number],
            nearer: standing(sprite), priority: i ? 2 : 0, cloud: CloudKind.Grains,
        }));
        this.column = sprites.column.map((sprite, i) => new ParticleType({
            sprite, palettes: [row("water")], life: i ? [1.05, 1.25] : [0.65, 0.8], nearer: standing(sprite), priority: 2, cloud: CloudKind.Water,
        }));
        this.ring = new ParticleType({
            sprite: sprites.ring, palettes: [row("dust")], life: [0.36, 0.42], coverage: [1, 0.95, 0.7], cloud: CloudKind.Shape,
        });
        this.foam = new ParticleType({
            sprite: sprites.foam, palettes: [row("water")], life: [1, 1.3], coverage: [1, 0.95, 0.6],
        });
        this.glare = new ParticleType({
            sprite: kit.pool[2], palettes: [this.palettes.glare], mode: BatchMode.Light, life: [1, 1], coverage: [1, 0.9, 0.65, 0.3, 0],
        });
        this.rollingDust = new ParticleType({
            sprite: kit.puff, palettes: [this.palettes.dust], life: [0.55, 1.05], drag: 3.6, gravity: -12, wind: 0.7, coverage: [0.9, 0.7, 0.3],
            priority: 0, dust: { radius: 42, thickness: 1.2 },
        });
        this.lowDust = new ParticleType({
            sprite: kit.wisp, palettes: [this.palettes.dust], life: [0.35, 0.75], drag: 4, gravity: -10, wind: 0.7, coverage: [0.85, 0.65, 0.25],
            priority: 0, dust: { radius: 26, thickness: 0.8 },
        });
        this.arc = new ParticleType({
            sprite: sprites.arc, palettes: [row("electric")], life: [0.05, 0.11], lit: false, turned: true, nearer: 14, shine: Shine.Arc,
        });
        const cometSmoke = new ParticleType({
            ...smoke, sprite: sprites.thread, palettes: [row("fire"), row("oil"), row("smoke"), row("smoke")], life: [0.25, 0.65], drag: 3,
            gravity: -25, coverage: [1, 0.9, 0.5],
        });
        this.comet = new ParticleType({
            sprite: kit.dot, palettes: [row("fire")], life: [0.55, 1.1], lit: false, gravity: 1350, drag: 0.5, nearer: 6,
            ground: GroundRule.Bounce, bounce: 0.3, trail: { type: cometSmoke, perSecond: 55, inherit: 0.1 },
            onGround: (x, y, z) => this.hiss(x, y, z),
        });
        this.ricochet = new ParticleType({
            sprite: sprites.tracer, palettes: [row("fire")], life: [0.12, 0.26], lit: false, streak: true, gravity: 500, nearer: 6,
        });
        const thrown = { palettes: [row("dust")], turned: true, nearer: 2, coverage: [1, 1, 1, 0.4] };
        this.crumb = new ParticleType({
            ...thrown, sprite: kit.dot, life: [0.4, 0.9], animation: Animation.Still, gravity: 1500, drag: 0.3, ground: GroundRule.Stop, priority: 0,
        });
        this.splinter = new ParticleType({
            ...thrown, sprite: sprites.splinter, life: [0.6, 1.3], animation: Animation.Still, gravity: 1400, drag: 0.6, spin: 18,
            ground: GroundRule.Bounce, bounce: 0.3,
        });
        this.leaf = new ParticleType({
            sprite: sprites.leaf, palettes: [row("master")], life: [0.9, 2], animation: Animation.Loop, fps: 7, gravity: 260, drag: 2.6, wind: 0.9,
            jitter: 900, ground: GroundRule.Stop, coverage: [1, 1, 1, 0.5], nearer: 2, priority: 0,
        });
        this.ash = new ParticleType({
            sprite: kit.dot, palettes: [row("ember"), row("smoke"), row("smoke")], life: [2.5, 6], animation: Animation.Still, gravity: 130,
            drag: 1.5, wind: 1, jitter: 260, ground: GroundRule.Stop, coverage: [1, 1, 0.5], priority: 0,
        });
        this.brass = new BodyType({
            sprite: sprites.brass, palette: this.palettes.brass, radius: 5, weight: 0.35, bounce: 0.5, friction: 0.3, shadow: false,
            after: "vanish", rest: 3, onImpact: this.clatter("brass"), models: [{ model: "PC_BRASS", size: 0.75, rust: 0 }],
        });
        this.shell = new BodyType({
            sprite: sprites.shell, palette: this.palettes.brass, radius: 8, weight: 0.8, bounce: 0.42, friction: 0.35,
            after: "vanish", rest: 12, trail: { type: this.thread, perSecond: 26, seconds: 1.1 }, onImpact: this.clatter("brass", true),
            models: [{ model: "PC_SHELLCASE", size: 1.2, rust: 0 }],
        });
        this.magazine = new BodyType({
            sprite: sprites.magazine, palette: row("master"), radius: 8, weight: 0.5, bounce: 0.3, friction: 0.5, shadow: false,
            after: "vanish", rest: 5, onImpact: this.clatter("metal"), models: [{ model: "PC_MAGAZINE", size: 0.85 }],
        });
        this.clod = new BodyType({
            sprite: sprites.clod, palette: row("dust"), radius: 11, weight: 0.5, bounce: 0.12, friction: 0.85, shadow: false, after: "vanish", rest: 2.5,
            models: ["PC_CLOD", { model: "PC_CLOD", size: 0.7 }, "PC_CLOD_GRASS", { model: "PC_CLOD", size: 1.2 }],
        });
        const drip = new ParticleType({
            sprite: kit.dot, palettes: [this.palettes.mud], life: [0.25, 0.6], animation: Animation.Still, gravity: 1500, ground: GroundRule.Die, priority: 0,
        });
        this.mudClod = new BodyType({
            sprite: sprites.clod, palette: this.palettes.mud, radius: 11, weight: 0.6, bounce: 0, friction: 1, shadow: false, after: "vanish",
            rest: 0.1, models: ["PC_CLOD", { model: "PC_CLOD", size: 0.7 }], trail: { type: drip, perSecond: 11, seconds: 0.7 }, onImpact: ({ x, y, z, contact }) => contact === 1 && this.splat(x, y, z),
        });
        this.rubble = new BodyType({
            sprite: sprites.clod, palette: row("smoke"), radius: 12, weight: 0.7, bounce: 0.34, friction: 0.5, after: "vanish", rest: 8,
            onImpact: this.clatter("stone"), models: ["PC_STONE", "PC_CONCRETE3", { model: "PC_PEBBLE", size: 1.6 }, { model: "PC_BRICK_HALF", size: 1.4 }],
        });
    }
    /** Hot metal turns water and snow into steam. */
    private hiss(x: number, y: number, z: number): void {
        const { ground, terrain, particles, kit } = this.ctx;
        const surface = ground.surfaceAt(x, z, y);
        if (surface === Surface.Water || surface === Surface.Snow || terrain.waterAt(x, z) > 2 || terrain.snowAt(x, z) > 0.3) {
            particles.spawn(kit.steam, x, y + 4, z, 0, 60, 0, 1, -1, 0.6);
        }
    }
    /** In mud as soft as itself a lump only sinks in. */
    private splat(x: number, y: number, z: number): void {
        const { decals, random, terrain, weather } = this.ctx;
        if (terrain.mudAt(x, z) < 0.95 && terrain.waterAt(x, z) < 1 && this.marks.take(SPLAT_SECONDS)) {
            const { splat } = this.sprites;
            decals.add({
                sprite: splat, image: random.int(0, splat.variants - 1), palette: this.palettes.mud, x, y, z,
                seconds: random.range(0.6, 1) * SPLAT_SECONDS * (1 - weather.rain * 0.6), ...(viewFrame.isSolid && { size: 0.7, coverage: 0.9 }),
            });
        }
    }
    /** Lets the first contacts of a body with the ground be heard. */
    private clatter(material: Material, hot: boolean = false): (impact: BodyImpact) => void {
        return ({ x, y, z, speed, surface, contact }) => {
            if (contact < 3 && speed > 90) {
                this.ctx.signals.clatter.emit({ x, y, z, speed, material, surface });
            }
            if (hot && contact === 1) {
                this.hiss(x, y, z);
            }
        };
    }
}
