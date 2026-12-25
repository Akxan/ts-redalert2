import { SUN_DIRECTION } from "@/engine/view3d/light/Sun";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import type { VfxContext } from "../../core/VfxContext";
import type { VfxRandom } from "../../core/VfxRandom";
import type { CombatTypes } from "../CombatTypes";
import type { Timeline } from "../Timeline";
import { getGraze, getWeight, Load, type Arrival } from "./arrival";
import { shade, type Ejecta, type Jet } from "./Ejecta";
import type { FishKill } from "./FishKill";
import type { GrainType } from "./GrainField";
import { GRAINS } from "./grainTypes";
import { getTones, getWaterTones, Stuff, type Site } from "./groundStuff";
const DEGREE = Math.PI / 180;
/** How the water stands up. All sizes are for a power of 1. */
interface Column {
    /** World units. */
    readonly high: number;
    /** Half of its opening in degrees. */
    readonly wide: number;
    /** World units around the place in which it leaves the water. */
    readonly foot: number;
    readonly count: number;
    /** Share of the grains in the crown around its foot, and how high that is compared with the column. */
    readonly crown: number;
    readonly skirt: number;
    /** A broad dome swells up first, the column breaks through it so many seconds later. */
    readonly dome: number;
}
/** A shell goes in with a needle of water, a bomb lifts the whole surface. */
const COLUMNS: Record<Load, Column> = {
    [Load.Slug]: { high: 420, wide: 4, foot: 4, count: 300, crown: 0.1, skirt: 0.3, dome: 0 },
    [Load.Armour]: { high: 520, wide: 4.5, foot: 20, count: 420, crown: 0.22, skirt: 0.3, dome: 0 },
    [Load.HighExplosive]: { high: 470, wide: 7.5, foot: 34, count: 520, crown: 0.28, skirt: 0.34, dome: 0 },
    [Load.Flak]: { high: 170, wide: 9, foot: 30, count: 260, crown: 0.4, skirt: 0.5, dome: 0 },
    [Load.Rocket]: { high: 400, wide: 10, foot: 34, count: 480, crown: 0.34, skirt: 0.36, dome: 0 },
    [Load.Bomb]: { high: 700, wide: 8.5, foot: 66, count: 900, crown: 0.2, skirt: 0.36, dome: 0.17 },
    [Load.Torpedo]: { high: 640, wide: 8, foot: 56, count: 820, crown: 0.22, skirt: 0.38, dome: 0.12 },
    [Load.Charge]: { high: 470, wide: 11, foot: 60, count: 720, crown: 0.28, skirt: 0.42, dome: 0.1 },
};
/** Share of the grains in the dome, and its height compared with the column. */
const DOME = 0.24;
const SWELL = 0.24;
const MOST = 1700;
/** What water that one can stand in, or a puddle, has less than a lake. */
const SHALLOW = 0.72;
const PUDDLE = 0.5;
/** World units of water that a puddle needs for a full column. */
const FULL_POOL = 26;
/** Share of the water at the foot of a column that is brown where one can stand. */
const SILT = 1.1;
/** Share of the time that the tip needs to the top in which water still follows from below. */
const FED = 0.6;
/** Share of the water that leaves the column in jets of its own. */
const FINGERS = 0.34;
/** Opening of those in radians. */
const SLIM = 0.035;
/** Side of a column that the sun shines on, as an angle on the map. */
const SUNNY = Math.atan2(SUN_DIRECTION.z, SUN_DIRECTION.x);
/** Rings that the falling water makes. */
const RINGS = 5;
/** Shots into water: a column whose height and lean tell what came in and from where, a crown, foam, and rings where it falls back. */
export class WaterBurst {
    constructor(private ctx: VfxContext, private types: CombatTypes, private timeline: Timeline, private ejecta: Ejecta, private fish: FishKill) { }
    burst(site: Site, power: number, arrival: Arrival, share: number): void {
        const { ctx, types, timeline } = this;
        const { random, particles, kit, signals, palette } = ctx;
        const plan = COLUMNS[arrival.load];
        const force = Math.sqrt(power), weight = getWeight(arrival, power);
        const isLake = site.stuff === Stuff.Lake, isPool = site.stuff === Stuff.Pool;
        const full = isLake ? 1 : isPool ? PUDDLE + (1 - PUDDLE) * Math.min(1, site.depth / FULL_POOL) * 0.6 : SHALLOW;
        const graze = getGraze(arrival), heading = Math.atan2(arrival.dz, arrival.dx);
        // It leans the way the shot came in, a little.
        const lean = 24 * DEGREE * graze;
        const high = plan.high * force * weight * full * random.range(0.82, 1.18) * (1 - 0.3 * graze);
        const foot = plan.foot * force * Math.sqrt(weight);
        // Seconds until the column begins, and until its tip is up.
        const start = plan.dome * force, rises = Math.sqrt((2 * high) / GRAVITY);
        const count = Math.min(MOST, ctx.amount(plan.count * Math.pow(power, 0.6) * share * (0.4 + 0.6 * full) * this.ejecta.share));
        const tones = getWaterTones(site), silt = getWaterTones(site, site.stuff === Stuff.Shallows), soil = getTones(site, site.dug + 20);
        const tint = ctx.light.tintAt(site.x, site.z);
        const muddy = isLake ? 0 : isPool ? 0.34 : 0.2;
        const crown = Math.round(count * plan.crown), dome = plan.dome ? Math.round(count * DOME) : 0;
        const jet: Jet = { bearing: 0, rise: 0, height: 0, loose: 0 };
        /** @param side Of the column as seen from its axis */
        const send = (type: GrainType, side: number, reach: number, size: number, delay: number, from: number): void => {
            const isSoil = random.chance(muddy), lit = 4.3 + 2.4 * Math.cos(side - SUNNY) + random.spread(1.2);
            // The bottom comes up behind the first clear water.
            const own = isSoil ? soil[random.int(2, 5)] : (random.chance(SILT * (1 - reach)) ? silt : tones)[Math.max(0, Math.min(tones.length - 1, Math.round(lit)))];
            this.ejecta.launch(isSoil && !isPool ? GRAINS.crumb : type, site, jet, reach, from, size, shade(own, tint), delay);
        };
        for (let i = 0; i < crown; i++) {
            const angle = random.next() * Math.PI * 2, ahead = Math.cos(angle - heading);
            jet.bearing = angle;
            jet.rise = random.range(46, 68) * DEGREE - 0.25 * graze * ahead;
            jet.height = high * plan.skirt ** 2 * 2.4 * random.range(0.7, 1.2) * (1 + 0.6 * graze * ahead);
            jet.loose = 0.06;
            const isFoam = random.chance(0.3);
            send(isFoam ? GRAINS.foam : GRAINS.drop, angle, random.range(0.35, 1), random.range(1.8, isFoam ? 9 : 4.4) * (0.7 + 0.3 * force), 0.01 + random.next() * 0.05, foot * 1.1);
        }
        for (let i = 0; i < dome; i++) {
            jet.bearing = random.next() * Math.PI * 2;
            jet.rise = random.range(34, 86) * DEGREE;
            jet.height = high * SWELL * Math.sin(jet.rise) ** 2 * random.range(0.75, 1.05);
            jet.loose = 0.05;
            const isFoam = random.chance(0.7);
            send(isFoam ? GRAINS.foam : GRAINS.drop, jet.bearing, random.range(0.5, 1), (isFoam ? random.range(6, 19) : random.range(2, 5)) * (0.6 + 0.4 * force), random.next() * 0.06, foot * 1.5);
        }
        const leanX = Math.sin(lean) * arrival.dx, leanZ = Math.sin(lean) * arrival.dz;
        const fingers = Array.from({ length: 2 + Math.round(3 * force) }, () => {
            const side = random.next() * Math.PI * 2, off = Math.sin(plan.wide * DEGREE * random.range(1.6, 3.4));
            return { x: leanX + off * Math.cos(side), z: leanZ + off * Math.sin(side), high: high * random.range(0.35, 0.85) };
        });
        for (let i = crown + dome; i < count; i++) {
            // Pointed at its tip. What gets less high follows from below, so that the column stands on the water until it breaks down.
            const reach = Math.pow(random.next(), 0.85), taper = 2.1 - 1.7 * reach;
            const finger = random.chance(FINGERS) ? fingers[i % fingers.length] : undefined;
            const side = finger ? aim(jet, SLIM, finger.x, finger.z, random) : aim(jet, plan.wide * DEGREE * taper, leanX, leanZ, random);
            jet.height = finger?.high ?? high;
            jet.loose = 0.02;
            const isFoam = random.chance(0.42 + 0.16 * Math.min(1, force * 0.5));
            const size = isFoam ? random.range(6, 20) * (0.5 + 0.5 * force) * (1.15 - 0.5 * reach) : random.range(1.8, 5.4) * (0.75 + 0.25 * force);
            send(isFoam ? GRAINS.foam : GRAINS.drop, side, reach, size, start + FED * rises * (1 - reach) * random.range(0.25, 1), foot * taper * 0.9);
        }
        // Spray hangs around the column and drifts away.
        for (let i = ctx.amount(22 * force * share * full); i > 0; i--) {
            const reach = random.range(0.1, 0.85);
            aim(jet, plan.wide * DEGREE * (2.4 - 1.7 * reach), leanX, leanZ, random);
            jet.height = high;
            this.ejecta.launch(GRAINS.mist, site, jet, reach, foot * 1.2, random.range(8, 20) * (0.5 + 0.5 * force), shade(tones[random.int(4, 6)], tint),
                start + 0.05 + FED * rises * (1 - reach) * random.next());
        }
        const row = isLake ? -1 : palette.row("murky");
        if (power > 0.12) {
            particles.spawn(isPool ? kit.ripple : types.foam, site.x, site.y, site.z, 0, 0, 0, power > 1.6 ? 2 : 1, isPool ? row : -1);
        }
        timeline.after(isLake ? 0.3 : 0.05, () => particles.spawn(isPool ? kit.ripple : kit.wideRipple, site.x, site.y, site.z, 0, 0, 0, 1, row));
        signals.splash.emit({ x: site.x, y: site.y, z: site.z, size: Math.min(6, 2 + power * 2) });
        if (!isPool) {
            this.fallBack(site, high, foot, arrival, graze, power, row);
        }
        if (isLake) {
            this.fish.strike(site, power);
        }
    }
    /** A bullet: a thin spurt and a ring. */
    spurt(site: Site, size: number, arrival: Arrival): void {
        const { ctx } = this;
        const { random, particles, kit, light } = ctx;
        const graze = getGraze(arrival), tones = getWaterTones(site), tint = light.tintAt(site.x, site.z);
        const jet: Jet = { bearing: 0, rise: 0, height: 92 * size * random.range(0.6, 1.35), loose: 0.03 };
        for (let i = ctx.amount(20 * size); i > 0; i--) {
            const reach = Math.pow(random.next(), 0.8), aside = random.spread(0.09 * (1.4 - reach));
            const outX = 0.3 * graze * arrival.dx - aside * arrival.dz + random.spread(0.06), outZ = 0.3 * graze * arrival.dz + aside * arrival.dx + random.spread(0.06);
            jet.bearing = Math.atan2(outZ, outX);
            jet.rise = Math.acos(Math.min(1, Math.hypot(outX, outZ)));
            const isFoam = random.chance(0.35);
            this.ejecta.launch(isFoam ? GRAINS.foam : GRAINS.drop, site, jet, reach, 4, random.range(1.4, isFoam ? 6 : 3) * Math.sqrt(size), shade(tones[random.int(3, 7)], tint),
                0.16 * (1 - reach) * random.next());
        }
        particles.spawn(kit.ripple, site.x, site.y, site.z, 0, 0, 0, 1, site.stuff === Stuff.Lake ? -1 : ctx.palette.row("murky"), 0.7);
    }
    /** Rings on the water where the column comes down again. */
    private fallBack({ x, y, z }: Site, high: number, foot: number, { dx, dz }: Arrival, graze: number, power: number, row: number): void {
        const { random, signals, particles, kit, ground } = this.ctx;
        const seconds = 2.3 * Math.sqrt((2 * high) / GRAVITY), drift = high * 1.3 * Math.sin(24 * DEGREE * graze);
        const rings = Math.min(RINGS, Math.round(1 + 2.4 * power));
        for (let i = 0; i < rings; i++) {
            const angle = random.next() * Math.PI * 2, away = foot * random.range(0.4, 2.6), way = random.range(0.55, 1);
            const px = x + dx * drift * way + Math.cos(angle) * away, pz = z + dz * drift * way + Math.sin(angle) * away;
            this.timeline.after(seconds * way, () => {
                if (ground.isAwash(px, pz, y)) {
                    particles.spawn(kit.ripple, px, y, pz, 0, 0, 0, 1, row);
                    signals.ripple.emit({ x: px, z: pz, radius: 24 + 14 * power, height: 4 + 5 * power });
                }
            });
        }
    }
}
/**
 * Turns a jet to a random place within an opening around an axis. Returns the side of the axis on which that is.
 * @param axisX How far the axis leans over, as a share of its length
 */
function aim(jet: Jet, opening: number, axisX: number, axisZ: number, random: VfxRandom): number {
    const off = Math.sin(opening * Math.sqrt(random.next())), side = random.next() * Math.PI * 2;
    const x = off * Math.cos(side) + axisX, z = off * Math.sin(side) + axisZ;
    jet.bearing = Math.atan2(z, x);
    jet.rise = Math.acos(Math.min(1, Math.hypot(x, z)));
    return side;
}
