import { SUN_DIRECTION } from "@/engine/view3d/light/Sun";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import type { VfxContext } from "../../core/VfxContext";
import { getGraze, Load, type Arrival } from "./arrival";
import { getFlightSeconds, getThrow, type GrainField, type GrainType, type Throw } from "./GrainField";
import { GRAINS } from "./grainTypes";
import { getTones, isSoaked, Stuff, type Site } from "./groundStuff";
const DEGREE = Math.PI / 180;
/** How one kind of ground flies. */
interface Plan {
    /** Grains of a shell with a power of 1. */
    readonly count: number;
    /** Height of its highest jets in radii of the hole. */
    readonly high: number;
    /** Angles in degrees at which it leaves, from the edge of the hole to its middle. */
    readonly low: number;
    readonly steep: number;
    /** Share of the jets that go straight up. */
    readonly middle: number;
    /** Width of a jet in radians. */
    readonly loose: number;
    /** Half widths of the grains in world units, most of them are small. */
    readonly small: number;
    readonly large: number;
    readonly coarse: GrainType;
    readonly fine: GrainType;
    /** Shares of the fine ones, and of the veil between them. */
    readonly fines: number;
    readonly veil: number;
}
const PLANS: Partial<Record<Stuff, Plan>> = {
    [Stuff.Meadow]: { count: 900, high: 4.4, low: 44, steep: 76, middle: 0.34, loose: 0.1, small: 1.7, large: 14, coarse: GRAINS.clod, fine: GRAINS.crumb, fines: 0.55, veil: 0.13 },
    [Stuff.Earth]: { count: 900, high: 4.3, low: 44, steep: 76, middle: 0.34, loose: 0.1, small: 1.7, large: 13, coarse: GRAINS.clod, fine: GRAINS.crumb, fines: 0.56, veil: 0.16 },
    [Stuff.Mud]: { count: 620, high: 3.2, low: 34, steep: 74, middle: 0.26, loose: 0.1, small: 1.6, large: 11, coarse: GRAINS.mud, fine: GRAINS.mud, fines: 0.45, veil: 0 },
    // Sand has no clods: it stands up like a curtain and falls back as one.
    [Stuff.Sand]: { count: 1300, high: 3.6, low: 50, steep: 62, middle: 0.12, loose: 0.2, small: 1.1, large: 3.6, coarse: GRAINS.sand, fine: GRAINS.sand, fines: 0.6, veil: 0.09 },
    [Stuff.Snow]: { count: 950, high: 4, low: 42, steep: 78, middle: 0.32, loose: 0.16, small: 1.6, large: 7, coarse: GRAINS.snow, fine: GRAINS.snow, fines: 0.6, veil: 0.1 },
    [Stuff.Ice]: { count: 560, high: 3, low: 26, steep: 74, middle: 0.2, loose: 0.22, small: 1.2, large: 11, coarse: GRAINS.plate, fine: GRAINS.snow, fines: 0.42, veil: 0.04 },
    [Stuff.Rock]: { count: 560, high: 3.4, low: 24, steep: 78, middle: 0.2, loose: 0.2, small: 1.1, large: 8, coarse: GRAINS.stone, fine: GRAINS.grit, fines: 0.6, veil: 0.08 },
    [Stuff.Asphalt]: { count: 640, high: 3.2, low: 28, steep: 76, middle: 0.26, loose: 0.18, small: 1.2, large: 10, coarse: GRAINS.stone, fine: GRAINS.grit, fines: 0.6, veil: 0.1 },
    [Stuff.Concrete]: { count: 640, high: 3.1, low: 28, steep: 76, middle: 0.26, loose: 0.18, small: 1.2, large: 11, coarse: GRAINS.stone, fine: GRAINS.grit, fines: 0.6, veil: 0.13 },
};
/** How shots of all kinds differ: height of the jets, number of grains, how much of it goes straight up. */
const LOADS: Record<Load, { high: number; many: number; middle: number }> = {
    [Load.Slug]: { high: 1, many: 1, middle: 1 },
    [Load.Armour]: { high: 1.3, many: 0.85, middle: 1.5 },
    [Load.HighExplosive]: { high: 1, many: 1, middle: 1 },
    [Load.Flak]: { high: 0.6, many: 0.5, middle: 0.4 },
    [Load.Rocket]: { high: 0.9, many: 0.9, middle: 0.7 },
    [Load.Bomb]: { high: 1.15, many: 1.2, middle: 1.35 },
    [Load.Torpedo]: { high: 1, many: 1, middle: 1 },
    [Load.Charge]: { high: 0.85, many: 1, middle: 0.6 },
};
/** Most grains of a single hit. */
const MOST = 2200;
/** Radii around the middle of the hole in which the earth starts. */
const SOURCE = 0.5;
/** Largest grains of the veil, half their width in world units for a power of 1. */
const VEIL = 34;
/** Side of the fountain that the sun shines on, as an angle on the map. */
const SUNNY = Math.atan2(SUN_DIRECTION.z, SUN_DIRECTION.x);
/** Grass does not turn to dust. */
const BELOW_GRASS = 10;
/** Share of the depth from which the cloud over snow comes. */
const SNOW_IN_CLOUD = 0.4;
/** A stream of grains that fly the same way. */
export interface Jet {
    /** Direction on the map and angle to the ground, in radians. */
    bearing: number;
    rise: number;
    /** World units that its fastest grains get above the ground. */
    height: number;
    /** Radians. */
    loose: number;
}
/** Throws the ground into the air: away from where the shot came, and all around if it came from above. */
export class Ejecta {
    private readonly jets: Jet[] = [];
    private readonly thrown: Throw = { speed: 0, seconds: 0 };
    constructor(private ctx: VfxContext, private field: GrainField) { }
    get share(): number {
        return this.field.share;
    }
    /**
     * @param radius Of the hole in world units, also where the shot was too weak for one
     * @param depth Of what it digs up
     * @param share Of the full number, less where many explode at once
     */
    burst(site: Site, radius: number, depth: number, power: number, arrival: Arrival, share: number): readonly Jet[] {
        const plan = PLANS[site.stuff];
        this.jets.length = 0;
        if (!plan) {
            return this.jets;
        }
        const { ctx, jets } = this;
        const { random } = ctx;
        const load = LOADS[arrival.load];
        const graze = getGraze(arrival), heading = Math.atan2(arrival.dz, arrival.dx);
        const force = Math.sqrt(power);
        const highest = plan.high * load.high * radius;
        const count = Math.min(MOST, ctx.amount(plan.count * load.many * Math.pow(power, 0.7) * share * this.field.share));
        const streams = Math.max(4, Math.round((6 + 8 * force) * random.range(0.75, 1.25)));
        const middle = plan.middle * load.middle * streams;
        for (let i = 0; i < streams; i++) {
            const side = random.spread(1);
            const bearing = heading + Math.PI * Math.sign(side) * Math.pow(Math.abs(side), 1 + 1.7 * graze);
            const ahead = Math.cos(bearing - heading);
            const round = i < middle ? random.range(74, 88) : random.range(plan.low, plan.steep);
            const flat = ahead > 0 ? random.range(26, 58) : random.range(58, 84);
            const rise = (round + (flat - round) * graze * 0.85) * DEGREE;
            jets.push({ bearing, rise, loose: plan.loose, height: highest * random.range(0.35, 1) * Math.sin(rise) ** 2 * (1 + 0.4 * graze * ahead) });
        }
        const tint = ctx.light.tintAt(site.x, site.z), wet = site.stuff === Stuff.Mud ? 2 : isSoaked(site) ? 1.2 : 0, coarsest = Math.min(1.5, 0.45 + 0.6 * force);
        for (let i = 0; i < count; i++) {
            const jet = jets[i % streams], luck = random.next();
            // Fine earth stays near the ground, only the tip of a jet gets as high as that.
            const reach = 0.06 + 0.94 * Math.pow(random.next(), 1.25);
            const isVeil = luck < plan.veil, isFine = luck < plan.veil + plan.fines;
            const bulk = isVeil ? 0 : isFine ? random.next() * 0.16 : Math.pow(random.next(), 2.6);
            const size = isVeil ? VEIL * force * random.range(0.28, 0.7) * (1.25 - 0.7 * reach) : plan.small + (plan.large - plan.small) * bulk * coarsest;
            // What is light flies as a cloud, what is heavy as lumps in it.
            const from = depth * (isVeil && site.stuff === Stuff.Snow ? SNOW_IN_CLOUD : 1) * (1 - reach) * random.range(0.2, 1.1);
            const tones = getTones(site, Math.max(isVeil && site.stuff === Stuff.Meadow ? BELOW_GRASS : 0, site.dug + from));
            // The veil is dark where it is thick, and pale at the tips.
            const lit = Math.cos(jet.bearing - SUNNY) * Math.cos(jet.rise);
            const tone = Math.min(tones.length - 1, Math.max(0, Math.round((isVeil ? 3.2 + 2 * reach + 1.2 * lit : 3.5 + lit) + random.spread(isVeil ? 0.7 : 1.8) - wet)));
            this.launch(isVeil ? GRAINS.mist : isFine ? plan.fine : plan.coarse, site, jet, reach * (1 - 0.5 * bulk), radius * SOURCE, size, shade(tones[tone], tint), 0.05 * (1 - reach) * random.next());
        }
        return jets;
    }
    /**
     * Sends one grain on its way.
     * @param reach Share of the height of its jet, 0 to 1
     * @param source World units around the place in which it starts
     */
    launch(type: GrainType, site: Site, { bearing, rise, height, loose }: Jet, reach: number, source: number, size: number, color: number, delay: number): void {
        const { ctx: { random, ground }, field } = this;
        const wide = loose * (1.4 - reach);
        const angle = bearing + random.spread(wide) / Math.max(0.3, Math.cos(rise)), up = Math.min(1.56, rise + random.spread(wide * 0.6));
        const { speed: vy, seconds } = getThrow(Math.max(3, height * reach), type.drag, this.thrown), out = vy / Math.tan(up);
        const vx = Math.cos(angle) * out, vz = Math.sin(angle) * out;
        const from = source * Math.sqrt(random.next());
        const x = site.x + Math.cos(angle) * from, z = site.z + Math.sin(angle) * from, y = site.y + 2 + random.next() * 5;
        // Open water is flat and keeps nothing.
        let floor = site.y, rest = site.stuff === Stuff.Lake ? 0 : random.range(0.5, 1.25);
        if (site.isByWater || (type.rest && rest)) {
            // Where it comes down the ground may be higher, or the hole may be.
            const way = (1 - Math.exp(-type.drag * seconds)) / type.drag, endX = x + vx * way, endZ = z + vz * way;
            floor = ground.floorY(endX, endZ, site.y);
            rest = !site.isByWater ? rest : ground.isAwash(endX, endZ, site.y) ? 0 : random.range(0.5, 1.25);
        }
        field.add(type, x, y, z, vx, vy, vz, getFlightSeconds(vy, y - floor, type.drag, seconds), delay, size, color, random.next(), rest);
    }
}
/** A colour in the light of its place. */
export function shade(color: number, tint: number): number {
    if (tint === NEUTRAL_TINT) {
        return color;
    }
    const part = (shift: number) => Math.min(255, (((color >> (16 - shift)) & 255) * ((tint >> shift) & 255)) >> 7) << (16 - shift);
    return part(0) | part(8) | part(16);
}
