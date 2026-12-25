import { BodyType } from "../core/BodyPool";
import { CloudKind, Shine } from "../core/cloudShader";
import { Surface } from "../core/GroundModel";
import { Animation, GroundRule, ParticleType, type ParticleOptions } from "../core/ParticlePool";
import { createBlankSprite, type SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { Footing } from "./Footing";
import type { Mover } from "./Mover";
import { Prints, getAngle } from "./Prints";
import { Smear, type Soles } from "./Soles";
import { Matter } from "./splash/Landings";
import { SplashKit } from "./splash/SplashKit";
import { defineTrafficSprites, type TrafficSprites } from "./trafficSprites";
/** With more units than this on the move everybody gets less. */
const QUIET_CROWD = 24;
/** Shares of the room for particles at which the traffic begins to throw up less and at which it stops. */
const EASY_ROOM = 0.4;
const MOST_ROOM = 0.75;
/** Ground above this dustiness has enough loose earth for big clouds. */
const LOOSE = 0.55;
/** Below it there is only a film of dust, as on a road. */
const SWEPT = 0.2;
/** Pieces of water in one of the three ribs of a sheet at force 1, for a device of level High. */
const RIB_PIECES = 6;
const RIB_GAP = 16;
const RING_REACH = 44;
const BIG_RING_REACH = 150;
/** World units on dry ground after which going into the water makes a sound again. */
const DRY_WAY = 150;
/** Seconds and dither coverage of what soles leave behind. */
const SMEARS: Record<Smear.Blood | Smear.Mud, readonly [seconds: number, coverage: number]> = {
    [Smear.Blood]: [30, 1],
    [Smear.Mud]: [45, 1],
};
/** Share of its time that mud keeps on clean ground while it pours. */
const RINSED = 0.4;
const SPOT_SECONDS = 35;
/** Share of the lumps that leave a spot, and mud that swallows all of them. */
const STICKY = 0.5;
const SWALLOWS = 0.5;
/** Size of the flame of a jetpack. */
const HOVER_FIRE = 0.7;
export enum Puff {
    /** Of a boot or a paw. */
    Small = 0,
    Usual = 1,
    Big = 2
}
/** Particles, prints and helpers that the parts of the traffic module share. */
export class TrafficKit {
    readonly sprites: TrafficSprites;
    readonly prints: Prints;
    readonly footing: Footing;
    readonly splash: SplashKit;
    /** Lump of snow or sand. */
    readonly clod: ParticleType;
    /** Bigger than a clod, and tumbles on when it hits the ground. */
    readonly lump: ParticleType;
    /** Rolls down slopes. */
    readonly clump: BodyType;
    readonly drop: ParticleType;
    readonly spray: ParticleType;
    /** Fine dirty water that is torn off wet ground. */
    readonly mist: ParticleType;
    readonly plop: ParticleType;
    readonly bigRing: ParticleType;
    readonly wash: ParticleType;
    readonly foam: ParticleType;
    readonly soot: ParticleType;
    readonly fumes: ParticleType;
    readonly belch: ParticleType;
    readonly vapour: ParticleType;
    private readonly jet: ParticleType;
    readonly crumb: ParticleType;
    readonly glint: ParticleType;
    /** Sticks where it lands. */
    private readonly mudClod: ParticleType;
    private readonly dust: Record<Puff, ParticleType>;
    private readonly ring: ParticleType;
    private readonly crests: ParticleType[];
    private readonly burners: ParticleType[];
    /** The same for the 3D view, in all directions. */
    private readonly engineFire: ParticleType;
    /** Whether the device can afford the small details of tracks. */
    fine = true;
    private crowd = 1;
    constructor(readonly ctx: VfxContext) {
        const sprites = (this.sprites = defineTrafficSprites(ctx.sprites));
        const { palette } = ctx;
        const row = (name: string) => [palette.row(name)];
        this.prints = new Prints(ctx);
        this.footing = new Footing(ctx);
        const { mud } = this.footing.tones;
        const airborne = { palettes: row("sand"), drag: 3.2, wind: 0.7, jitter: 50, priority: 0 as const };
        const dust = { ...airborne, life: [0.45, 0.85] as const, gravity: -14, coverage: [1, 1, 0.8, 0.45] };
        this.dust = {
            [Puff.Small]: new ParticleType({ ...dust, sprite: sprites.whiff, life: [0.3, 0.5], dust: { radius: 13, thickness: 0.5 } }),
            [Puff.Usual]: new ParticleType({ ...dust, sprite: sprites.dust, dust: { radius: 24, thickness: 0.7 } }),
            [Puff.Big]: new ParticleType({
                ...dust, sprite: sprites.dustCloud, life: [0.6, 1.1], gravity: -18, coverage: [1, 1, 0.85, 0.35], dust: { radius: 36, thickness: 0.95 },
            }),
        };
        const thrown = { gravity: 1300, ground: GroundRule.Die, priority: 0 as const, nearer: 2 };
        const clod = { ...thrown, sprite: sprites.clod, palettes: row("dust"), life: [0.5, 0.9] as const, animation: Animation.Still };
        this.clod = new ParticleType(clod);
        this.mudClod = new ParticleType({ ...clod, palettes: [mud], life: [0.7, 1.1], onGround: (x, y, z) => this.splat(x, y, z) });
        const { chip } = ctx.kit.sprites;
        this.lump = new ParticleType({
            ...thrown, sprite: chip, palettes: row("dust"), life: [0.55, 1.1], animation: Animation.Still, ground: GroundRule.Bounce, bounce: 0.3,
            spin: 11, turned: true, coverage: [1, 1, 1, 0.5],
        });
        this.clump = new BodyType({
            sprite: chip, palette: palette.row("dust"), radius: 8, weight: 0.3, bounce: 0.25, friction: 0.25, shadow: false, after: "vanish", rest: 1.5,
            models: ["PC_PEBBLE", { model: "PC_CLOD", size: 0.5 }],
        });
        this.drop = new ParticleType({ ...thrown, sprite: sprites.drop, palettes: row("water"), life: [0.35, 0.7] });
        this.crumb = new ParticleType({
            ...thrown, sprite: sprites.clod, palettes: row("gold"), life: [0.5, 0.9], animation: Animation.Still,
            ground: GroundRule.Bounce, bounce: 0.3, lit: false,
        });
        this.glint = new ParticleType({
            sprite: sprites.glint, palettes: row("gold"), life: [0.22, 0.4], lit: false, nearer: 14, priority: 0, shine: Shine.Star,
        });
        const water = { palettes: row("water"), priority: 0 as const };
        const spray: ParticleOptions = { ...water, sprite: sprites.spray, life: [0.28, 0.42], drag: 3, wind: 0.5 };
        this.spray = new ParticleType(spray);
        this.mist = new ParticleType({ ...spray, palettes: row("smoke") });
        this.plop = new ParticleType({ ...water, sprite: sprites.plop, life: [0.22, 0.3], nearer: 2 });
        this.ring = new ParticleType({ ...water, sprite: sprites.ring, life: [0.5, 0.75] });
        this.bigRing = new ParticleType({ ...water, sprite: sprites.bigRing, life: [0.9, 1.2] });
        this.wash = new ParticleType({ ...water, sprite: sprites.wash, life: [0.6, 0.85] });
        this.foam = new ParticleType({ ...water, sprite: sprites.foam, life: [0.7, 1.2], drag: 1.4 });
        const crest: Omit<ParticleOptions, "sprite"> = { ...water, life: [0.8, 1.1], drag: 0.9, cloud: CloudKind.Foam };
        this.crests = sprites.crest.map((sprite) => new ParticleType({ ...crest, sprite }));
        const fumes = { ...airborne, sprite: sprites.fume, drag: 2.2, gravity: -200, nearer: 4 };
        this.fumes = new ParticleType({ ...fumes, palettes: row("smoke"), life: [0.35, 0.6], coverage: [1, 0.8, 0.35] });
        const black = { ...fumes, palettes: row("diesel"), coverage: [0.85, 0.7, 0.5, 0.25] };
        this.soot = new ParticleType({ ...black, sprite: sprites.soot, life: [0.5, 0.95] });
        this.belch = new ParticleType({ ...black, sprite: sprites.belch, life: [0.6, 1.15], drag: 2.8, gravity: -260 });
        this.vapour = new ParticleType({
            sprite: sprites.vapour, palettes: row("steam"), life: [0.25, 0.5], streak: true, wind: 0.5, lit: false,
            coverage: [0.8, 0.5, 0.25], priority: 0,
        });
        const flame = { palettes: row("fire"), life: [0.05, 0.09] as const, lit: false, animation: Animation.Loop, fps: 24 };
        this.jet = new ParticleType({ ...flame, sprite: sprites.jet, nearer: 2 });
        this.burners = sprites.burner.map((sprite) => new ParticleType({ ...flame, sprite, nearer: -2 }));
        this.engineFire = new ParticleType({
            sprite: createBlankSprite("traffic:engineFire", 17, 5), palettes: row("fire"), life: [0.045, 0.07], lit: false, aimed: true, shine: Shine.Burner,
        });
        this.splash = new SplashKit(this);
        this.setQuality(ctx.quality);
    }
    setQuality(profile: QualityProfile): void {
        this.prints.setQuality(profile);
        this.splash.setQuality(profile);
        this.fine = profile.tier > EffectsQuality.Low;
    }
    /** Call once per frame with the number of units on the move. */
    setCrowd(moving: number): void {
        const { particles, quality } = this.ctx;
        const room = (MOST_ROOM - particles.count / quality.maxParticles) / (MOST_ROOM - EASY_ROOM);
        this.crowd = Math.max(0, Math.min(1, room, QUIET_CROWD / Math.max(1, moving)));
    }
    /** Like `ctx.amount`, and less for each when many are on the move or the battle needs the room. */
    amount(count: number): number {
        return this.ctx.amount(count * this.crowd);
    }
    /**
     * Dust thrown along (vx, vz), in the colour of the ground if no other is given.
     * The clouds get no bigger than the ground allows.
     */
    puff(footing: Footing, size: Puff, x: number, z: number, vx: number, vz: number, rise: number, palette: number = footing.dustRow): void {
        const { random, particles } = this.ctx;
        const limit = footing.dust < SWEPT ? Puff.Small : footing.dust < LOOSE ? Puff.Usual : Puff.Big;
        const { powder, flurry } = this.splash;
        const type = palette === footing.tones.solid[Surface.Snow] ? (size === Puff.Small ? flurry : powder) : this.dust[Math.min(size, limit) as Puff];
        particles.spawn(type, x + random.spread(8), footing.y + 2, z + random.spread(8),
            vx + random.spread(25), rise * random.range(0.6, 1.2), vz + random.spread(25), 1, palette);
    }
    /** Lumps of mud or snow. */
    clods(count: number, footing: Footing, x: number, z: number, vx: number, vz: number, rise: number): void {
        const { random, particles } = this.ctx;
        const type = footing.muddy ? this.mudClod : this.clod;
        for (let i = 0; i < count; i++) {
            particles.spawn(type, x + random.spread(12), footing.y + 4, z + random.spread(12),
                vx * random.range(0.4, 1.2) + random.spread(50), rise * random.range(0.5, 1.1), vz * random.range(0.4, 1.2) + random.spread(50),
                1, footing.row);
        }
    }
    /** A lump that comes off a track, a wheel or a hull `y` above the ground. */
    shed(x: number, y: number, z: number, vx: number, vz: number): void {
        const { random, particles } = this.ctx;
        particles.spawn(this.mudClod, x + random.spread(16), y, z + random.spread(16), vx + random.spread(30), 0, vz + random.spread(30));
    }
    lumps(count: number, footing: Footing, x: number, z: number, vx: number, vz: number, rise: number, palette: number = getLumpRow(footing)): void {
        const { random, particles } = this.ctx;
        for (let i = 0; i < count; i++) {
            particles.spawn(this.lump, x + random.spread(10), footing.y + 6, z + random.spread(10),
                vx * random.range(0.5, 1.2) + random.spread(40), rise * random.range(0.5, 1.1), vz * random.range(0.5, 1.2) + random.spread(40),
                1, palette);
        }
    }
    /** Lets lumps of the ground roll away, down the slope if there is one. */
    crumble(count: number, footing: Footing, x: number, z: number, vx: number, vz: number): void {
        const { random, bodies } = this.ctx;
        for (let i = 0; i < count; i++) {
            bodies.spawn(this.clump, x + random.spread(26), footing.y + 8, z + random.spread(26),
                vx * random.range(0.6, 1.3) + random.spread(20), random.range(25, 90), vz * random.range(0.6, 1.3) + random.spread(20),
                -1, getLumpRow(footing));
        }
    }
    drops(count: number, footing: Footing, x: number, z: number, vx: number, vz: number, rise: number): void {
        const { random, particles } = this.ctx;
        for (let i = 0; i < count; i++) {
            particles.spawn(this.drop, x + random.spread(10), footing.y + 4, z + random.spread(10),
                vx * random.range(0.4, 1.3) + random.spread(40), rise * random.range(0.5, 1.1), vz * random.range(0.4, 1.3) + random.spread(40),
                1, footing.waterRow);
        }
    }
    /** Something of the water that drifts over it with (vx, vz): foam, spray, a ring. */
    float(type: ParticleType, footing: Footing, x: number, z: number, vx: number = 0, vz: number = 0, lifeScale: number = 1): void {
        this.ctx.particles.spawn(type, x, footing.y + 1, z, vx, 0, vz, 1, footing.waterRow, lifeScale);
    }
    /** Call for every contact with deep water, the first one can be heard. `size` as in the signal. */
    plunge(mover: Mover, footing: Footing, x: number, z: number, size: number): void {
        const way = mover.way.last(1);
        if (way - mover.wetAt > DRY_WAY) {
            this.ctx.signals.splash.emit({ x, y: footing.y, z, size });
        }
        mover.wetAt = way;
    }
    /** Sheet of water that something throws to the side (outX, outZ). `force` as in `getForce`. */
    sheet(footing: Footing, x: number, z: number, outX: number, outZ: number, force: number = 0.7): void {
        const aim = { outX, outZ, alongX: 0, alongZ: 0 };
        for (const rib of [-RIB_GAP, 0, RIB_GAP]) {
            this.splash.fling(Matter.Water, RIB_PIECES * force ** 2, x - outZ * rib, footing.y, z + outX * rib, aim, force, footing.waterRow);
        }
    }
    /** Ring, if the water reaches far enough for one. */
    ripple(footing: Footing, x: number, z: number, isBig: boolean = false): void {
        const { y } = footing;
        const reach = isBig ? BIG_RING_REACH : RING_REACH;
        if (footing.isWater(x + reach, z, y) && footing.isWater(x - reach, z, y) &&
            footing.isWater(x, z + reach, y) && footing.isWater(x, z - reach, y)) {
            this.float(isBig ? this.bigRing : this.ring, footing, x, z);
        }
    }
    /** Piece of a wave that runs along (dirX, dirZ) and moves with (vx, vz). */
    crest(footing: Footing, x: number, z: number, dirX: number, dirZ: number, vx: number, vz: number, lifeScale: number = 1): void {
        this.float(this.crests[getAngle(dirX, dirZ)], footing, x, z, vx, vz, lifeScale);
    }
    /** Flame behind something that points to (dirX, dirZ) and moves with (vx, vy, vz). */
    burn(x: number, y: number, z: number, dirX: number, dirZ: number, vx: number, vy: number, vz: number, size: number = 1): void {
        const { burners, ctx: { particles } } = this;
        if (viewFrame.isSolid) {
            particles.spawnAimed(this.engineFire, x, y, z, -dirX, 0, -dirZ, vx, vy, vz, size);
        }
        else {
            particles.spawn(burners[getAngle(dirX, dirZ, burners.length)], x, y, z, vx, vy, vz);
        }
    }
    /** Flame that keeps something in the air which moves with (vx, vy, vz). */
    hover(x: number, y: number, z: number, vx: number, vy: number, vz: number, dirX = 0, dirY = -1, dirZ = 0): void {
        const { particles } = this.ctx;
        if (viewFrame.isSolid) {
            particles.spawnAimed(this.engineFire, x, y, z, dirX, dirY, dirZ, vx, vy, vz, HOVER_FIRE);
        }
        else {
            particles.spawn(this.jet, x, y, z, vx, vy, vz);
        }
    }
    /** One contact of a sole or track with the ground, with a print of whatever sticks to it. `spacing` as in `Soles`. */
    smear(soles: Soles, side: number, spacing: number, sprite: SpriteRef, footing: Footing, x: number, z: number, dirX: number, dirZ: number): void {
        const kind = soles.touch(side, footing, spacing);
        if (kind === Smear.Water || kind === Smear.Snow) {
            this.splash.addTrace(kind, sprite, footing, x, z, dirX, dirZ, 1 - soles.strength);
        }
        else if (kind !== undefined && !(kind === Smear.Mud && isWiped(footing))) {
            const [seconds, coverage] = SMEARS[kind];
            this.prints.add(sprite, footing.tones.smears[kind], x, footing.y, z, dirX, dirZ,
                kind === Smear.Mud ? this.rinsed(seconds) : seconds, coverage, 1 - soles.strength);
        }
    }
    dispose(): void {
        this.prints.dispose();
    }
    private rinsed(seconds: number): number {
        return seconds * (1 - (1 - RINSED) * this.ctx.weather.rain);
    }
    private splat(x: number, y: number, z: number): void {
        if (this.ctx.random.chance(STICKY) && this.ctx.terrain.mudAt(x, z) < SWALLOWS && !this.footing.isWater(x, z, y)) {
            this.prints.addSpot(this.sprites.blot, this.footing.tones.mud, x, y, z, this.rinsed(SPOT_SECONDS));
        }
    }
}
/** Tall or wet grass wipes the mud off: it falls between the blades, and no print lies on top of them. */
function isWiped({ surface, wet }: Footing): boolean {
    return surface === Surface.Grass && (viewFrame.isSolid || wet >= 0.5);
}
/** Turf has the grass on it as long as it is dry. */
function getLumpRow({ mud, surface, row, dustRow }: Footing): number {
    return surface === Surface.Grass && !mud ? dustRow : row;
}
