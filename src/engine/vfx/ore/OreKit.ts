import type { LiveOreField } from "@/engine/view3d/ground/ore/LiveOreField";
import { gemColorAt } from "@/engine/view3d/ground/ore/gemPlaces";
import { OreKind } from "@/engine/view3d/ground/ore/OreField";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { Budget } from "../combat/Budget";
import { BodyType, type BodyImpact } from "../core/BodyPool";
import type { ModelPlaces } from "../core/ModelPlaces";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { LoosePiece } from "../core/pieces/LoosePiece";
import { RAMPS } from "../core/VfxPalette";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { OrePiece } from "./OrePiece";
/** Dull earth with a little gold in it: what flies up from ore, dark to light, and the same around gems. */
const GOLD_DUST = [RAMPS.earth[2], RAMPS.earth[3], 0xa07a35, RAMPS.earth[4], 0xcaa75f, RAMPS.earth[5]];
const GEM_DUST = [RAMPS.smoke[2], RAMPS.smoke[3], 0x7a7280, 0x978f9e, RAMPS.smoke[5], RAMPS.smoke[6]];
/** Grains of it: most are brown rock, some are bright. */
const GOLD_GRIT = [RAMPS.earth[1], RAMPS.earth[2], 0x7c5a22, 0x9a7029, 0xb98527, 0xd19a2c, 0xe2b64c, 0xeccb78];
const GEM_GRIT = [0x3a2350, 0x51386e, 0x1f5a63, 0x2f7f6c, 0x7a4fa8, 0x4fa7b0, 0x8fd08a, 0xd9c6ee];
/** Seconds for which a stone that was thrown out of the field lies there, and share of the marks on the ground that may be such stones. */
const LYING_SECONDS = 175;
const LYING_SHARE = 0.2;
/** Seconds for which one lies there that gets no such place. */
const CRUMB_SECONDS = 9;
/** Share of the room for flying pieces above which nothing more comes loose. Hits always need some. */
const ROOM = 0.6;
/** World units: from this radius on a stone is worth a place among those that stay. */
const LARGE = 5.5;
/** Radius of a stone that flies as fast as it is thrown. Larger ones are slower. */
const USUAL = 9;
/** Share of the metal in a stone that comes out of deep ground, as those of the field have it. */
const METAL = [0.35, 0.85] as const;
/** Height of such a crystal as a multiple of what would be the radius of a stone, and its width as a share of its height. */
const TALL = 2;
const SLIM = [0.16, 0.26] as const;
/** Slower than this nothing is heard, and only the first contacts are. */
const QUIET = 90;
const HEARD_CONTACTS = 3;
/** Less ore than this and there is nothing to throw around. */
export const TRACES = 0.06;
/** Pieces of a stone that was crushed. */
const SPLINTERS = 3;
const kits = new WeakMap<VfxContext, OreKit>();
/** The one that all effects of a match share. */
export function getOreKit(ctx: VfxContext): OreKit {
    let kit = kits.get(ctx);
    if (!kit) {
        kits.set(ctx, (kit = new OreKit(ctx)));
    }
    return kit;
}
/** Loose stones, grit and dust of ore, and how much of that a device can afford. Everything new is only shown in the 3D view. */
export class OreKit {
    readonly field: LiveOreField;
    private readonly models: ModelPlaces;
    /** Grains that jump and die where they fall. By `OreKind`. */
    private readonly grit: readonly ParticleType[];
    private readonly dustRows: readonly number[];
    /** Stays where it came to rest, and is kicked aside, thrown up again or crushed there. By `OreKind`. */
    private readonly stones: readonly BodyType[];
    /** Sinks into the ground after some seconds. */
    private readonly crumbs: readonly BodyType[];
    private readonly lying: Budget;
    constructor(readonly ctx: VfxContext) {
        this.field = ctx.ore;
        this.models = (ctx as VfxContext & { models: ModelPlaces }).models;
        const { palette, kit: { sprites } } = ctx;
        const gold = palette.row("gold");
        const ramp = (name: string, colors: readonly number[]) => palette.addRamp(name, colors) ?? gold;
        this.dustRows = [ramp("oreDust", GOLD_DUST), ramp("gemDust", GEM_DUST)];
        const grits = [ramp("oreGrit", GOLD_GRIT), ramp("gemGrit", GEM_GRIT)];
        this.grit = grits.map((row) => new ParticleType({
            sprite: sprites.dot, palettes: [row], life: [0.45, 1], animation: Animation.Still, gravity: 1400, drag: 0.3, ground: GroundRule.Bounce, bounce: 0.25,
            coverage: [1, 1, 1, 0.4], nearer: 2, priority: 0,
        }));
        const stone = { sprite: sprites.chip, radius: 9, weight: 0.8, bounce: 0.24, friction: 0.62, shadow: false, onImpact: this.clatter };
        this.stones = grits.map((palette_, kind) => new BodyType({ ...stone, palette: palette_, rest: 1.2, onBreak: (x, y, z) => this.crush(kind, x, y, z) }));
        this.crumbs = grits.map((palette_) => new BodyType({ ...stone, palette: palette_, radius: 5, weight: 0.5, after: "vanish", rest: CRUMB_SECONDS }));
        this.lying = new Budget(0);
        this.follow();
    }
    /** Call once per frame. */
    update(dt: number): void {
        this.lying.update(dt);
        this.follow();
    }
    /** Whether anything of all this is shown: the classic view keeps its look, the weakest devices keep their speed. */
    get isShown(): boolean {
        return viewFrame.isSolid && this.ctx.quality.tier > EffectsQuality.Minimal;
    }
    /** Whether there is room for one more loose piece. */
    get hasRoom(): boolean {
        const { bodies, quality } = this.ctx;
        return bodies.count < quality.maxBodies * ROOM;
    }
    /** What lies there, the richer kind if both do. */
    kindAt(x: number, z: number): OreKind {
        return this.field.richnessAt(x, z, OreKind.Gems) > this.field.richnessAt(x, z, OreKind.Gold) ? OreKind.Gems : OreKind.Gold;
    }
    dustRow(kind: OreKind): number {
        return this.dustRows[kind];
    }
    /**
     * A stone that lies there, on its way from its very place: it is missing in the field from now on.
     * @param reach World units
     * @param isBurst Whether a crater has opened there in this moment: the stones in it count too
     * @returns Undefined if there is none that is seen, `place` tells where it is
     */
    take(kind: OreKind, x: number, z: number, reach: number, isBurst = false): LoosePiece | undefined {
        const { field: { stones, gems }, models, ctx: { random } } = this;
        if (kind === OreKind.Gems) {
            const taken = gems?.take(x, z, reach);
            return taken && OrePiece.takeGem(models, gems!.loose, taken, random, gems!.cover);
        }
        const taken = stones?.take(x, z, reach, isBurst);
        return taken && OrePiece.takeStone(models, stones!.loose, taken, random, stones!.cover);
    }
    /** A stone that nobody has seen before, out of the ground at a place. @param radius World units */
    make(kind: OreKind, x: number, z: number, radius: number): LoosePiece | undefined {
        const { field: { stones, gems }, models, ctx: { random } } = this;
        if (kind === OreKind.Gems) {
            const height = radius * TALL, look = { leanX: 0, leanZ: 0, height, radius: height * random.range(...SLIM), look: gemColorAt(x, z), seed: Math.fround(random.next()) };
            return gems && OrePiece.makeGem(models, gems.loose, look, random);
        }
        const dice = Uint8Array.of(random.int(0, 255), random.int(0, 255), random.int(0, 255), random.range(...METAL) * 255);
        return stones && OrePiece.makeStone(models, stones.loose, { radius, dice, foot: radius * random.range(0.25, 0.6) }, random);
    }
    /** Lets a new stone fly. @param radius World units @returns Whether there was room for it */
    toss(kind: OreKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, radius: number): boolean {
        const piece = this.isShown && this.hasRoom ? this.make(kind, x, z, radius) : undefined;
        if (!piece) {
            return false;
        }
        piece.toss(this.ctx.random, 0);
        piece.place.set(x, y, z);
        this.launch(kind, piece, vx, vy, vz);
        return true;
    }
    /**
     * Lets a stone fly that lies in the field. The larger it is the slower it is.
     * @param reach World units around the place in which it may lie
     * @param isBurst See `take`
     * @returns Whether there was one, and room for it
     */
    kick(kind: OreKind, x: number, z: number, reach: number, vx: number, vy: number, vz: number, isBurst = false): boolean {
        const piece = this.isShown && this.hasRoom ? this.take(kind, x, z, reach, isBurst) : undefined;
        if (!piece) {
            return false;
        }
        const slow = Math.min(1.2, Math.sqrt(USUAL / piece.tumbler.radius));
        this.launch(kind, piece, vx * slow, vy * slow, vz * slow);
        return true;
    }
    /** From where it is, turning as fast as it moves. */
    launch(kind: OreKind, piece: LoosePiece, vx: number, vy: number, vz: number): void {
        const { bodies, random } = this.ctx, { place: { x, y, z }, tumbler: { spin, radius } } = piece, speed = Math.hypot(vx, vy, vz);
        const stays = radius > LARGE && this.lying.take(LYING_SECONDS);
        // Over its foot in the direction in which it flies, and a little of anything else.
        spin.set(vz, 0, -vx).multiplyScalar(random.range(0.3, 1) / Math.max(8, radius));
        spin.x += random.spread(1 + speed / 90);
        spin.y += random.spread(1 + speed / 90);
        spin.z += random.spread(1 + speed / 90);
        bodies.spawn((stays ? this.stones : this.crumbs)[kind], x, y, z, vx, vy, vz, -1, -1, piece);
    }
    /** Sizes of stones: many small ones, few large ones. */
    pickRadius(least = 4.5, most = 13): number {
        return least + (most - least) * this.ctx.random.next() ** 2.2;
    }
    /** Grains that jump away from a place, on the mean with the speed (vx, vz). */
    spray(kind: OreKind, count: number, x: number, y: number, z: number, vx: number, vz: number, rise: number, spread = 60): void {
        const { random, particles } = this.ctx;
        for (let i = this.ctx.amount(count); i > 0; i--) {
            particles.spawn(this.grit[kind], x + random.spread(10), y + 3, z + random.spread(10),
                vx * random.range(0.4, 1.3) + random.spread(spread), rise * random.range(0.35, 1.1), vz * random.range(0.4, 1.3) + random.spread(spread));
        }
    }
    dispose(): void {
        kits.delete(this.ctx);
    }
    /** A track has rolled over a stone that lay there. */
    private crush(kind: OreKind, x: number, y: number, z: number): void {
        const { random, signals } = this.ctx;
        for (let i = 0; i < SPLINTERS; i++) {
            this.toss(kind, x, y + 4, z, random.spread(70), random.range(20, 80), random.spread(70), random.range(3, 5));
        }
        this.spray(kind, 4, x, y, z, 0, 0, 110);
        signals.ore.emit({ what: "crush", x, y, z, strength: 0.8, isGem: kind === OreKind.Gems });
    }
    private readonly clatter = ({ x, y, z, speed, surface, contact }: BodyImpact): void => {
        if (contact < HEARD_CONTACTS && speed > QUIET) {
            this.ctx.signals.clatter.emit({ x, y, z, speed: speed * 0.8, material: "stone", surface });
        }
    };
    private follow(): void {
        this.lying.limit = Math.round(this.ctx.quality.maxDecals * LYING_SHARE);
    }
}
