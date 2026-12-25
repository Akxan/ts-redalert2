import { GRAVITY, METER } from "@/engine/view3d/things/proportions";
import { CloudKind } from "../../core/cloudShader";
import { Surface } from "../../core/GroundModel";
import { GroundRule, ParticleType, type ParticleOptions } from "../../core/ParticlePool";
import { createBlankSprite } from "../../core/SpriteBank";
import type { VfxContext } from "../../core/VfxContext";
import { STORM, type Flow } from "../../terrain/paint/LandAir";
import { toPlace, type Place } from "../../weather/places";
import { AirKind, type AirSource } from "../AirField";
import { TRAIL_SIZE } from "../AirSource";
import { getJetWidth, getTrailReach } from "../streams";
import { blownWater } from "./BlownWater";
/** Seconds that something flies which leaves the ground at this many world units per second. */
const getFlightTime = (rise: number) => (2 * rise) / GRAVITY;
/** World units of water from which a puddle has something to give, and how far it is over its edge from there. */
const THIN = 0.7;
const EDGE = 46;
/** World units per second of air that tears water out of a puddle, and off wet ground. */
const TEARS = 420;
/** Places per second below a strong rotor that are asked whether they have water to lose, for a device of level High. */
const PLACES = 420;
/** Share of its reach in which its air tears anything off, and reach in world units for which that number is meant. */
const TORN = 0.62;
const USUAL_REACH = 930;
/** Clouds of mist per second around it, and where they rise, in shares of its reach: there its air leaves the ground as a wall. */
const MIST = 17;
const MIST_RING = [0.36, 0.64] as const;
/** So many rotors get all of it, more of them share it. */
const ROTORS = 3;
/** Arms of the spiral of drops that heavy rain draws around the blades, radians per second, drops per second and arm. */
const ARMS = 3;
const TURNING = 9;
const ARM_DROPS = 62;
/** World units per second with which they leave the tips: along the way of the blades, and outwards. */
const FLUNG = [1150, 260] as const;
/** Only rotors have blades. Their air is faster than that of an air cushion, slower than that of an engine, and they are longer than the nozzles of a rocket. */
const BLADES = { from: 8.4 * METER, to: 20.6 * METER, length: 80 };
const hasBlades = ({ speed, radius }: Readonly<AirSource>) => radius > BLADES.length && speed > BLADES.from && speed < BLADES.to;
/** What presses faster air down than this without blades is hot gas: a jump jet, a rocket that starts. Clouds of steam for one of mist. */
const HOT_GAS = 10.5 * METER;
const SCALDING = 2.4;
/** Places per tile that the front of an explosion passes, and the most of them in one frame. */
const FRONT_PLACES = 24;
const MOST_AT_ONCE = 34;
/** World units per second of the fastest water that it throws, along the ground and upwards. */
const THROWN = [1050, 540] as const;
/**
 * Behind the front of a heavy explosion the air is thin and cold for a blink: what is damp turns to a dome of white mist, which is gone
 * again at once. From this radius of the fireball on, between so many of these radii, clouds per frame, share of the speed of the front.
 */
