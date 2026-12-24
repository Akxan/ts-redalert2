import { WATER_DROP } from "@/engine/view3d/ground/waterShader";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import { AirKind, type Flow } from "../air/AirField";
import type { AirSource } from "../air/AirSource";
import { COLUMN } from "../air/rotor";
import { CloudKind, Thrown } from "../core/cloudShader";
import { GroundRule, ParticleType, type ParticleOptions } from "../core/ParticlePool";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import { createBlankSprite } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { Touches, type Touch } from "../terrain/water/touches";
import { waterAir } from "../terrain/water/WaterAir";
import { toPlace, type Place } from "../weather/places";
import { Bank, type Coastline } from "./Coastline";
/** World units per second of air that begins to tear water off the waves, 9 m/s, and of air in which it flies as thick as it can, 24 m/s. */
const TEARS = [460, 1230] as const;
/** Below a strong rotor with long blades: drops, veils that run outwards and clouds of mist per second, for a device of level High. */
const DROPS = 130;
const VEILS = 90;
const MIST = 135;
const LONG_BLADES = 185;
/** Columns from the middle of a wash between which drops and veils are torn off, and between which the mist hangs. */
const TORN = [1.2, 2.6] as const;
const HANGING = [1.7, 3.9] as const;
/** From here on the air leaves the water and carries the mist up, as a wall of so many blades. */
const RISING = 2.6;
const HIGH = 1.2;
/** The drops start with this share of the speed of the air and turn a little with the blades. */
const SET_OFF = [0.22, 0.5] as const;
const SWIRL = 0.18;
/** What is so small and so low is no rotor but the cushion of a hovercraft: longest radius and highest place in world units. */
const CUSHION = { radius: 100, height: 60 } as const;
/** Streaks and clouds per second that escape below its skirt on the spot, how much more of them at full speed, and what that is in world units per second. */
const SKIRT = { veils: 32, mist: 16, haste: 1.1, speed: 420 } as const;
/** So many rotors get all of it, more of them share it. */
const ROTORS = 3;
/** Things per tile that the front of an explosion throws up, and at most in one frame. */
const FRONT_DROPS = 17;
const FRONT_MIST = 12;
const MOST_DROPS = 30;
const MOST_MIST = 16;
/** The same for all fronts together. */
const MOST_THROWN = 100;
/** Fireball that sweeps the water with all its might, in world units. */
const GREAT_BLAST = 170;
/** World units per second of the fastest water that it throws, along the water and upwards. */
const THROWN = [950, 430] as const;
/** Drops per second that the gas of a jet throws up where it meets the water, and world units per second of it that throw them as high as they get. */
const SKIMMED = 260;
const JET_STORM = 1000;
/** In a full storm and per second in the whole view: crests that the wind tears, and places that are asked whether surf breaks there. */
const CRESTS = 260;
const SHORES = 3800;
/** World units of open water that the wind needs to raise waves that break. */
const LEE = 420;
/** World units from the bank within which the surf is torn, and how far behind that has to be land. */
const SURF = 95;
const BEACH = 130;
/** Seconds between two breakers, and world units along the shore after which others have their turn. */
const BREAKER_SECONDS = 3.4;
const BREAKER_WIDTH = 520;
/** How much higher it is thrown at a wall or a cliff. */
const SLAP = 1.8;
/** Share of the breakers of a storm from which a flake of foam is blown over the beach. */
const FLAKES = 0.3;
/** Radius of a fire that no burning house reaches, only the glowing hole and the stem of a nuclear cloud: up to so many radii from there the water steams. */
const GREAT_FIRE = 290;
const STEAMING = 2.6;
/** Clouds of steam per second in the beginning, and world units per second of the hot air that belong to that. Its speed grows with the fourth root of the heat. */
const STEAM = 30;
const HOT = 1000;
/** Drops per second around the foot of a tornado, and radius of its wall as a share of its reach. */
const SPOUT = 300;
const WALL = 0.22;
const TAU = Math.PI * 2;
const soft = (from: number, to: number, value: number) => {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
};
/** Lumps of foam take their light from the tone of their image: this one is nearly white. */
const createFoamSprite = (name: string, width: number, height: number) => {
    const sprite = createBlankSprite(name, width, height);
    sprite.tone.fill(6.4);
    return sprite;
};
/** Seconds that something flies which leaves the water at this many world units per second. */
const getFlightTime = (rise: number) => (2 * rise) / GRAVITY;
/**
 * Water that moving air tears off the sea, a river or a lake: drops that fall back after a moment, and mist that goes along with the
 * air, up around a rotor and down through it again. Only in the 3D view.
 */
