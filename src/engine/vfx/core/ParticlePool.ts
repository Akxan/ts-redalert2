import { GRAVITY } from "@/engine/view3d/things/proportions";
import { airField, type Flow } from "../air/AirField";
import { flameWind } from "../air/FlameWind";
import type { GroundModel } from "./GroundModel";
import { NEUTRAL_TINT, type LightGrid } from "./LightGrid";
import { CloudKind, Drop, Shine, Thrown } from "./cloudShader";
import { BatchMode, createCloudLook, createSpot, NEARER_PER_DEPTH, PIXEL_IN_WORLD, PIXEL_RISE, SpriteFlag, type SpriteBatch } from "./SpriteBatch";
import type { SpriteRef } from "./SpriteBank";
import { Family, type VfxPalette } from "./VfxPalette";
import type { VfxRandom } from "./VfxRandom";
import { viewFrame } from "./ViewFrame";
import type { ViewWindow } from "./ViewWindow";
export enum Animation {
    /** The frames are spread over the lifetime. */
    Life = 0,
    /** The frames repeat with `fps`. */
    Loop = 1,
    /** Every particle keeps one random frame. */
    Still = 2
}
export enum GroundRule {
    Ignore = 0,
    Die = 1,
    Stop = 2,
    Bounce = 3
}
/** What a particle of dust is in the 3D view: a cloud of this radius in world units, see `DustClouds`. */
export interface DustLook {
    readonly radius: number;
    /** 0.5 = a veil, 3 = nearly nothing is seen through its middle. */
    readonly thickness: number;
    /** 0 = dust, 1 = sand, 2 = ash, 3 = heavy with rubble. */
    readonly grain?: number;
    /** Takes the place of something thinner when there is no room. */
    readonly isNeeded?: boolean;
}
export interface DustTaker {
    /** @returns False if it has to be drawn as a picture */
    take(look: DustLook, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, palette: number): boolean;
}
export interface ParticleOptions {
    sprite: SpriteRef;
    /** Palette rows, spread evenly over the lifetime. */
    palettes: readonly number[];
    /** Shortest and longest lifetime in seconds. */
    life: readonly [number, number];
    mode?: BatchMode;
    /** Darkened and coloured by the map lighting. Off for everything that glows. */
    lit?: boolean;
    /** Screen pixels per sprite pixel. Use whole numbers. */
    size?: number;
    /** Share of the pixels that are drawn, or strength of a light, spread evenly over the lifetime, in between is interpolated. */
    coverage?: readonly number[];
    animation?: Animation;
    fps?: number;
    /**
     * World units per second squared, downwards. Negative values make it rise.
     * More than the real one only says how high it gets: it takes the same way, but no longer than things fall in life.
     */
    gravity?: number;
    /** Share of the speed lost per second, roughly. */
    drag?: number;
    /** How much it is carried along by the wind and all other air that moves, 0 to 1. What has none has a weight: gusts and explosions only push it. */
    wind?: number;
    /** Random push in world units per second squared. */
    jitter?: number;
    ground?: GroundRule;
    bounce?: number;
    /** Extra pixels towards the viewer for the depth test. */
    nearer?: number;
    /** Starts with a random rotation. */
    turned?: boolean;
    /** Highest rotation speed, radians per second. */
    spin?: number;
    /** Points along its flight direction. The image has to point to the right. */
    streak?: boolean;
    /** Points to where `ParticlePool.spawnAimed()` says, whichever way it flies. */
    aimed?: boolean;
    flags?: number;
    /** What the 3D view makes of it. Without this it is guessed from the colours, the size and the way it moves. */
    cloud?: CloudKind;
    /** What it consists of when that is a liquid. Without this its colours say so. */
    thrown?: Thrown;
    /** The 3D view does not show it as a thing, but adds its light to the picture. Without this it is guessed for sparks. */
    shine?: Shine;
    /** One thing that stays one: the 3D view shows no handful of finer ones instead of it. */
    single?: boolean;
    /** The 3D view makes a cloud of dust of it that the air carries along. */
    dust?: DustLook;
    /** Leaves other particles behind. */
    trail?: { type: ParticleType; perSecond: number; inherit?: number };
    onGround?: (x: number, y: number, z: number, speed: number) => void;
    /** 0 = decoration, dropped first when there are too many; 2 = always shown. */
    priority?: 0 | 1 | 2;
    /** Light and fire that somebody asks for with every frame: shown once, just where it was put, however long the frame is and whoever has a turn in it. */
    isMomentary?: boolean;
}
/**
 * Share of the difference to the speed of the air that a particle takes over in a second. For what falls that is gravity / the speed at which it
 * falls evenly: an ember or a flake takes 0.1 s, a drop of water one second. Without a drag of its own it is that of drops and chips.
 */
