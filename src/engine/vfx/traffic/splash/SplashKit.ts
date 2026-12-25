import { GRAVITY } from "@/engine/view3d/things/proportions";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { CloudKind, Shine } from "../../core/cloudShader";
import { Animation, GroundRule, ParticleType, type ParticleOptions } from "../../core/ParticlePool";
import { BatchMode } from "../../core/SpriteBatch";
import { createBlankSprite, type SpriteRef } from "../../core/SpriteBank";
import type { Footing } from "../Footing";
import { getAngle } from "../Prints";
import { Smear } from "../Soles";
import type { TrafficKit } from "../TrafficKit";
import { Landings, Matter } from "./Landings";
import { getFlightTime, launch } from "./splashPhysics";
import { defineSplashSprites, type SplashSprites } from "./splashSprites";
/** Drops leave a little above the water. */
const START = 3;
/** Seconds until a wet print has dried, and until the snow in it has melted. */
const WET_SECONDS = 8;
const SNOW_SECONDS = 7;
/** Lowest of the four steps in which light is added, without a dither pattern. */
const QUARTER = 0.26;
/** What a sheet of one kind of matter is made of, from its foot to its edge. */
interface Spray {
    readonly veil: ParticleType;
    readonly strand: ParticleType;
    readonly bead: ParticleType;
    /** How high it flies, 1 = like water. */
    readonly steep: number;
}
/** Direction on the ground as a unit vector, and what is thrown along with it in world units per second. */
export interface Aim {
    outX: number;
    outZ: number;
    alongX: number;
    alongZ: number;
}
/** Particles of everything that is thrown up and lands again. Every flight takes as long as gravity wants it to. */
export class SplashKit {
    readonly sprites: SplashSprites;
    readonly landings: Landings;
    readonly gush: ParticleType;
    readonly crown: ParticleType;
    readonly collar: ParticleType;
    readonly burst: ParticleType;
    readonly bubble: ParticleType;
    readonly froth: ParticleType;
    readonly haze: ParticleType;
    /** The 3D view: the fine spray that stands behind something fast until the wind has taken it away. */
    readonly plume: ParticleType;
    readonly powder: ParticleType;
    readonly flurry: ParticleType;
    readonly roll: ParticleType;
    readonly slab: ParticleType;
    readonly twinkle: ParticleType;
    private readonly wavelets: ParticleType[];
    private readonly sprays: Record<Matter, Spray>;
    /** Weak devices throw fewer pieces, and none of the small ones. */
    private coarse = false;
    constructor(readonly traffic: TrafficKit) {
        const { ctx } = traffic;
        const sprites = (this.sprites = defineSplashSprites(ctx.sprites));
        this.landings = new Landings(traffic, sprites);
        const { tones } = traffic.footing;
        const water = { palettes: [tones.water], priority: 0 as const };
        this.sprays = {
            [Matter.Water]: this.createSpray(Matter.Water, tones.water),
            [Matter.Slush]: this.createSpray(Matter.Slush, tones.slush),
            [Matter.Blood]: this.createSpray(Matter.Blood, ctx.palette.row("blood")),
        };
        this.gush = new ParticleType({ ...water, sprite: sprites.gush, life: [0.24, 0.34], drag: 5, nearer: -1 });
        this.crown = new ParticleType({ ...water, sprite: sprites.crown, life: [0.3, 0.4], nearer: 1 });
        this.collar = new ParticleType({ ...water, sprite: sprites.collar, life: [0.35, 0.5], drag: 2 });
        this.burst = new ParticleType({ ...water, sprite: sprites.burst, life: [0.3, 0.42], nearer: 12 });
        this.bubble = new ParticleType({ ...water, sprite: sprites.bubble, life: [0.5, 1.3], drag: 2, shine: Shine.Bubble });
        this.froth = new ParticleType({ ...water, sprite: sprites.froth, life: [0.8, 1.6], drag: 1.6 });
        this.wavelets = sprites.wavelets.map((sprite) => new ParticleType({ ...water, sprite, life: [0.55, 0.9], drag: 1.6, cloud: CloudKind.Foam }));
        this.haze = new ParticleType({
            sprite: sprites.haze, palettes: [tones.water], life: [0.7, 1.3], drag: 2.4, wind: 0.85, gravity: 16, nearer: -5, priority: 0,
            mode: BatchMode.Glow, lit: true, coverage: [QUARTER],
        });
        this.plume = new ParticleType({
            sprite: createBlankSprite("splash:plume", 29, 17), palettes: [ctx.palette.row("steam")], life: [1, 2], drag: 1.5, wind: 0.92, gravity: 8, nearer: -5, priority: 0,
            cloud: CloudKind.Puff, coverage: [0.05, 0.27, 0.19, 0.09, 0],
        });
        const snow: Omit<ParticleOptions, "sprite" | "life"> = { palettes: [ctx.palette.row("snow")], priority: 0 };
        const airborne = { ...snow, drag: 2.6, wind: 0.8, gravity: 14, jitter: 60 };
        this.powder = new ParticleType({ ...airborne, sprite: sprites.powder, life: [0.65, 1.25] });
        this.flurry = new ParticleType({ ...airborne, sprite: sprites.flurry, life: [0.35, 0.6] });
        this.roll = new ParticleType({ ...snow, sprite: sprites.roll, life: [0.34, 0.52], drag: 3.2, nearer: 3 });
        this.slab = new ParticleType({
            ...snow, sprite: sprites.slab, life: [0.6, 1.1], animation: Animation.Still, gravity: GRAVITY, ground: GroundRule.Die, spin: 9, nearer: 2,
        });
        this.twinkle = new ParticleType({
            ...snow, sprite: sprites.twinkle, life: [0.6, 1.5], drag: 1.5, wind: 0.9, gravity: 30, jitter: 90, lit: false, nearer: 4, ground: GroundRule.Die,
            shine: Shine.Star,
        });
        this.setQuality(ctx.quality);
    }
    setQuality(profile: QualityProfile): void {
        this.coarse = profile.tier <= EffectsQuality.Low;
        this.landings.setQuality(profile);
    }
    /**
     * One rib of a sheet: pieces that leave the same place at once, the steeper the faster. The ribs of a wheel that
     * rolls on stand side by side and make the curved sheet.
     * @param count Pieces for a device of level High
     * @param palette Row to use instead of the usual one
     */
    fling(matter: Matter, count: number, x: number, y: number, z: number, aim: Aim, force: number, palette: number = -1): void {
        const { ctx } = this.traffic;
        const { random } = ctx;
        const spray = this.sprays[matter];
        const pieces = this.traffic.amount(count);
        for (let i = 0; i < pieces; i++) {
            const steepness = (i + random.next()) / pieces;
            const isEdge = steepness > 0.75 || random.chance(0.25);
            this.shoot(isEdge ? spray.strand : spray.veil, x, y, z, aim, force * (isEdge ? random.range(0.95, 1.25) : random.range(0.92, 1.02)),
                steepness * spray.steep, isEdge ? 30 : 10, palette);
        }
        if (!this.coarse) {
            this.scatter(matter, count * 0.45, x, y, z, aim, force, palette);
        }
    }
    /** Single drops that fly in all heights, some of them farther than the sheet. */
    scatter(matter: Matter, count: number, x: number, y: number, z: number, aim: Aim, force: number, palette: number = -1): void {
        const { random } = this.traffic.ctx;
        const spray = this.sprays[matter];
        for (let i = this.traffic.amount(count); i > 0; i--) {
            // Few get far.
            this.shoot(this.coarse ? spray.strand : spray.bead, x, y, z, aim, force * (0.6 + 0.8 * random.next() ** 2),
                random.next() * spray.steep, 60, palette);
        }
    }
    /** Foam that moves with (vx, vz) and bubbles, where water closes again or something turns below it. */
    boil(count: number, footing: Footing, x: number, z: number, vx: number, vz: number, palette: number): void {
        const { random, particles } = this.traffic.ctx;
        for (let i = this.traffic.amount(count); i > 0; i--) {
            const atX = x + random.spread(25);
            const atZ = z + random.spread(25);
            if (random.chance(0.5)) {
                particles.spawn(this.froth, atX, footing.y + 1, atZ, vx, 0, vz, 1, palette);
            }
            else {
                particles.spawn(this.bubble, atX, footing.y + 1, atZ, 0, 0, 0, 1, palette);
            }
        }
    }
    /** A drop that falls off something `y` above the ground. */
    drip(x: number, y: number, z: number, vx: number, vz: number, palette: number): void {
        const { random, particles } = this.traffic.ctx;
        particles.spawn(this.sprays[Matter.Water].bead, x, y, z, vx + random.spread(12), 0, vz + random.spread(12), 1, palette, 0.5);
    }
    /** Piece of a wave along (dirX, dirZ) that runs with (vx, vz) through a puddle. */
    wave(footing: Footing, x: number, z: number, dirX: number, dirZ: number, vx: number, vz: number, lifeScale: number = 1): void {
        this.traffic.float(this.wavelets[getAngle(dirX, dirZ)], footing, x, z, vx, vz, lifeScale);
    }
    /** Flakes that glitter in the air and drift off with the wind. */
    glitter(count: number, x: number, y: number, z: number, radius: number, vx: number, vz: number): void {
        const { random, particles } = this.traffic.ctx;
        for (let i = this.traffic.amount(count); i > 0; i--) {
            particles.spawn(this.twinkle, x + random.spread(radius), y + random.range(-0.5, 1) * radius, z + random.spread(radius),
                vx + random.spread(60), random.range(20, 90), vz + random.spread(60));
        }
    }
    /**
     * Print of a wet or snowy sole. Snow leaves a wet one behind when it melts.
     * @param mark `tread`, `tyre` or `stain` of the traffic sprites
     * @param wear 0 = a fresh print, 1 = hardly anything left
     */
    addTrace(kind: Smear.Water | Smear.Snow, mark: SpriteRef, footing: Footing, x: number, z: number, dirX: number, dirZ: number, wear: number): void {
        const { prints, sprites, ctx } = this.traffic;
        const part = mark === sprites.tread ? "tread" : mark === sprites.tyre ? "tyre" : "sole";
        const isSnow = kind === Smear.Snow;
        if (footing.wet < 0.5) {
            prints.add(this.sprites.wet[part], footing.tones.damp[footing.surface], x, footing.y, z, dirX, dirZ,
                WET_SECONDS + (isSnow ? SNOW_SECONDS : 0), 1, wear);
        }
        if (isSnow) {
            prints.add(this.sprites.snowy[part], ctx.palette.row("snow"), x, footing.y, z, dirX, dirZ, SNOW_SECONDS, 1, wear);
        }
    }
    private shoot(type: ParticleType, x: number, y: number, z: number, { outX, outZ, alongX, alongZ }: Aim, force: number, steepness: number,
        spread: number, palette: number): void {
        const { random, particles } = this.traffic.ctx;
        const { out, rise } = launch(force, steepness);
        particles.spawn(type, x + random.spread(6), y + START, z + random.spread(6),
            outX * out + alongX + random.spread(spread), rise, outZ * out + alongZ + random.spread(spread), 1, palette, getFlightTime(rise) + 0.08);
    }
    private createSpray(matter: Matter, palette: number): Spray {
        const { sprites } = this;
        const onGround = (x: number, y: number, z: number) => this.landings.land(matter, x, y, z);
        // `shoot` gives the lifetime, so that a picture falls apart while it flies.
        const flying = {
            palettes: [palette], life: [1, 1] as const, gravity: GRAVITY, ground: GroundRule.Die, priority: 0 as const, nearer: 3, onGround,
        };
        const string = (sprite: SpriteRef, row: number = palette) => new ParticleType({ ...flying, palettes: [row], sprite, streak: true });
        const veil = string(sprites.veil);
        const thickBead = new ParticleType({ ...flying, sprite: sprites.thickBead });
        if (matter === Matter.Slush) {
            const lump = new ParticleType({ ...flying, sprite: this.traffic.sprites.clod, animation: Animation.Still });
            return { veil, strand: lump, bead: thickBead, steep: 0.5 };
        }
        if (matter === Matter.Blood) {
            // Light falls through a sheet of it as through water.
            const thin = string(sprites.veil, this.traffic.footing.tones.bloody);
            return { veil: thin, strand: string(sprites.thickStrand), bead: thickBead, steep: 0.85 };
        }
        return { veil, strand: string(sprites.strand), bead: new ParticleType({ ...flying, sprite: sprites.bead }), steep: 1 };
    }
}