export class SeaSpray {
    private readonly sheet: ParticleType;
    private readonly string: ParticleType;
    private readonly bead: ParticleType;
    private readonly mist: ParticleType;
    private readonly veil: ParticleType;
    private readonly flake: ParticleType;
    private readonly touches: Touches;
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    private readonly place: Place = { x: 0, z: 0 };
    private dt = 0;
    private time = 0;
    /** Rotors above the water in this frame, and what is left of the full amount for each of them. */
    private rotors = 0;
    private share = 1;
    /** What the fronts of explosions may still throw up in this frame. */
    private left = 0;
    constructor(private readonly ctx: VfxContext, private readonly coast: Coastline) {
        const { palette, random, particles, kit, ground } = ctx;
        this.touches = new Touches(ctx.air, (x, z) => (this.distanceAt(x, z) > 0 ? ground.mapY(x, z) : NaN), (touch) => this.skim(touch));
        const flying: Omit<ParticleOptions, "sprite"> = {
            palettes: [palette.row("water")], life: [1, 1], gravity: GRAVITY, drag: 0.8, wind: 0.26, streak: true, cloud: CloudKind.Liquid,
            ground: GroundRule.Die, nearer: 2, priority: 0,
            onGround: (x, y, z) => {
                if (random.chance(0.07) && this.distanceAt(x, z) > 0) {
                    particles.spawn(kit.ripple, x, y + 1, z, 0, 0, 0, 0.6);
                }
            },
        };
        this.sheet = new ParticleType({ ...flying, sprite: createBlankSprite("seaSpray:sheet", 25, 9) });
        this.string = new ParticleType({ ...flying, sprite: createBlankSprite("seaSpray:string", 13, 5) });
        this.bead = new ParticleType({ ...flying, sprite: createBlankSprite("seaSpray:bead", 7, 4), drag: 1.2, wind: 0.34 });
        const cloud: Omit<ParticleOptions, "sprite" | "life"> = { palettes: [palette.row("steam")], cloud: CloudKind.Liquid, thrown: Thrown.Mist, priority: 0 };
        this.mist = new ParticleType({
            ...cloud, sprite: createBlankSprite("seaSpray:mist", 34, 22), life: [1.6, 3.2], drag: 1.3, wind: 0.95, gravity: -3, nearer: 20, coverage: [0.34, 0.34, 0.28, 0.2, 0.12],
        });
        this.veil = new ParticleType({
            ...cloud, sprite: createBlankSprite("seaSpray:veil", 48, 12), life: [0.45, 1], drag: 0.9, wind: 0.75, streak: true, nearer: 32, coverage: [0.5, 0.5, 0.38, 0.25],
        });
        // They tremble and hop over the sand until they fall apart.
        this.flake = new ParticleType({
            sprite: createFoamSprite("seaSpray:flake", 8, 6), palettes: [palette.row("steam")], cloud: CloudKind.Puff, life: [2.5, 6], gravity: 330, drag: 0.7, wind: 0.2,
            ground: GroundRule.Bounce, bounce: 0.35, coverage: [1, 1, 0.9, 0.7, 0], priority: 0,
        });
    }
    update(dt: number): void {
        const { air, water, weather: { whirl } } = this.ctx;
        if (!viewFrame.isSolid || !water.shore) {
            return;
        }
        this.dt = dt;
        this.time = (this.time + dt) % 3600;
        this.share = Math.min(1, ROTORS / Math.max(1, this.rotors));
        this.rotors = 0;
        this.left = MOST_THROWN;
        air.forEachWash(this.whip);
        air.forEachOf(AirKind.Blast, this.sweep);
        air.forEachOf(AirKind.Heat, this.steam);
        this.touches.update();
        if (whirl && whirl.strength > 0.05) {
            this.suck(whirl);
        }
        const { x: gusts, y: storm } = waterAir.uniforms.uGale.value;
        if (storm > 0.02 && gusts > 0) {
            this.tearCrests(storm);
            this.breakSurf(storm);
        }
    }
    /** World units to the bank, below 0 on land. */
    private distanceAt(x: number, z: number): number {
        return this.ctx.water.shore?.distanceAt(x, z) ?? -1;
    }
    /** Open water without a bridge above it. */
    private isOpen(x: number, z: number): boolean {
        return this.distanceAt(x, z) > 4 && !this.ctx.ground.hasRoof(x, z);
    }
    /** A rotor or the cushion of a hovercraft. */
    private readonly whip = (wash: Readonly<AirSource>): void => {
        const { ctx: { random, view, particles, amount }, dt, share } = this, { radius, floor, rush, reach } = wash;
        const x = wash.x + wash.lagX, z = wash.z + wash.lagZ, force = soft(TEARS[0], TEARS[1], rush);
        if (radius < CUSHION.radius && wash.y - floor < CUSHION.height) {
            this.skirt(wash);
            return;
        }
        if (force <= 0 || this.distanceAt(x, z) < -reach || !view.contains(x, floor, z, reach / PIXEL_IN_WORLD)) {
            return;
        }
        this.rotors++;
        const wide = COLUMN * radius, size = Math.min(1.3, radius / LONG_BLADES);
        for (let i = amount((DROPS + VEILS) * force * size * share * dt); i > 0; i--) {
            const turn = random.next() * TAU, right = Math.cos(turn), down = Math.sin(turn), far = wide * random.range(TORN[0], TORN[1]);
            const atX = x + right * far, atZ = z + down * far;
            if (!this.isOpen(atX, atZ)) {
                continue;
            }
            const pace = rush * random.range(SET_OFF[0], SET_OFF[1]), vx = (right - down * SWIRL) * pace, vz = (down + right * SWIRL) * pace, isVeil = random.next() * (DROPS + VEILS) < VEILS;
            if (isVeil) {
                particles.spawn(this.veil, atX, this.levelAt(atX, atZ) + random.range(6, 20), atZ, vx, random.range(8, 40), vz, random.range(0.6, 1.4) * (0.6 + 0.4 * size));
            }
            else {
                this.throw(random.chance(0.35) ? this.string : this.bead, atX, atZ, vx, 35 + (40 + 150 * force) * random.next() ** 1.5, vz, random.range(0.7, 1.3) * (0.7 + 0.3 * size));
            }
        }
        for (let i = amount(MIST * force * force * size * share * dt); i > 0; i--) {
            const turn = random.next() * TAU, right = Math.cos(turn), down = Math.sin(turn), at = random.range(HANGING[0], HANGING[1]), far = wide * at;
            const atX = x + right * far, atZ = z + down * far;
            if (this.isOpen(atX, atZ)) {
                // Where the air leaves the water the mist already stands as a wall, and is drawn up and in from there.
                const lift = at < RISING ? random.range(6, 26) : radius * HIGH * random.range(0.1, 0.95);
                particles.spawn(this.mist, atX, this.levelAt(atX, atZ) + lift, atZ, right * rush * 0.12, random.range(25, 90), down * rush * 0.12,
                    (0.35 + 1.15 * random.next() ** 2.5) * (0.6 + 0.4 * size));
            }
        }
    };
    /** The air of a hovercraft escapes below its skirt all around and hides it in its own spray. When it moves the cloud stays behind it. */
    private skirt({ x, z, radius, strength, driftX, driftZ }: Readonly<AirSource>): void {
        const { ctx: { random, view, particles, amount }, dt } = this;
        if (this.distanceAt(x, z) < 0 || !view.contains(x, 0, z, 40)) {
            return;
        }
        const fast = Math.min(1, Math.hypot(driftX, driftZ) / SKIRT.speed), force = strength * (1 + SKIRT.haste * fast), rate = (SKIRT.veils + SKIRT.mist) * force * dt;
        for (let i = amount(rate); i > 0; i--) {
            const turn = random.next() * TAU, right = Math.cos(turn), down = Math.sin(turn), far = radius * random.range(1.1, 1.8), atX = x + right * far, atZ = z + down * far;
            if (!this.isOpen(atX, atZ)) {
                continue;
            }
            if (random.next() * (SKIRT.veils + SKIRT.mist) < SKIRT.veils) {
                const pace = random.range(120, 260);
                particles.spawn(this.veil, atX, this.levelAt(atX, atZ) + random.range(4, 14), atZ, right * pace + driftX * 0.35, random.range(10, 50), down * pace + driftZ * 0.35, random.range(0.45, 0.9));
            }
            else {
                particles.spawn(this.mist, atX, this.levelAt(atX, atZ) + random.range(6, 24), atZ, right * 70 + driftX * 0.3, random.range(25, 80), down * 70 + driftZ * 0.3, random.range(0.45, 1.1), -1, random.range(0.4, 0.8));
            }
        }
    }
    /** The front of an explosion: what lies between its last place and this one is hit right now. */
    private readonly sweep = (blast: Readonly<AirSource>): void => {
        const { ctx: { random, view, ground, particles, amount }, place } = this, { x, y, z, radius, strength } = blast;
        const high = Math.max(0, y - ground.mapY(x, z)), to = Math.sqrt(Math.max(0, blast.front ** 2 - high * high)), from = Math.sqrt(Math.max(0, blast.before ** 2 - high * high));
        if (to <= from || this.distanceAt(x, z) < -to) {
            return;
        }
        // Only the part of the ring that is seen.
        toPlace(view.centerX, view.centerY, place);
        const wayX = place.x - x, wayZ = place.z - z, far = Math.hypot(wayX, wayZ), seen = Math.hypot(view.halfWidth, view.halfHeight * 2) * PIXEL_IN_WORLD;
        if (to < far - seen || from > far + seen) {
            return;
        }
        const toward = Math.atan2(wayZ, wayX), arc = far > seen ? Math.asin(seen / far) : Math.PI;
        const size = Math.min(1, radius / GREAT_BLAST), force = strength * (0.35 + 0.65 * size), tiles = (arc * (to * to - from * from)) / 65536;
        const drops = Math.min(MOST_DROPS, this.left, amount(tiles * FRONT_DROPS * force)), clouds = Math.min(MOST_MIST, this.left - drops, amount(tiles * FRONT_MIST * force));
        this.left -= drops + clouds;
        for (let i = drops; i > 0; i--) {
            const turn = toward + random.spread(arc), way = Math.sqrt(random.range(from * from, to * to)), right = Math.cos(turn), down = Math.sin(turn);
            const atX = x + right * way, atZ = z + down * way;
            if (this.isOpen(atX, atZ) && view.contains(atX, 0, atZ, 16)) {
                const pace = THROWN[0] * force * random.range(0.3, 1), kind = random.next();
                this.throw(kind < 0.2 ? this.sheet : kind < 0.6 ? this.string : this.bead, atX, atZ, right * pace + random.spread(50),
                    50 + THROWN[1] * force * random.next() ** 1.7, down * pace + random.spread(50), random.range(0.7, 1.5));
            }
        }
        for (let i = clouds; i > 0; i--) {
            const turn = toward + random.spread(arc), way = Math.sqrt(random.range(from * from, to * to)), right = Math.cos(turn), down = Math.sin(turn);
            const atX = x + right * way, atZ = z + down * way;
            if (this.isOpen(atX, atZ) && view.contains(atX, 0, atZ, 40)) {
                // Most of it runs along with the front as streaks, the rest hangs there and goes with the air that is sucked back after it.
                const isVeil = random.chance(0.7), pace = (isVeil ? random.range(350, 800) : 200) * force;
                particles.spawn(isVeil ? this.veil : this.mist, atX, this.levelAt(atX, atZ) + random.range(8, 30), atZ, right * pace, random.range(20, 80), down * pace,
                    random.range(0.8, 1.7) * (0.8 + Math.min(1.6, radius / 700)), -1, random.range(0.45, 0.9));
            }
        }
    };
    /** After a nuclear flash the lake steams for as long as the hole glows, and the cloud draws the steam in to its foot. */
    private readonly steam = ({ x, z, radius, strength, speed }: Readonly<AirSource>): void => {
        const reach = radius * STEAMING;
        if (radius < GREAT_FIRE || this.distanceAt(x, z) < -reach || !this.ctx.view.contains(x, 0, z, reach / PIXEL_IN_WORLD)) {
            return;
        }
        const { ctx: { random, particles, amount }, dt } = this;
        for (let i = amount(STEAM * strength * Math.min(1, speed / HOT) ** 4 * dt); i > 0; i--) {
            const turn = random.next() * TAU, far = reach * Math.sqrt(random.next()), atX = x + Math.cos(turn) * far, atZ = z + Math.sin(turn) * far;
            if (this.isOpen(atX, atZ)) {
                particles.spawn(this.mist, atX, this.levelAt(atX, atZ) + random.range(8, 40), atZ, random.spread(25), random.range(40, 120), random.spread(25), random.range(1.2, 2.8), -1, random.range(1.2, 2.2));
            }
        }
    };
    /** Jets that pass low or start: they throw the water to both sides, or all around. */
    private skim({ fromX, fromZ, x, z, wide, speed, isHole }: Readonly<Touch>): void {
        const { ctx: { random, view, particles, amount }, dt } = this, force = Math.min(1, speed / JET_STORM), length = Math.hypot(x - fromX, z - fromZ) || 1;
        if (!view.contains(x, 0, z, 30)) {
            return;
        }
        for (let i = amount(SKIMMED * force * dt); i > 0; i--) {
            const way = random.next(), turn = random.next() * TAU, side = random.sign();
            const right = isHole ? Math.cos(turn) : (-(z - fromZ) / length) * side, down = isHole ? Math.sin(turn) : ((x - fromX) / length) * side;
            const atX = fromX + (x - fromX) * way + right * wide * 0.6, atZ = fromZ + (z - fromZ) * way + down * wide * 0.6, pace = random.range(60, 330) * force;
            if (random.chance(0.4)) {
                if (isHole) {
                    particles.spawn(this.mist, atX, this.levelAt(atX, atZ) + random.range(6, 24), atZ, right * pace, random.range(20, 120) * force, down * pace, random.range(0.6, 1.5), -1, random.range(0.3, 0.7));
                }
                else {
                    // They lie one behind the other along its way, as a line.
                    const along = 170 / length;
                    particles.spawn(this.veil, atX, this.levelAt(atX, atZ) + random.range(4, 14), atZ, (x - fromX) * along + right * pace * 0.2, random.range(5, 30), (z - fromZ) * along + down * pace * 0.2,
                        random.range(0.5, 1), -1, random.range(1, 2.2));
                }
            }
            else {
                this.throw(random.chance(0.35) ? this.sheet : this.string, atX, atZ, right * pace, random.range(70, 330) * force, down * pace, random.range(0.7, 1.3));
            }
        }
    }
    /** The foot of a tornado: water that is torn up around its wall and falls back further out. */
    private suck({ x, z, radius, strength }: { x: number; z: number; radius: number; strength: number }): void {
        const { ctx: { random, view, air, amount }, flow, dt } = this;
        if (this.distanceAt(x, z) < -radius * 0.6 || !view.contains(x, 0, z, (radius * 0.6) / PIXEL_IN_WORLD)) {
            return;
        }
        for (let i = amount(SPOUT * strength * dt); i > 0; i--) {
            const turn = random.next() * TAU, far = radius * WALL * random.range(0.6, 2), atX = x + Math.cos(turn) * far, atZ = z + Math.sin(turn) * far;
            if (this.isOpen(atX, atZ)) {
                air.extraAt(atX, this.levelAt(atX, atZ) + 40, atZ, flow);
                const share = random.range(0.3, 0.6);
                if (random.chance(0.45)) {
                    // Fine drops go up with the air and around the funnel.
                    this.ctx.particles.spawn(this.mist, atX, this.levelAt(atX, atZ) + random.range(10, 120), atZ, flow.x * share * 0.3, random.range(30, 160), flow.z * share * 0.3, random.range(0.8, 2.2), -1, random.range(0.5, 1));
                }
                else {
                    this.throw(random.chance(0.3) ? this.sheet : this.string, atX, atZ, flow.x * share, random.range(120, 620) * strength + 40, flow.z * share, random.range(0.7, 1.5));
                }
            }
        }
    }
    /** The wind blows the crests off the waves: drops and veils that fly low over the water, more with every gust. */
    private tearCrests(storm: number): void {
        const { ctx: { random, view, wind, particles, weather: { gustAt }, amount }, dt, place } = this, speed = Math.hypot(wind.x, wind.z) || 1;
        const wayX = wind.x / speed, wayZ = wind.z / speed;
        for (let i = amount(CRESTS * storm * dt); i > 0; i--) {
            const { x, z } = toPlace(view.centerX + random.spread(view.halfWidth), view.centerY + random.spread(view.halfHeight), place);
            const gust = gustAt?.(x, z) ?? 0.3;
            if (!random.chance(0.2 + gust) || !this.isOpen(x, z) || this.distanceAt(x - wayX * LEE, z - wayZ * LEE) < 0) {
                continue;
            }
            const pace = speed * (0.35 + 0.4 * gust), aside = random.spread(0.12) * pace;
            if (random.chance(0.45)) {
                particles.spawn(this.veil, x, this.levelAt(x, z) + random.range(10, 26), z, wayX * pace - wayZ * aside, random.range(10, 45), wayZ * pace + wayX * aside,
                    random.range(0.7, 1.7));
            }
            else {
                this.throw(random.chance(0.3) ? this.string : this.bead, x, z, wayX * pace - wayZ * aside, random.range(60, 90 + 150 * gust), wayZ * pace + wayX * aside, random.range(0.7, 1.3));
            }
        }
    }
    /** Where the wind drives the waves against the land they burst, and it carries their spray over the beach. */
    private breakSurf(storm: number): void {
        const { ctx: { random, view, wind, particles, amount }, dt, time, place, coast } = this, speed = Math.hypot(wind.x, wind.z) || 1;
        const wayX = wind.x / speed, wayZ = wind.z / speed;
        for (let i = amount(SHORES * storm * dt); i > 0; i--) {
            const { x, z } = toPlace(view.centerX + random.spread(view.halfWidth), view.centerY + random.spread(view.halfHeight), place), depth = this.distanceAt(x, z);
            if (depth < 4 || depth > SURF || this.distanceAt(x + wayX * BEACH, z + wayZ * BEACH) > 0 || this.distanceAt(x - wayX * LEE, z - wayZ * LEE) < 0) {
                continue;
            }
            // One breaker after the other, not everywhere at the same time.
            const beat = Math.sin((time / BREAKER_SECONDS + (x * wayZ - z * wayX) / BREAKER_WIDTH) * TAU) * 0.5 + 0.5;
            if (!random.chance(beat * beat) || !this.isOpen(x, z)) {
                continue;
            }
            const isSteep = coast.bankAt(x + wayX * BEACH, z + wayZ * BEACH) === Bank.Steep, force = (0.45 + 0.55 * storm) * beat * (isSteep ? SLAP : 1);
            for (let n = amount(2.4); n > 0; n--) {
                this.throw(random.chance(0.45) ? this.sheet : this.string, x + random.spread(22), z + random.spread(22), wayX * speed * 0.3 + random.spread(50),
                    random.range(110, 330) * Math.sqrt(force), wayZ * speed * 0.3 + random.spread(50), random.range(0.8, 1.6));
            }
            if (random.chance(FLAKES * storm)) {
                particles.spawn(this.flake, x + wayX * 40, this.levelAt(x, z) + 30, z + wayZ * 40, wayX * speed * 0.3 + random.spread(60), random.range(120, 280) * Math.sqrt(force), wayZ * speed * 0.3 + random.spread(60), random.range(0.5, 1.3));
            }
            if (random.chance(0.4)) {
                particles.spawn(this.mist, x, this.levelAt(x, z) + random.range(12, 40) * force, z, wayX * speed * 0.2, random.range(50, 130) * Math.sqrt(force), wayZ * speed * 0.2,
                    random.range(1.2, 2.6), -1, random.range(0.35, 0.7));
            }
        }
    }
    /** Height of the water that is drawn there. */
    private levelAt(x: number, z: number): number {
        return this.ctx.ground.mapY(x, z) - WATER_DROP;
    }
    private throw(type: ParticleType, x: number, z: number, vx: number, vy: number, vz: number, size: number): void {
        const { random, particles } = this.ctx;
        particles.spawn(type, x + random.spread(8), this.levelAt(x, z) + 12, z + random.spread(8), vx, vy, vz, size, -1, getFlightTime(vy) + 0.12);
    }
}