const LIGHT_PACE = 8;
const HEAVY_PACE = 0.7;
const PACES = [1, 10] as const;
/** So often per second a particle asks how the air moves around it, not in every frame, and the most frames that pass until it does. */
const ASKS = 15;
const MOST_ROUNDS = 8;
/** Seconds after the last breath of air in which particles come to rest. */
const HUSH = 1.2;
/** What follows the wind at least that well is a cloud or a shred: it comes apart in tufts, a dither pattern would show as a chequer. */
const AIRY = 0.5;
/** Particle description with all defaults filled in. */
export class ParticleType {
    readonly sprite: SpriteRef;
    readonly palettes: readonly number[];
    readonly lifeMin: number;
    readonly lifeMax: number;
    readonly mode: BatchMode;
    readonly lit: boolean;
    readonly size: number;
    readonly coverage: readonly number[];
    readonly animation: Animation;
    readonly fps: number;
    readonly gravity: number;
    readonly drag: number;
    readonly wind: number;
    readonly jitter: number;
    readonly ground: GroundRule;
    readonly bounce: number;
    readonly nearer: number;
    readonly turned: boolean;
    readonly spin: number;
    readonly streak: boolean;
    readonly aimed: boolean;
    readonly flags: number;
    /** The classic view cannot let things fade: they are torn into shreds, a dither pattern would show as a chequer. */
    readonly classicFlags: number;
    readonly cloud?: CloudKind;
    readonly dust?: DustLook;
    readonly thrown?: Thrown;
    readonly trail?: { type: ParticleType; perSecond: number; inherit: number };
    readonly onGround?: (x: number, y: number, z: number, speed: number) => void;
    readonly priority: number;
    readonly isMomentary: boolean;
    /** The 3D view shows some finer ones in the place of one: crumbs, drops, chips. */
    readonly isCrumb: boolean;
    /** What it is in the 3D view with the colours of each `Family`, NOTHING if it is a thing with a solid surface. */
    private readonly kinds: readonly number[];
    /** The same for what shines, NOTHING if it does not. */
    private readonly shines: readonly number[];
    /** Share of a second that passes for it in one second. */
    readonly pace: number;
    /** How soon it goes along with the air, see `LIGHT_PACE`. 0 for light and for what stays where it was made. */
    readonly airPace: number;
    /** Nothing but the ground moves it once it lies there, and nobody wants to hear of it again. */
    readonly rests: boolean;
    /** For the step of the frame all of a kind keep the same share of their speed. */
    private step = 0;
    private kept = 1;
    constructor(options: ParticleOptions) {
        this.sprite = options.sprite;
        this.palettes = options.palettes;
        this.lifeMin = options.life[0];
        this.lifeMax = options.life[1];
        this.mode = options.mode ?? BatchMode.Solid;
        this.lit = options.lit ?? this.mode === BatchMode.Solid;
        this.size = options.size ?? 1;
        this.coverage = options.coverage ?? [1];
        this.animation = options.animation ?? Animation.Life;
        this.fps = options.fps ?? 10;
        this.gravity = options.gravity ?? 0;
        this.drag = options.drag ?? 0;
        this.wind = options.wind ?? 0;
        this.jitter = options.jitter ?? 0;
        this.ground = options.ground ?? GroundRule.Ignore;
        this.bounce = options.bounce ?? 0.4;
        this.nearer = options.nearer ?? 0;
        this.turned = options.turned ?? false;
        this.spin = options.spin ?? 0;
        this.streak = options.streak ?? false;
        this.aimed = options.aimed ?? false;
        this.flags = options.flags ?? (this.wind >= AIRY ? SpriteFlag.Torn : SpriteFlag.None);
        this.classicFlags = this.flags | SpriteFlag.Snowed;
        this.cloud = options.cloud;
        this.dust = options.dust;
        this.thrown = options.thrown;
        this.trail = options.trail && { inherit: 0, ...options.trail };
        this.onGround = options.onGround;
        this.priority = options.priority ?? 1;
        this.isMomentary = options.isMomentary ?? false;
        this.isCrumb = this.mode === BatchMode.Solid && !this.streak && !this.trail && !options.flags && !options.single && Math.max(...this.sprite.w, ...this.sprite.h) <= CRUMB_PIXELS;
        this.kinds = FAMILIES.map((family) => this.guessKind(family));
        this.shines = FAMILIES.map((family) => options.shine ?? this.guessShine(family));
        this.pace = this.gravity > GRAVITY ? Math.sqrt(GRAVITY / this.gravity) : 1;
        this.airPace = this.mode === BatchMode.Light || this.aimed ? 0 : !this.wind ? HEAVY_PACE
            : Math.min(PACES[1], Math.max(PACES[0], this.gravity > 0 && this.drag ? (GRAVITY * this.drag) / this.gravity : LIGHT_PACE));
        this.rests = this.ground >= GroundRule.Stop && !this.wind && !this.jitter && !this.trail && !this.onGround;
    }
    /** Share of its speed that the air leaves it in so many seconds. */
    keep(seconds: number): number {
        if (seconds !== this.step) {
            this.step = seconds;
            this.kept = Math.exp(-this.drag * seconds);
        }
        return this.kept;
    }
    getKind(family: Family): number {
        return this.kinds[family];
    }
    getShine(family: Family): number {
        return this.shines[family];
    }
    private guessKind(family: Family): number {
        const isAiry = this.wind >= AIRY;
        if (this.cloud === undefined && this.isCrumb && !isAiry && (family === Family.Water || family === Family.Blood || (family === Family.Air && this.gravity > 0))) {
            return CloudKind.Liquid;
        }
        if (family === Family.None || this.animation === Animation.Still || this.mode === BatchMode.Light) {
            return NOTHING;
        }
        if (this.cloud !== undefined) {
            return this.cloud;
        }
        const width = Math.max(...this.sprite.w), height = Math.max(...this.sprite.h), isLoop = this.animation === Animation.Loop;
        const isLarge = width >= CLOUD_PIXELS && height >= CLOUD_PIXELS / 2 && Math.max(width, height) > CRUMB_PIXELS;
        if (this.mode === BatchMode.Glow) {
            // Mist that only brightens the picture would look like a stain of light.
            return isLarge && (family === Family.Air || family === Family.Water) ? CloudKind.Puff : NOTHING;
        }
        switch (family) {
            case Family.Fire:
                return height >= width * (isLoop ? 0.8 : 1.3) && height >= CLOUD_PIXELS / 2 + 1 ? CloudKind.Flame : isLarge ? isLoop ? CloudKind.Shape : CloudKind.Puff : NOTHING;
            case Family.Water:
            case Family.Blood:
                return this.streak ? CloudKind.Liquid : isAiry && isLarge ? family === Family.Blood ? CloudKind.Puff : CloudKind.Water
                    : height <= width * FLAT && width >= CLOUD_PIXELS / 2 && !this.gravity ? CloudKind.Foam : isLarge ? CloudKind.Water : NOTHING;
            default:
                return isLarge || (isAiry && width >= CLOUD_PIXELS / 2 && height >= CLOUD_PIXELS / 4) ? CloudKind.Puff : NOTHING;
        }
    }
    /** Tiny things and lines in the colours of fire or lightning are sparks, unless the light of the map falls on them. */
    private guessShine(family: Family): number {
        const width = Math.max(...this.sprite.w), height = Math.max(...this.sprite.h);
        const isSpark = this.streak ? width >= height * SPARK_LENGTH : Math.max(width, height) <= SPARK_PIXELS;
        const isHot = this.mode === BatchMode.Glow || (this.mode === BatchMode.Solid && !this.lit && (family === Family.Fire || family === Family.Electric));
        return isSpark && isHot && family !== Family.None ? Shine.Trace : NOTHING;
    }
}
export interface Wind {
    x: number;
    z: number;
}
const TURN_STEPS = 16 / (Math.PI * 2);
/** Sprites up to this size are crumbs. */
const CRUMB_PIXELS = 9;
/** From this width on, or half of it for what floats in the air, something is a cloud if its colours are those of one. */
const CLOUD_PIXELS = 8;
/** What is lower than this share of its width lies on the water. */
const FLAT = 0.65;
/** A spark without a direction is not larger than this, one with a direction at least so many times as long as wide. */
const SPARK_PIXELS = 3;
const SPARK_LENGTH = 3;
const NOTHING = -1;
const FAMILIES = [Family.None, Family.Air, Family.Fire, Family.Water, Family.Blood, Family.Electric];
/** How many finer ones there are instead of one, their size, and how far they are apart, in sizes of the one: at first and per second. */
const FINER = 3;
const FINER_SIZE = 0.5;
const APART = 0.45;
const PARTING = 1.1;
/** The turn from one of them to the next. */
const STEP_COS = Math.cos(2.4);
const STEP_SIN = Math.sin(2.4);
/** What lies on the ground looks every so many frames whether that is still where it was. */
const REST_FRAMES = 4;
/** Air in world units per second that gets hold of what lies there, so that it is looked after in every frame again. */
const LIFTING = 200;
/** Decoration is refused above this share of the pool, so that hits always get through. */
const DECORATION_SHARE = 0.8;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Small short-lived things: smoke, sparks, drops. Fixed number of slots, no allocation while running. */
export class ParticlePool {
    count = 0;
    /** Takes over everything that has `ParticleOptions.dust`. */
    dust?: DustTaker;
    private limit: number;
    private x: Float32Array;
    private y: Float32Array;
    private z: Float32Array;
    private vx: Float32Array;
    private vy: Float32Array;
    private vz: Float32Array;
    /** The air around it: for what floats what it has taken over besides the wind in the open, for the rest all of it. */
    private airX: Float32Array;
    private airY: Float32Array;
    private airZ: Float32Array;
    private age: Float32Array;
    private life: Float32Array;
    private turn: Float32Array;
    private spin: Float32Array;
    private clock: Float32Array;
    private variant: Uint8Array;
    private size: Float32Array;
    private palette: Int16Array;
    private types: ParticleType[] = [];
    /** Whether any of them is only there for this frame. */
    private hasMomentary = false;
    /** Slot of the last one that was added. */
    private latest = 0;
    private round = 0;
    /** Seconds since the last breath of air. */
    private hush = HUSH;
    private frame = 0;
    private readonly look = createCloudLook(CloudKind.Puff);
    private readonly spot = createSpot();
    constructor(readonly capacity: number, private ground: GroundModel, private light: LightGrid,
        private view: ViewWindow, private wind: Wind, private random: VfxRandom, private colors?: Pick<VfxPalette, "familyOf">) {
        this.limit = capacity;
        this.x = new Float32Array(capacity);
        this.y = new Float32Array(capacity);
        this.z = new Float32Array(capacity);
        this.vx = new Float32Array(capacity);
        this.vy = new Float32Array(capacity);
        this.vz = new Float32Array(capacity);
        this.airX = new Float32Array(capacity);
        this.airY = new Float32Array(capacity);
        this.airZ = new Float32Array(capacity);
        this.age = new Float32Array(capacity);
        this.life = new Float32Array(capacity);
        this.turn = new Float32Array(capacity);
        this.spin = new Float32Array(capacity);
        this.clock = new Float32Array(capacity);
        this.variant = new Uint8Array(capacity);
        this.size = new Float32Array(capacity);
        this.palette = new Int16Array(capacity);
    }
    setLimit(limit: number): void {
        this.limit = Math.min(limit, this.capacity);
        while (this.count > this.limit) {
            this.remove(this.count - 1);
        }
    }
    /**
     * @param size Multiplies the size of the type
     * @param palette Palette row to use instead of the ones of the type
     * @param lifeScale Multiplies the lifetime
     */
    spawn(type: ParticleType, x: number, y: number, z: number, vx: number = 0, vy: number = 0, vz: number = 0,
        size: number = 1, palette: number = -1, lifeScale: number = 1): boolean {
        if (type.dust && this.dust?.take(type.dust, x, y, z, vx, vy, vz, size, palette < 0 ? type.palettes[0] : palette)) {
            return false;
        }
        let i = this.count;
        if (type.priority === 0 && i >= this.limit * DECORATION_SHARE) {
            return false;
        }
        if (i >= this.limit) {
            i = type.priority === 2 ? this.findReplaceable() : -1;
            if (i < 0) {
                return false;
            }
        }
        else {
            this.count++;
        }
        const random = this.random;
        this.hasMomentary ||= type.isMomentary;
        this.latest = i;
        this.types[i] = type;
        this.x[i] = x;
        this.y[i] = y;
        this.z[i] = z;
        this.vx[i] = vx;
        this.vy[i] = vy;
        this.vz[i] = vz;
        this.airX[i] = this.airY[i] = this.airZ[i] = 0;
        this.age[i] = 0;
        this.life[i] = Math.max(0.01, random.range(type.lifeMin, type.lifeMax) * lifeScale);
        this.turn[i] = type.turned ? random.next() * Math.PI * 2 : 0;
        this.spin[i] = type.spin ? random.spread(type.spin) : 0;
        this.clock[i] = random.next();
        this.size[i] = type.size * size;
        this.palette[i] = palette;
        this.variant[i] = type.animation === Animation.Still
            ? random.int(0, type.sprite.frames * type.sprite.variants - 1)
            : random.int(0, type.sprite.variants - 1) * type.sprite.frames;
        return true;
    }
    /** For what does not point to where it flies: flames of an engine point to (aimX, aimY, aimZ) and stay behind it. */
    spawnAimed(type: ParticleType, x: number, y: number, z: number, aimX: number, aimY: number, aimZ: number,
        vx: number, vy: number, vz: number, size: number = 1, lifeScale: number = 1): boolean {
        const isThere = this.spawn(type, x, y, z, vx, vy, vz, size, -1, lifeScale);
        if (isThere) {
            this.turn[this.latest] = Math.atan2(aimZ, aimX);
            this.spin[this.latest] = Math.atan2(aimY, Math.hypot(aimX, aimZ));
        }
        return isThere;
    }
    /** Takes away what was only there for the last frame, before anybody asks for it anew. While the match stands still nobody asks, and it stays. */
    startFrame(): void {
        if (!this.hasMomentary) {
            return;
        }
        this.hasMomentary = false;
        for (let i = this.count - 1; i >= 0; i--) {
            if (this.types[i].isMomentary) {
                this.remove(i);
            }
        }
    }
    update(seconds: number): void {
        const { x, y, z, vx, vy, vz, airX, airY, airZ, age, life, types, ground, wind, random } = this;
        this.hush = airField.isStill ? Math.min(HUSH, this.hush + seconds) : 0;
        const isBlown = this.hush < HUSH, rounds = Math.min(MOST_ROUNDS, Math.max(1, Math.round(1 / (ASKS * Math.max(0.001, seconds)))));
        const round = (this.round = (this.round + 1) % rounds), frame = (this.frame = (this.frame + 1) % REST_FRAMES);
        for (let i = 0; i < this.count;) {
            if (types[i].isMomentary) {
                i++;
                continue;
            }
            const dt = seconds * types[i].pace;
            age[i] += dt;
            if (age[i] >= life[i]) {
                this.remove(i);
                continue;
            }
            const type = types[i], isFloating = type.wind > 0;
            // What has just been thrown may stand still for a moment as well.
            const isLying = type.rests && vy[i] === 0 && vx[i] === 0 && vz[i] === 0 && age[i] > dt * 1.5;
            if (isLying && (i + frame) % REST_FRAMES && !(isBlown && type.airPace && Math.abs(airX[i]) + Math.abs(airY[i]) + Math.abs(airZ[i]) > LIFTING)) {
                i++;
                continue;
            }
            if (isBlown && type.airPace && (isLying || (i + round) % rounds === 0 || age[i] <= dt)) {
                this.feel(i, type, dt * rounds);
            }
            if (type.drag) {
                const keep = type.keep(dt);
                vx[i] *= keep;
                vy[i] *= keep;
                vz[i] *= keep;
                if (isBlown && !isFloating) {
                    vx[i] += airX[i] * (1 - keep);
                    vy[i] += airY[i] * (1 - keep);
                    vz[i] += airZ[i] * (1 - keep);
                }
            }
            else if (isBlown && !isFloating && type.airPace) {
                this.push(i, dt);
            }
            if (type.jitter) {
                vx[i] += random.spread(type.jitter) * dt;
                vy[i] += random.spread(type.jitter) * dt;
                vz[i] += random.spread(type.jitter) * dt;
            }
            vy[i] -= type.gravity * dt;
            if (isFloating) {
                x[i] += (vx[i] + (wind.x + airX[i]) * type.wind) * dt;
                y[i] += (vy[i] + airY[i] * type.wind) * dt;
                z[i] += (vz[i] + (wind.z + airZ[i]) * type.wind) * dt;
            }
            else {
                x[i] += vx[i] * dt;
                y[i] += vy[i] * dt;
                z[i] += vz[i] * dt;
            }
            if (!type.aimed) {
                this.turn[i] += this.spin[i] * dt;
            }
            if (type.ground !== GroundRule.Ignore && vy[i] <= 0) {
                const floor = ground.floorY(x[i], z[i], y[i]);
                if (y[i] <= floor) {
                    y[i] = floor;
                    const speed = -vy[i];
                    type.onGround?.(x[i], floor, z[i], speed);
                    if (type.ground === GroundRule.Die || ground.isAwash(x[i], z[i], floor)) {
                        this.remove(i);
                        continue;
                    }
                    const bounce = type.ground === GroundRule.Bounce && speed > 60 ? type.bounce : 0;
                    vy[i] = speed * bounce;
                    vx[i] *= bounce ? 0.6 : 0;
                    vz[i] *= bounce ? 0.6 : 0;
                    this.spin[i] *= bounce ? 0.6 : 0;
                }
            }
            if (type.trail) {
                this.clock[i] += type.trail.perSecond * dt;
                while (this.clock[i] >= 1) {
                    this.clock[i] -= 1;
                    const { type: child, inherit } = type.trail;
                    this.spawn(child, x[i], y[i], z[i], vx[i] * inherit, vy[i] * inherit, vz[i] * inherit);
                }
            }
            i++;
        }
    }
    /** Asks how the air moves around a particle. */
    private feel(i: number, type: ParticleType, seconds: number): void {
        const { x, y, z, airX, airY, airZ, wind } = this;
        airField.extraAt(x[i], y[i], z[i], flow, type.gravity < 0);
        if (type.wind > 0) {
            const near = 1 - Math.exp(-type.airPace * seconds);
            airX[i] += (flow.x - airX[i]) * near;
            airY[i] += (flow.y - airY[i]) * near;
            airZ[i] += (flow.z - airZ[i]) * near;
        }
        else {
            airX[i] = flow.x + wind.x;
            airY[i] = flow.y;
            airZ[i] = flow.z + wind.z;
        }
    }
    /** The air takes along what flies without a drag of its own, but never faster than it moves itself. */
    private push(i: number, dt: number): void {
        const { vx, vy, vz, airX, airY, airZ } = this, x = airX[i], y = airY[i], z = airZ[i], force = x * x + y * y + z * z;
        if (force > 1) {
            const share = HEAVY_PACE * dt * Math.max(0, 1 - (vx[i] * x + vy[i] * y + vz[i] * z) / force);
            vx[i] += x * share;
            vy[i] += y * share;
            vz[i] += z * share;
        }
    }
    /** @param ahead Seconds since the last `update`, in which everything has gone straight on */
    draw(solid: SpriteBatch, glow: SpriteBatch, lights: SpriteBatch, ahead = 0): void {
        const { vx, vy, vz, airX, airY, airZ, wind, age, life, view, light, ground, look, spot } = this, { isSolid } = viewFrame;
        for (let i = 0; i < this.count; i++) {
            const type = this.types[i];
            const size = this.size[i];
            let x = this.x[i], y = this.y[i], z = this.z[i];
            if (ahead && !type.isMomentary) {
                const way = ahead * type.pace, carried = type.wind > 0 ? type.wind : 0;
                x += (vx[i] + (carried && (wind.x + airX[i]) * carried)) * way;
                y += (vy[i] + airY[i] * carried) * way;
                z += (vz[i] + (carried && (wind.z + airZ[i]) * carried)) * way;
            }
            if (!view.contains(x, y, z, 32 * size + 16)) {
                continue;
            }
            const progress = age[i] / life[i];
            const sprite = type.sprite;
            const first = this.variant[i], { frames } = sprite;
            let image = first, next = first, share = 0;
            if (type.animation !== Animation.Still) {
                const isLoop = type.animation === Animation.Loop, frame = isLoop ? age[i] * type.fps + this.clock[i] * frames : progress * frames;
                const whole = Math.floor(frame);
                share = frame - whole;
                image += isLoop ? whole % frames : whole;
                next += isLoop ? (whole + 1) % frames : Math.min(whole + 1, frames - 1);
            }
            const height = sprite.h[image] * size;
            const below = ground.depthBelow(x, y, z);
            if (ground.isBehindBank(x, z, below, height * PIXEL_RISE)) {
                continue;
            }
            const palettes = type.palettes;
            const palette = this.palette[i] >= 0
                ? this.palette[i]
                : palettes[palettes.length > 1 ? Math.floor(progress * palettes.length) : 0];
            const isPointed = type.streak || type.aimed, flat = type.aimed ? Math.cos(this.spin[i]) : 0;
            const wayX = type.aimed ? Math.cos(this.turn[i]) * flat : vx[i], wayY = type.aimed ? Math.sin(this.spin[i]) : vy[i];
            const wayZ = type.aimed ? Math.sin(this.turn[i]) * flat : vz[i];
            const right = isPointed ? view.toScreenX(wayX, wayZ) : 0, down = isPointed ? view.toScreenY(wayX, wayY, wayZ) : 0;
            const turn = isPointed ? Math.atan2(down, right) : Math.round(this.turn[i] * TURN_STEPS) / TURN_STEPS;
            const coverage = sampleKeys(type.coverage, progress);
            const tint = type.lit ? light.tintAt(x, z) : NEUTRAL_TINT;
            const nearer = type.nearer + height * 0.5 + below * NEARER_PER_DEPTH;
            const family = isSolid && this.colors ? this.colors.familyOf(palette) : Family.None;
            const shine = isSolid ? type.getShine(family) : NOTHING, kind = shine !== NOTHING ? shine : type.getKind(family);
            spot.image = image;
            spot.palette = palette;
            spot.x = x;
            spot.y = y;
            spot.z = z;
            spot.size = size;
            spot.rotation = turn;
            spot.coverage = coverage;
            spot.tint = tint;
            spot.nearer = nearer;
            spot.flags = isSolid ? type.flags : type.classicFlags;
            if (kind !== NOTHING) {
                look.kind = kind;
                look.image = image;
                look.next = next;
                look.share = share;
                look.age = progress;
                look.time = age[i];
                look.seed = (life[i] * 9973) & 255;
                look.length = isPointed ? Math.sqrt(right * right + down * down) * PIXEL_IN_WORLD / Math.max(Math.sqrt(wayX * wayX + wayY * wayY + wayZ * wayZ), 0.001) : 1;
                spot.palette = this.blendPalettes(i, progress, palette);
                if (kind === CloudKind.Liquid && shine === NOTHING) {
                    look.heat = type.thrown ?? (family === Family.Water ? Thrown.Clear : family === Family.Blood ? Thrown.Thick : Thrown.Crumbs);
                }
                else if (shine === Shine.Crown) {
                    look.heat = type.gravity > 0 ? Drop.Falls : type.flags & SpriteFlag.Ground ? Drop.Rings : Drop.Bursts;
                }
                const batch = shine === NOTHING ? solid : glow;
                if (kind === CloudKind.Flame && shine === NOTHING) {
                    // Its foot stays where it is, the air has the rest.
                    const pose = flameWind.lean(x, y, z, sprite.lift * size * PIXEL_RISE, look.seed);
                    look.length = pose.length;
                    spot.x += pose.x;
                    spot.y += pose.y;
                    spot.z += pose.z;
                    spot.rotation = pose.turn;
                }
                const index = batch.addSpot(sprite, spot);
                if (index >= 0) {
                    batch.paint(index, sprite, look);
                }
                continue;
            }
            const batch = type.mode === BatchMode.Glow ? glow : type.mode === BatchMode.Solid ? solid : lights;
            if (type.isCrumb && isSolid) {
                const apart = height * PIXEL_IN_WORLD * (APART + PARTING * age[i]), angle = this.clock[i] * 40;
                let across = Math.cos(angle), along = Math.sin(angle);
                spot.size = size * FINER_SIZE;
                spot.flags = SpriteFlag.None;
                for (let part = 0; part < FINER; part++) {
                    const way = apart * (0.35 + 0.65 * ((part * 0.618 + this.clock[i] * 7) % 1)), before = across;
                    spot.x = x + across * way;
                    spot.z = z + along * way;
                    spot.rotation = turn + part;
                    batch.addSpot(sprite, spot);
                    across = before * STEP_COS - along * STEP_SIN;
                    along = before * STEP_SIN + along * STEP_COS;
                }
                continue;
            }
            batch.addSpot(sprite, spot);
        }
    }
    /** What burns first and smokes then has a while in between. @returns the row it comes from, the look knows the one it turns into */
    private blendPalettes(i: number, progress: number, palette: number): number {
        const { look } = this, { palettes } = this.types[i];
        if (this.palette[i] >= 0 || palettes.length < 2) {
            look.row = palette;
            look.change = 0;
            look.heat = this.heatOf(palette);
            return palette;
        }
        const last = palettes.length - 1, at = Math.min(last, Math.max(0, progress * palettes.length - 0.5)), before = Math.min(last - 1, Math.floor(at));
        look.row = palettes[before + 1];
        look.change = at - before;
        look.heat = this.heatOf(palettes[before]) * (1 - look.change) + this.heatOf(palettes[before + 1]) * look.change;
        return palettes[before];
    }
    private heatOf(row: number): number {
        return this.colors?.familyOf(row) === Family.Fire ? 1 : 0;
    }
    clear(): void {
        this.count = 0;
        this.types.length = 0;
    }
    private remove(i: number): void {
        const last = --this.count;
        if (i !== last) {
            this.x[i] = this.x[last];
            this.y[i] = this.y[last];
            this.z[i] = this.z[last];
            this.vx[i] = this.vx[last];
            this.vy[i] = this.vy[last];
            this.vz[i] = this.vz[last];
            this.airX[i] = this.airX[last];
            this.airY[i] = this.airY[last];
            this.airZ[i] = this.airZ[last];
            this.age[i] = this.age[last];
            this.life[i] = this.life[last];
            this.turn[i] = this.turn[last];
            this.spin[i] = this.spin[last];
            this.clock[i] = this.clock[last];
            this.variant[i] = this.variant[last];
            this.size[i] = this.size[last];
            this.palette[i] = this.palette[last];
            this.types[i] = this.types[last];
        }
    }
    private findReplaceable(): number {
        for (let attempt = 0; attempt < 8; attempt++) {
            const i = this.random.int(0, this.count - 1);
            if (this.types[i].priority < 2) {
                return i;
            }
        }
        return -1;
    }
}
/** Value between evenly spaced keys. */
export function sampleKeys(keys: readonly number[], progress: number): number {
    const last = keys.length - 1;
    if (last === 0) {
        return keys[0];
    }
    const position = Math.min(1, Math.max(0, progress)) * last;
    const index = Math.min(last - 1, Math.floor(position));
    return keys[index] + (keys[index + 1] - keys[index]) * (position - index);
}
