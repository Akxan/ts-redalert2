import { Grain } from "../../air/dust/DustClouds";
import { BodyType, type BodyImpact, type BodyOptions } from "../../core/BodyPool";
import { Surface } from "../../core/GroundModel";
import { CloudKind, Shine } from "../../core/cloudShader";
import { Animation, GroundRule, ParticleType } from "../../core/ParticlePool";
import { burnt, type PieceModel } from "../../core/pieces/LoosePiece";
import type { SpriteRef } from "../../core/SpriteBank";
import type { VfxContext } from "../../core/VfxContext";
import type { Material, Thing } from "../../core/VfxSignals";
import type { NatureSprites } from "../sprites/natureSprites";
import type { PartSprites } from "../sprites/partSprites";
import type { Fabric, RubbleSprites } from "../sprites/rubbleSprites";
import { getSeaRow, type SeaSprites } from "../sprites/seaSprites";
/** Slower contacts make neither sound nor sparks. */
const LOUD_SPEED = 140;
const MAX_LOUD_CONTACTS = 3;
/** Speed that sounds as loud as a breaking board. */
const SNAP = 520;
/** Standing water deep enough to cool something down, in world units. */
export const WET_DEPTH = 2;
/** Larger fountains are drawn in coarse pixels, so several of this size stand for one. */
const FINE_SPLASH = 1.6;
/** Plates of nobody have this instead of the colour of a player. */
const BARE_METAL = 0x7c868a;
/** Torn off by an explosion or a hit, so no paint is clean any more: a clean one flashes in the sun like a mirror. */
const torn = (model: string, soot: number): PieceModel => ({ model, soot, rust: 0.7 });
/** What the pieces are in the 3D view, in the order of the variants of the sprites. */
const PLATES: readonly PieceModel[] = [
    torn("PIECE", 0.55), torn("PC_SHEET", 0.35), torn("DSKIRT", 0.5), torn("DARMOUR", 0.4), torn("DPLATE", 0.5), torn("PC_SHEET_RIBBED", 0.35), torn("PIECE", 0.75), "PC_DUCT",
];
const PIPES = ["PC_PIPE", "DPIPE", "PC_AXLE", "PC_PIPE_BENT", "PC_CABLE"];
const GEARS = ["PC_GEAR", "PC_SPRING", "DHATCH", "PC_GEAR", "PC_JERRYCAN", "PC_AXLE"];
const CHUNKS: PieceModel[] = ["PC_CONCRETE1", "PC_CONCRETE2", "PC_SLAB", { model: "PC_CONCRETE3", size: 1.6 }, "PC_CONCRETE4", "PC_PILLAR", { model: "PC_CONCRETE1", soot: 0.9 }];
const BRICKS: PieceModel[] = ["PC_BRICKS", { model: "PC_BRICK_HALF", size: 1.5 }, "PC_CONCRETE3", "PC_BRICKS_CORNER", { model: "PC_BRICK", size: 1.5 }, "PC_STONE"];
const BEAMS = ["PC_GIRDER", "PC_ANGLE", "PC_GIRDER_BENT", "PC_TRUSS", "PC_PIPE_BENT", "PC_TRUSS"];
const PLANKS: PieceModel[] = ["PC_PLANK", "PC_PLANK_SHORT", "PC_BOARDS", "PC_BEAM_BURNT", "PC_BEAM", "PC_WINDOW", "PC_PLANK", { model: "PC_PLANK", soot: 0.95 }];
const SPLINTERS: PieceModel[] = ["PC_SPLINTER", { model: "PC_SPLINTER", size: 1.5 }, { model: "PC_PLANK_SHORT", size: 0.6 }, { model: "PC_BRANCH_DRY", size: 0.5 }];
const LOGS: PieceModel[] = ["PC_LOG", { model: "PC_LOG", size: 0.75 }, { model: "PC_BRANCH_DRY", size: 1.3 }];
const TUFTS: Record<keyof NatureSprites["tuft"], PieceModel[]> = {
    green: ["PC_BRANCH", { model: "PC_BRANCH", size: 0.75 }, { model: "PC_BRANCH", size: 1.2 }],
    dry: ["PC_BRANCH_DRY", { model: "PC_BRANCH_DRY", size: 1.3 }],
    snowy: ["PC_BRANCH", { model: "PC_BRANCH", size: 0.75 }, "PC_BRANCH_DRY"],
};
/** Soot on what comes out of the fire of the strongest explosions: even the lightest of it is dark then. */
const CHARRED = 1.15;
/** Pieces cut out of a picture of the game are these. */
export const HULL_PIECES: readonly PieceModel[] = [
    torn("PIECE", 0.7), torn("DARMOUR", 0.5), torn("DSKIRT", 0.7), torn("DENGINE", 0.4), torn("DPLATE", 0.6), torn("PC_SHEET", 0.45), torn("PC_SHEET_RIBBED", 0.5), torn("DHATCH", 0.4),
];
export const WALL_PIECES: readonly PieceModel[] = ["PC_CONCRETE1", "PC_BRICKS", "PC_SLAB", "PC_CONCRETE2", "PC_BRICKS_CORNER", "PC_WINDOW", "PC_CONCRETE4", "PC_TILES"];
/** Rubble that covers the ground where something stood. */
export const HEAP_MODELS: Record<Fabric, readonly PieceModel[]> = {
    concrete: [{ model: "PC_HEAP_CONCRETE1", size: 1.5 }, { model: "PC_HEAP_CONCRETE2", size: 1.6 }, { model: "PC_HEAP_BRICK1", size: 1.4 }, { model: "PC_HEAP_CONCRETE1", size: 1.2 }],
    steel: [{ model: "PC_HEAP_STEEL", size: 1.5 }, { model: "PC_HEAP_STEEL", size: 1.2 }, { model: "PC_HEAP_CONCRETE2", size: 1.4 }],
    wood: [{ model: "PC_HEAP_WOOD", size: 1.6 }, { model: "PC_HEAP_BRICK2", size: 1.4 }, { model: "PC_HEAP_WOOD", size: 1.3 }],
};
interface PieceLook {
    sprite: SpriteRef;
    palette: number;
    material: Material;
    /** Comes out of a fire: hisses in water. */
    hot?: boolean;
}
/** Everything that flies around when something breaks, except the pieces cut out of pictures of the game. */
export class DebrisTypes {
    /** Fire that turns into dark smoke behind a burning piece. */
    readonly fireTrail: ParticleType;
    readonly smokeTrail: ParticleType;
    /** For bodies that burn while they fly. */
    readonly fire: NonNullable<BodyOptions["trail"]>;
    readonly glass: ParticleType;
    /** Heavy dust that runs along the ground. */
    readonly rollingDust: ParticleType;
    readonly metal: readonly BodyType[];
    readonly burningMetal: readonly BodyType[];
    readonly links: BodyType;
    readonly fallenWheel: BodyType;
    readonly blade: BodyType;
    readonly chunk: BodyType;
    readonly brick: BodyType;
    readonly beam: BodyType;
    readonly plank: BodyType;
    readonly burningPlank: BodyType;
    readonly splinter: BodyType;
    readonly log: BodyType;
    /** What the strongest explosions throw around: black all over. */
    readonly charred: Record<Fabric | "log", BodyType[]>;
    readonly tuft: Record<keyof NatureSprites["tuft"], BodyType>;
    readonly leaf: Record<keyof NatureSprites["leaf"], ParticleType>;
    /** Froth that stays on the water where something went under. */
    readonly foam: ParticleType;
    readonly fizz: ParticleType;
    readonly bubble: ParticleType;
    readonly jet: ParticleType;
    readonly dome: ParticleType;
    constructor(private ctx: VfxContext, parts: PartSprites, rubble: RubbleSprites, nature: NatureSprites, sea: SeaSprites) {
        const { kit, palette } = ctx;
        const row = (name: string) => palette.row(name);
        const master = row("master");
        this.fireTrail = new ParticleType({
            sprite: kit.sprites.wisp, palettes: [row("fire"), row("burn"), row("oil"), row("smoke"), row("smoke")], life: [0.45, 0.9],
            lit: false, drag: 2.6, gravity: -50, wind: 0.8, jitter: 60, coverage: [1, 1, 0.9, 0.6, 0.35], priority: 0,
        });
        this.smokeTrail = new ParticleType({
            sprite: kit.sprites.wisp, palettes: [row("oil"), row("smoke"), row("smoke")], life: [0.4, 0.85], drag: 2.6, gravity: -45,
            wind: 0.8, jitter: 60, coverage: [1, 0.85, 0.4], priority: 0,
        });
        this.glass = new ParticleType({
            sprite: rubble.glass, palettes: [master], life: [0.8, 1.6], animation: Animation.Loop, fps: 16, gravity: 1300,
            ground: GroundRule.Bounce, bounce: 0.3, coverage: [1, 1, 1, 0.3], nearer: 4, priority: 0,
        });
        this.rollingDust = new ParticleType({
            sprite: kit.sprites.puff, palettes: [row("steam")], life: [0.7, 1.6], drag: 2.1, gravity: -9, wind: 0.75, jitter: 50,
            coverage: [1, 0.95, 0.65, 0.25], dust: { radius: 46, thickness: 1.7, grain: Grain.Rubble },
        });
        const fire = (this.fire = { type: this.fireTrail, perSecond: 26, seconds: 1.1 });
        const plate = { sprite: parts.plate, palette: palette.teamRow(BARE_METAL), material: "metal" as const };
        const pipe = { sprite: parts.pipe, palette: master, material: "metal" as const };
        const gear = { sprite: parts.gear, palette: master, material: "metal" as const };
        this.metal = [
            this.create(plate, { radius: 40, weight: 0.7, models: PLATES }),
            this.create(pipe, { radius: 34, weight: 0.9, models: PIPES }),
            this.create(gear, { radius: 30, weight: 1.2, models: GEARS }),
        ];
        this.burningMetal = [
            this.create({ ...plate, hot: true }, { radius: 40, weight: 0.7, trail: fire, models: burnt(PLATES) }),
            this.create({ ...pipe, hot: true }, { radius: 34, weight: 0.9, trail: fire, models: burnt(PIPES) }),
        ];
        this.links = this.create({ sprite: parts.links, palette: master, material: "metal" }, { radius: 32, weight: 1.3, bounce: 0.15, models: ["PC_TRACK3", "PC_TRACK5", "PC_TRACK9", "DLINKS"] });
        this.fallenWheel = this.create({ sprite: parts.fallenWheel, palette: master, material: "metal" }, { radius: 36, weight: 1.1, bounce: 0.35, models: ["TIRE", "PC_WHEEL", "TIRE", "DWHEEL"] });
        this.blade = this.create({ sprite: parts.blade, palette: master, material: "metal" }, { radius: 60, weight: 0.8, bounce: 0.45, friction: 0.3, models: ["DBLADE"] });
        this.chunk = this.create({ sprite: rubble.chunk, palette: master, material: "stone" }, { radius: 36, weight: 1.5, bounce: 0.2, friction: 0.6, models: CHUNKS });
        this.brick = this.create({ sprite: rubble.brick, palette: master, material: "stone" }, { radius: 18, weight: 1.1, bounce: 0.3, models: BRICKS });
        this.beam = this.create({ sprite: rubble.beam, palette: master, material: "metal" }, { radius: 50, weight: 1.7, bounce: 0.18, friction: 0.6, models: BEAMS });
        const plank = { sprite: rubble.plank, palette: master, material: "wood" as const };
        const board = { radius: 40, weight: 0.5, bounce: 0.25, floats: true, rest: 5, models: PLANKS, onBreak: (x: number, y: number, z: number) => this.snap(x, y, z) };
        this.plank = this.create(plank, board);
        this.burningPlank = this.create({ ...plank, hot: true }, { ...board, trail: fire, models: burnt(PLANKS) });
        this.splinter = this.create({ sprite: nature.splinter, palette: master, material: "wood" }, { radius: 20, weight: 0.35, floats: true, rest: 4, models: SPLINTERS });
        this.log = this.create({ sprite: nature.log, palette: master, material: "wood" }, { radius: 48, weight: 1.1, bounce: 0.2, floats: true, rest: 6, models: LOGS });
        const char = (type: BodyType) => new BodyType({ ...type, models: burnt(type.looks ?? [], CHARRED) });
        const chunk = char(this.chunk), brick = char(this.brick), beam = char(this.beam), wood = char(this.plank);
        this.charred = {
            concrete: [chunk, chunk, brick, brick, beam], steel: [beam, chunk, char(this.metal[0]), char(this.metal[1]), this.burningMetal[0]],
            wood: [wood, wood, this.burningPlank, brick, char(this.splinter)], log: [char(this.log), wood, this.burningPlank],
        };
        const tuft = (foliage: keyof NatureSprites["tuft"]) => this.create({ sprite: nature.tuft[foliage], palette: master, material: "wood" },
            { radius: 36, weight: 0.25, bounce: 0.12, drag: 1.6, floats: true, rest: 6, models: TUFTS[foliage] });
        this.tuft = { green: tuft("green"), dry: tuft("dry"), snowy: tuft("snowy") };
        const leaf = (foliage: keyof NatureSprites["leaf"]) => new ParticleType({
            sprite: nature.leaf[foliage], palettes: [master], life: [1.6, 3.4], animation: Animation.Loop, fps: 9, lit: true, gravity: 260,
            drag: 2.4, wind: 1.1, jitter: 1300, ground: GroundRule.Stop, coverage: [1, 1, 1, 0.8, 0.2], nearer: 4, priority: 0,
        });
        this.leaf = { green: leaf("green"), dry: leaf("dry"), snowy: leaf("snowy") };
        this.foam = new ParticleType({
            sprite: sea.foam, palettes: [row("water")], life: [1.3, 2.4], nearer: -10,
        });
        this.fizz = new ParticleType({ sprite: sea.fizz, palettes: [row("water")], life: [0.6, 1.4], nearer: -6, priority: 0 });
        this.jet = new ParticleType({ sprite: sea.jet, palettes: [row("water")], life: [1.5, 1.8], nearer: 4, priority: 2 });
        this.dome = new ParticleType({ sprite: sea.dome, palettes: [getSeaRow(palette)], life: [1.5, 1.5], nearer: -4, priority: 2, cloud: CloudKind.Water });
        this.bubble = new ParticleType({ sprite: sea.bubble, palettes: [row("water")], life: [0.35, 0.8], nearer: -4, priority: 0, shine: Shine.Bubble });
    }
    /** A body that sounds, sparks and steams like the material it is made of. */
    create(look: PieceLook, options: Omit<BodyOptions, "sprite" | "palette" | "onImpact">): BodyType {
        return new BodyType({
            ...options, sprite: look.sprite, palette: look.palette,
            onImpact: (impact) => this.land(impact, look.material, look.hot ?? false),
        });
    }
    /** Lets heat meet water: steam and spray. */
    hiss(x: number, y: number, z: number, strength: number): void {
        const { kit, random } = this.ctx;
        kit.burst(kit.steam, random.round(this.ctx.amount(4 * strength)), x, y + 6, z, 60, 160);
        kit.burst(kit.droplet, this.ctx.amount(3 * strength), x, y + 4, z, 120, 300, 1, kit.waterRow(x, z));
    }
    /** Something heavy goes under: spray, froth and its last air. */
    plunge(x: number, y: number, z: number, size: number): void {
        const { kit, random, particles, signals } = this.ctx;
        const fountains = Math.ceil(size / FINE_SPLASH);
        for (let i = 0; i < fountains; i++) {
            const reach = i ? 24 * size : 0;
            kit.splash(x + random.spread(reach), y, z + random.spread(reach), Math.min(FINE_SPLASH, size));
        }
        signals.splash.emit({ x, y, z, size });
        for (let n = this.ctx.amount(0.35 * size); n > 0; n--) {
            particles.spawn(this.foam, x, y + 2, z, 0, 0, 0);
        }
        for (let n = this.ctx.amount(2.5 * size); n > 0; n--) {
            particles.spawn(this.bubble, x + random.spread(30 * size), y + 3, z + random.spread(30 * size), 0, 0, 0, 1, -1, random.range(1, 3));
        }
    }
    /**
     * Dust where a slab of the given width in pixels bursts.
     * @param row Its colours, those of concrete if left out
     */
    puff(x: number, y: number, z: number, width: number, row = -1): void {
        const { ctx } = this;
        const dry = 1 - 0.8 * Math.max(ctx.weather.wetness, ctx.weather.rain);
        ctx.kit.burst(this.rollingDust, ctx.amount((width / 9) * dry), x, y + 14, z, 210, 110, 1, row);
    }
    /**
     * Something heavy comes down: sound, sparks on hard ground, dust on dry soil, spray in a puddle.
     * @param size 1 = a small part, 3 = a turret
     */
    hitHard(x: number, y: number, z: number, speed: number, material: Material, size = 3, thing?: Thing): void {
        this.meetGround(x, y, z, speed, material, this.ctx.ground.surfaceAt(x, z, y), size, thing);
    }
    /** A board breaks under a vehicle. */
    private snap(x: number, y: number, z: number): void {
        const { bodies, random, signals } = this.ctx;
        signals.clatter.emit({ x, y, z, speed: SNAP, material: "wood", surface: Surface.Hard });
        for (let i = 0; i < 3; i++) {
            bodies.spawn(this.splinter, x + random.spread(16), y + 4, z + random.spread(16), random.spread(100), random.range(50, 135), random.spread(100));
        }
    }
    private land({ x, y, z, speed, surface, contact }: BodyImpact, material: Material, hot: boolean): void {
        const { ctx } = this;
        const { kit, random } = ctx;
        if (speed < LOUD_SPEED || contact > MAX_LOUD_CONTACTS) {
            return;
        }
        this.meetGround(x, y, z, speed, material, surface, 1);
        if (hot && ctx.terrain.waterAt(x, z) > WET_DEPTH) {
            this.hiss(x, y, z, 1);
        }
        else if (hot && random.chance(ctx.weather.wetness * 0.7)) {
            ctx.particles.spawn(kit.steam, x, y + 6, z, 0, 90, 0);
        }
        if (material === "stone" && contact === 1) {
            kit.burst(kit.chip, ctx.amount((3 * speed) / 900), x, y + 6, z, 180, 320, 1, ctx.palette.row("smoke"));
        }
    }
    private meetGround(x: number, y: number, z: number, speed: number, material: Material, surface: Surface, size: number, thing?: Thing): void {
        const { ctx } = this;
        const { kit, random, particles } = ctx;
        const force = Math.min(1, speed / 900);
        ctx.signals.clatter.emit({ x, y, z, speed, material, surface, size, thing });
        if (ctx.terrain.waterAt(x, z) > WET_DEPTH) {
            kit.burst(kit.droplet, ctx.amount(5 * force * size), x, y + 4, z, 140, 340, 1, kit.waterRow(x, z));
        }
        else if (material === "metal" && (surface === Surface.Hard || surface === Surface.Rock)) {
            kit.burst(kit.spark, ctx.amount((2 + 6 * force) * size), x, y + 4, z, 420 * force + 160, 420 * force + 120);
        }
        else if (material !== "wood" && surface !== Surface.Hard) {
            for (let n = random.round((1 - ctx.weather.wetness) * force * 1.4 * size); n > 0; n--) {
                particles.spawn(size > 1 ? kit.dust : kit.wisp, x, y + 6, z, random.spread(60 * size), 40, random.spread(60 * size), 1, kit.surfaceRow(surface));
            }
        }
    }
}