const HEAVY = 200;
const DOME = [0.9, 3.2] as const;
const DOME_CLOUDS = 16;
const DOME_PACE = 1500;
/** Clouds of steam per second above ground that an explosion has heated, how many such places there are at most. */
const STEAM = 13;
const MOST_HOT = 10;
/** Places per second that are asked around a tornado, and in the whole view in a storm. */
const SUCKED = 260;
const STORMY = 70;
/** The same along a jet or a trail, for one that reaches ten metres, and world units around a place that it hits in which the water feels it. */
const STREAMING = 230;
const HIT = 110;
/** Clouds of steam per second around a burning house in the rain, and seconds from which on something burns and is not only the flash of an explosion. */
const HISSING = 7;
const LASTING = 1.5;
/** World units that blood and oil get ahead at once. */
const DRIFTED = 34;
/** Share of a colour in the water from which on it is seen in the drops. */
const BLOODY = 0.3;
const MUDDY = 0.3;
const TAU = Math.PI * 2;
/** Wet ground that is hot: where an explosion was. */
interface HotSpot {
    x: number;
    y: number;
    z: number;
    radius: number;
    /** Seconds until it is cold again, and how many they were. */
    left: number;
    seconds: number;
}
/** Water that moving air tears off the ground, and off the blades of a rotor. All of it only in the 3D view. */
export class WetSpray {
    private readonly sheet: ParticleType;
    private readonly string: ParticleType;
    private readonly bead: ParticleType;
    private readonly fling: ParticleType;
    private readonly mist: ParticleType;
    private readonly steam: ParticleType;
    private readonly dome: ParticleType;
    private readonly water: number;
    private readonly murky: number;
    private readonly blood: number;
    private readonly hot: HotSpot[] = [];
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    private readonly place: Place = { x: 0, z: 0 };
    /** Radians, where the first arm of the spirals is. */
    private turn = 0;
    /** Of all rotors on the screen, and what is left of the full amount for each of them. */
    private rotors = 0;
    private share = 1;
    constructor(private readonly ctx: VfxContext) {
        const { palette, random, particles, kit } = ctx;
        this.water = palette.row("water");
        this.murky = palette.row("murky");
        this.blood = palette.row("blood");
        const onGround = (x: number, y: number, z: number) => {
            if (ctx.terrain.waterAt(x, z) > THIN) {
                if (random.chance(0.12)) {
                    particles.spawn(kit.ripple, x, y + 1, z, 0, 0, 0, 0.6);
                }
            }
            else {
                blownWater.wet(x, z, 0.16);
            }
        };
        const flying: Omit<ParticleOptions, "sprite"> = {
            palettes: [this.water], life: [1, 1], gravity: GRAVITY, drag: 0.7, wind: 0.22, streak: true, cloud: CloudKind.Liquid,
            ground: GroundRule.Die, nearer: 2, priority: 0, onGround,
        };
        this.sheet = new ParticleType({ ...flying, sprite: createBlankSprite("wetAir:sheet", 25, 9) });
        this.string = new ParticleType({ ...flying, sprite: createBlankSprite("wetAir:string", 13, 5) });
        this.bead = new ParticleType({ ...flying, sprite: createBlankSprite("wetAir:bead", 6, 3), drag: 1.1 });
        this.fling = new ParticleType({ ...flying, sprite: createBlankSprite("wetAir:fling", 5, 2), drag: 1.7, wind: 0.3, coverage: [1, 0.9, 0.5] });
        const cloud: Omit<ParticleOptions, "sprite"> = {
            palettes: [palette.row("steam")], life: [1.3, 2.4], drag: 1.3, wind: 0.85, cloud: CloudKind.Puff, priority: 0, coverage: [0, 0.3, 0.24, 0.13, 0],
        };
        this.mist = new ParticleType({ ...cloud, sprite: createBlankSprite("wetAir:mist", 27, 17), gravity: -6 });
        this.steam = new ParticleType({ ...cloud, sprite: createBlankSprite("wetAir:steam", 17, 17), life: [1.4, 2.8], gravity: -26, coverage: [0, 0.42, 0.3, 0.14, 0] });
        this.dome = new ParticleType({ ...cloud, sprite: createBlankSprite("wetAir:dome", 31, 25), life: [0.16, 0.34], drag: 3, wind: 0, coverage: [0, 0.2, 0.12, 0] });
    }
    /** Call once per frame before all others. */
    begin(dt: number): void {
        this.turn = (this.turn + TURNING * dt) % TAU;
        this.share = Math.min(1, ROTORS / Math.max(1, this.rotors));
        this.rotors = 0;
        this.smoke(dt);
    }
    /** A rotor: it tears the water out of the puddles below, dust of water stands around it, and its blades throw off the rain. */
    rotor(dt: number, wash: Readonly<AirSource>): void {
        const { ctx: { random, view, weather: { rain, wetness, ice }, amount }, share } = this;
        const { x, y, z, floor, radius, reach, rush, strength } = wash, footX = x + wash.lagX, footZ = z + wash.lagZ, force = Math.min(1.3, rush / STORM);
        if (!view.contains(footX, floor, footZ, reach / 8)) {
            return;
        }
        this.rotors++;
        for (let i = hasBlades(wash) ? amount(rain * ARM_DROPS * ARMS * strength * share * dt) : 0; i > 0; i--) {
            // Spread over the time of the frame, or the arms would be dotted.
            const turn = this.turn - random.next() * TURNING * dt + (random.int(0, ARMS - 1) / ARMS) * TAU, right = Math.cos(turn), down = Math.sin(turn);
            const fast = random.range(0.75, 1.1), along = FLUNG[0] * fast, out = FLUNG[1] * fast;
            this.ctx.particles.spawn(this.fling, x + right * radius, y, z + down * radius,
                right * out - down * along, random.range(-60, 30), down * out + right * along, random.range(0.7, 1.4), -1, random.range(0.3, 0.6));
        }
        if (force < 0.08 || wetness < 0.08 || ice > 0.5) {
            return;
        }
        const size = Math.min(1.3, reach / USUAL_REACH), isHot = !hasBlades(wash) && wash.speed > HOT_GAS;
        for (let i = amount(PLACES * force * size * share * dt); i > 0; i--) {
            const turn = random.next() * TAU, far = reach * random.range(0.06, TORN);
            this.tear(footX + Math.cos(turn) * far, floor, footZ + Math.sin(turn) * far, 1);
        }
        for (let i = amount(MIST * (isHot ? SCALDING : 1) * force * force * size * Math.min(1, wetness * 1.4) * share * dt); i > 0; i--) {
            const turn = random.next() * TAU, far = reach * random.range(isHot ? 0.1 : MIST_RING[0], MIST_RING[1]), right = Math.cos(turn), down = Math.sin(turn);
            this.cloud(isHot ? this.steam : this.mist, footX + right * far, floor, footZ + down * far, right * 90, random.range(35, 95), down * 90, random.range(0.8, 1.7) * (0.5 + 0.5 * size));
        }
    }
    /** The front of an explosion has run on since the last frame: it whips the water out of every puddle there. */
    front(blast: Readonly<AirSource>): void {
        const { ctx: { random, view, weather, terrain, amount }, place } = this, { x, y, z, radius, strength, before: from, front: to } = blast;
        if (radius >= HEAVY) {
            this.condense(blast);
        }
        const tiles = (Math.PI * (to * to - from * from)) / 65536, force = strength * Math.min(1, 0.45 + radius / 160);
        for (let i = Math.min(MOST_AT_ONCE, amount(tiles * FRONT_PLACES * strength)); i > 0; i--) {
            const turn = random.next() * TAU, far = Math.sqrt(random.range(from * from, to * to)), right = Math.cos(turn), down = Math.sin(turn);
            place.x = x + right * far;
            place.z = z + down * far;
            const { x: atX, z: atZ } = place;
            if (!view.contains(atX, y, atZ, 16)) {
                continue;
            }
            const pace = THROWN[0] * force * random.range(0.35, 1), rise = THROWN[1] * force * random.range(0.25, 1) ** 1.6 + 40;
            if (terrain.waterAt(atX, atZ) > THIN) {
                this.throw(random.chance(0.45) ? this.sheet : this.string, atX, y, atZ, right * pace, rise, down * pace, random.range(0.8, 1.5));
                this.throw(this.string, atX, y, atZ, right * pace * 0.7 + random.spread(120), rise * 1.3, down * pace * 0.7 + random.spread(120), random.range(0.7, 1.2));
            }
            else if (weather.wetness > 0.3 && random.chance(0.5 * weather.wetness)) {
                this.throw(this.bead, atX, y, atZ, right * pace * 0.8, rise * 0.4, down * pace * 0.8, random.range(0.8, 1.4));
                if (random.chance(0.16)) {
                    this.cloud(this.mist, atX, y, atZ, right * pace * 0.45, 40, down * pace * 0.45, random.range(0.6, 1.1), 0.5);
                }
            }
        }
    }
    private condense({ x, y, z, radius, before: from, front: to }: Readonly<AirSource>): void {
        const { random, view, weather: { rain, wetness }, particles, amount } = this.ctx, damp = Math.max(rain, 0.5 * wetness);
        const size = Math.min(6, 0.8 + to / 260);
        for (let i = to > radius * DOME[0] && from < radius * DOME[1] ? amount(DOME_CLOUDS * damp) : 0; i > 0; i--) {
            const turn = random.next() * TAU, up = random.next() ** 1.4 * 1.2, far = random.range(from, to) * 0.94, along = Math.cos(up);
            const right = Math.cos(turn) * along, down = Math.sin(turn) * along, high = Math.sin(up);
            if (view.contains(x + right * far, y + high * far, z + down * far, 30)) {
                particles.spawn(this.dome, x + right * far, y + high * far, z + down * far, right * DOME_PACE, high * DOME_PACE, down * DOME_PACE, size * random.range(0.7, 1.2));
            }
        }
    }
    /** The ground is hot after an explosion: what is wet there steams. @param power As in `Blast` */
    heat(x: number, y: number, z: number, power: number): void {
        const { hot, ctx: { ground, weather, terrain } } = this;
        if (Math.max(weather.wetness, weather.rain) > 0.12 && terrain.snowAt(x, z) < 0.5 && !ground.isWater(x, z) && y - ground.groundY(x, z) < 260) {
            const seconds = 4 + 5 * Math.min(3, Math.sqrt(power));
            if (hot.length >= MOST_HOT) {
                hot.shift();
            }
            hot.push({ x, y: ground.groundY(x, z), z, radius: 60 + 75 * Math.min(8, Math.sqrt(power)), left: seconds, seconds });
        }
    }
    /** A tornado draws the water up: in strings around its foot. */
    whirl(dt: number, x: number, z: number, radius: number, strength: number): void {
        const { ctx: { random, ground, view, weather, terrain, air, amount }, flow } = this;
        if (weather.wetness < 0.1 || weather.ice > 0.5 || !view.contains(x, ground.groundY(x, z), z, radius / 8)) {
            return;
        }
        for (let i = amount(SUCKED * strength * dt); i > 0; i--) {
            const turn = random.next() * TAU, far = radius * random.range(0.05, 0.5), atX = x + Math.cos(turn) * far, atZ = z + Math.sin(turn) * far;
            const isPool = terrain.waterAt(atX, atZ) > THIN;
            if (!isPool && !random.chance(0.35 * weather.wetness) || ground.hasRoof(atX, atZ) || ground.isWater(atX, atZ)) {
                continue;
            }
            const y = ground.groundY(atX, atZ), near = 1 - far / radius;
            air.at(atX, y + 40, atZ, flow);
            this.ctx.particles.spawn(isPool ? random.chance(0.5) ? this.sheet : this.string : this.bead, atX, y + random.range(2, 30), atZ,
                flow.x * 0.6, random.range(300, 900) * near * strength, flow.z * 0.6, random.range(0.8, 1.6), this.colorOf(atX, atZ), random.range(0.5, 1));
        }
    }
    /** Whatever else blows over the ground: engines, muzzles, a plane that passes low. The water of the places that it hits is driven on. */
    stream(dt: number, source: Readonly<AirSource>): void {
        const { random, view, ground, amount } = this.ctx, { kind, x, y, z, radius, strength, trail, count } = source, isJet = kind === AirKind.Jet;
        const reach = isJet ? source.reach : getTrailReach(source);
        if (!view.contains(x, y, z, reach / 8) || !isJet && count < 2) {
            return;
        }
        for (let i = amount(STREAMING * strength * Math.min(1.5, reach / 500) * dt); i > 0; i--) {
            let atX = x, atY = y, atZ = z, wide = reach;
            if (isJet) {
                const along = reach * random.next() ** 1.6;
                atX += source.dirX * along;
                atY += source.dirY * along;
                atZ += source.dirZ * along;
                wide = getJetWidth(radius, along);
            }
            else {
                const from = random.int(0, count - 2) * TRAIL_SIZE, part = random.next();
                atX = trail![from] + (trail![from + TRAIL_SIZE] - trail![from]) * part;
                atY = trail![from + 1] + (trail![from + TRAIL_SIZE + 1] - trail![from + 1]) * part;
                atZ = trail![from + 2] + (trail![from + TRAIL_SIZE + 2] - trail![from + 2]) * part;
            }
            const floor = ground.groundY(atX, atZ);
            if (atY - floor < wide) {
                atX += random.spread(wide);
                atZ += random.spread(wide);
                if (this.tear(atX, floor, atZ, 1.2)) {
                    blownWater.wake(atX, atZ, HIT);
                }
            }
        }
    }
    /** What burns on wet ground dries it, and the rain that falls into it hisses. */
    fire(dt: number, { x, y, z, radius, strength, speed, age }: Readonly<AirSource>): void {
        const { ctx: { random, view, weather: { rain, wetness }, amount, ground } } = this;
        if (age > LASTING && view.contains(x, y, z, 60) && y - ground.groundY(x, z) < radius * 3) {
            for (let i = amount(HISSING * Math.min(1.3, speed / 700) * strength * Math.max(rain, 0.5 * wetness) * Math.min(1.5, radius / 110) * dt); i > 0; i--) {
                const turn = random.next() * TAU, far = radius * random.range(0.9, 1.7), atX = x + Math.cos(turn) * far, atZ = z + Math.sin(turn) * far;
                this.cloud(this.steam, atX, ground.groundY(atX, atZ), atZ, random.spread(16), random.range(30, 80), random.spread(16), random.range(0.6, 1.3));
            }
        }
    }
    /** A gale tears drops off the puddles. @param force As `uSquall.z` */
    gale(dt: number, force: number): void {
        const { ctx: { random, view, ground, amount }, place } = this;
        for (let i = amount(STORMY * force * dt); i > 0; i--) {
            toPlace(view.centerX + random.spread(view.halfWidth), view.centerY + random.spread(view.halfHeight), place);
            this.tear(place.x, ground.groundY(place.x, place.z), place.z, 0.6);
        }
    }
    clear(): void {
        this.hot.length = 0;
    }
    /** Air that is strong enough takes along what water there is at a place. @returns Whether it is */
    private tear(x: number, y: number, z: number, vigour: number): boolean {
        const { ctx: { air, random, terrain, weather, ground }, flow } = this;
        if (ground.hasRoof(x, z) || ground.isWater(x, z, y + 20)) {
            return false;
        }
        const { x: windX, z: windZ } = air.at(x, y + 12, z, flow), speed = Math.hypot(windX, windZ);
        if (speed < TEARS) {
            return false;
        }
        const gust = Math.min(1.2, (speed - TEARS) / (STORM - TEARS));
        if (weather.wetness > 0.2) {
            // What lies in the water goes along with it.
            terrain.drift(x, z, (windX / speed) * DRIFTED * (0.5 + gust), (windZ / speed) * DRIFTED * (0.5 + gust), 0.4);
        }
        if (terrain.waterAt(x, z) > THIN) {
            const isEdge = terrain.waterAt(x + (windX / speed) * EDGE, z + (windZ / speed) * EDGE) < THIN;
            // Over its edge the water jumps, before it only runs along in strings.
            const rise = vigour * (0.45 + 0.55 * gust) * (isEdge ? random.range(120, 330) : random.range(45, 140)), pace = random.range(0.35, 0.72);
            this.throw(isEdge && random.chance(0.6) ? this.sheet : this.string, x, y, z, windX * pace, rise, windZ * pace, random.range(0.75, 1.45) * (0.6 + 0.4 * gust));
        }
        else if (random.chance(0.75 * weather.wetness) && blownWater.filmAt(x, z) > -0.3) {
            this.throw(this.bead, x, y, z, windX * random.range(0.4, 0.8), random.range(16, 60), windZ * random.range(0.4, 0.8), random.range(0.7, 1.3));
        }
        return true;
    }
    private throw(type: ParticleType, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number): void {
        const { random, particles, ground } = this.ctx;
        particles.spawn(type, x + random.spread(8), ground.floorY(x, z, y + 30) + 3, z + random.spread(8), vx, vy, vz, size, this.colorOf(x, z), getFlightTime(vy) + 0.12);
    }
    private cloud(type: ParticleType, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, lifeScale: number = 1): void {
        const { ground, particles } = this.ctx;
        if (!ground.hasRoof(x, z)) {
            particles.spawn(type, x, ground.floorY(x, z, y + 30) + 16, z, vx, vy, vz, size, -1, lifeScale);
        }
    }
    /** What lies in the water is seen in its drops. */
    private colorOf(x: number, z: number): number {
        const { terrain, ground, source } = this.ctx;
        return source.settings.gore.value && terrain.bloodAt(x, z) > BLOODY ? this.blood
            : ground.surfaceAt(x, z) !== Surface.Hard && Math.max(terrain.mudAt(x, z), terrain.soilAt(x, z)) > MUDDY ? this.murky : this.water;
    }
    private smoke(dt: number): void {
        const { hot, ctx: { random, view, weather, amount } } = this;
        for (let i = hot.length - 1; i >= 0; i--) {
            const spot = hot[i], { x, y, z, radius, left, seconds } = spot;
            spot.left -= dt;
            if (left <= 0) {
                hot.splice(i, 1);
            }
            else if (view.contains(x, y, z, 40)) {
                for (let n = amount(STEAM * (left / seconds) * Math.min(1.4, radius / 160) * Math.min(1, weather.wetness + weather.rain) * dt); n > 0; n--) {
                    const turn = random.next() * TAU, far = radius * Math.sqrt(random.next()) * (0.4 + 0.6 * (left / seconds));
                    this.cloud(this.steam, x + Math.cos(turn) * far, y, z + Math.sin(turn) * far, random.spread(20), random.range(40, 90), random.spread(20), random.range(0.7, 1.5));
                }
            }
        }
    }
}
