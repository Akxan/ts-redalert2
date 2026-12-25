import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import { Layer } from "../../terrain/crater/strata";
import { LAYERS, ROWS, Tone } from "../../terrain/terrainTones";
import type { CombatTypes } from "../CombatTypes";
import type { GroundMatter } from "../GroundMatter";
import type { Timeline } from "../Timeline";
import { AT_REST, getGraze, Load, type Arrival } from "./arrival";
import { Ejecta, shade, type Jet } from "./Ejecta";
import { FishKill } from "./FishKill";
import { GrainField } from "./GrainField";
import { GRAINS } from "./grainTypes";
import { getTones, inspect, isSoaked, isWet, Stuff, type Site } from "./groundStuff";
import { Remains } from "./Remains";
import { Scar, ScarLayer } from "./ScarLayer";
import { WaterBurst } from "./WaterBurst";
const DEGREE = Math.PI / 180;
/** Grains at once for each light particle that a level allows. */
const GRAINS_PER_PARTICLE = 1.8;
const MOST_GRAINS = 14000;
const SCARS_PER_DECAL = 0.2;
/** Radii of a hole that the cracks around it reach. */
const STAR = 2.4;
/** Seconds that cracks stay. Snow and rain cover them sooner. */
const SCAR_SECONDS = 110;
/** Flatter than this a shot can bounce off what is hard, and off water. */
const BOUNCES = 24 * DEGREE;
/** Splinters of a flak shell that are seen to hit the ground. */
const SHOWER = 7;
const HARD = new Set([Stuff.Rock, Stuff.Asphalt, Stuff.Concrete, Stuff.Ice]);
/**
 * What shells, bombs and bullets do to the ground in the 3D view. All of it follows from what arrives, how flat and
 * how hard it does, and from what it meets there.
 */
export class GroundHits {
    private readonly field: GrainField;
    private readonly ejecta: Ejecta;
    private readonly water: WaterBurst;
    private readonly fish: FishKill;
    private readonly scars: ScarLayer;
    private readonly remains: Remains;
    constructor(private ctx: VfxContext, private types: CombatTypes, private timeline: Timeline, private matter: GroundMatter) {
        this.field = new GrainField(ctx.root, ctx.wind);
        this.ejecta = new Ejecta(ctx, this.field);
        this.fish = new FishKill(ctx, timeline);
        this.water = new WaterBurst(ctx, types, timeline, this.ejecta, this.fish);
        this.scars = new ScarLayer(ctx);
        this.remains = new Remains(ctx, types);
    }
    /** The classic view has its own pictures of all this. */
    get isShown(): boolean {
        return viewFrame.isSolid;
    }
    setQuality(profile: QualityProfile): void {
        this.field.setCapacity(Math.min(MOST_GRAINS, Math.round(profile.maxParticles * GRAINS_PER_PARTICLE)));
        this.scars.setLimit(Math.round(profile.maxDecals * SCARS_PER_DECAL));
        this.remains.setQuality(profile);
    }
    update(dt: number): void {
        this.field.update(dt);
        this.scars.update(dt);
        this.fish.update(dt);
        this.remains.update(dt);
    }
    dispose(): void {
        this.field.dispose();
        this.scars.dispose();
    }
    /** The place as it is before the hit changes it. */
    inspect(x: number, y: number, z: number): Site {
        return inspect(this.ctx, this.matter, x, y, z);
    }
    /**
     * Something exploded. Call it when the hole is there already, or the grains would land in the air.
     * @param radius Of the hole, 0 if there is none
     */
    blast(site: Site, radius: number, depth: number, power: number, arrival: Arrival = AT_REST, share = 1): void {
        const { field, scars } = this;
        if (radius) {
            field.clear(site.x, site.z, radius * 1.15);
            scars.clear(site.x, site.z, radius * 1.3);
        }
        if (arrival.load === Load.Flak) {
            this.shower(site, power, arrival, share);
            return;
        }
        if (isWet(site)) {
            this.water.burst(site, power, arrival, share);
            if (site.stuff !== Stuff.Pool) {
                if (arrival.load === Load.Armour) {
                    this.bounce(site, power, arrival);
                }
                return;
            }
        }
        // Without a hole it only scratches the surface.
        const wide = radius || 90 * Math.sqrt(power), deep = radius ? depth : 14 * Math.sqrt(power);
        const bed = site.stuff === Stuff.Pool ? { ...site, y: site.y - site.depth, stuff: Stuff.Mud } : site;
        const jets = this.ejecta.burst(bed, wide, deep, site.stuff === Stuff.Pool ? power * 0.4 : power, arrival, share);
        this.remains.throwOut(bed, wide, power, jets, share);
        if (site.stuff === Stuff.Ice) {
            // The water below it comes up through the hole.
            this.water.spurt(site, 2.6 * Math.sqrt(power), arrival);
        }
        if (arrival.load === Load.Rocket) {
            this.burnOn(site, jets, power, share);
        }
        if (HARD.has(site.stuff)) {
            this.crack(site, wide, radius > 0, arrival);
            if (arrival.load === Load.Armour) {
                this.bounce(site, power, arrival);
            }
        }
    }
    /** A bullet or splinter. @param size 1 = of a rifle */
    bullet(x: number, y: number, z: number, size: number, arrival: Arrival): void {
        const { ctx, types } = this;
        const { random, light } = ctx;
        const site = this.inspect(x, y, z), graze = getGraze(arrival);
        if (isWet(site)) {
            this.water.spurt(site, size, arrival);
            this.bounce(site, 0.05 * size, arrival);
            return;
        }
        const isHard = HARD.has(site.stuff), tint = light.tintAt(x, z), wet = isSoaked(site) ? 1 : 0;
        const [coarse, fine] = site.stuff === Stuff.Mud ? [GRAINS.mud, GRAINS.mud] : site.stuff === Stuff.Snow ? [GRAINS.snow, GRAINS.snow]
            : site.stuff === Stuff.Sand ? [GRAINS.sand, GRAINS.crumb] : isHard ? [site.stuff === Stuff.Ice ? GRAINS.plate : GRAINS.stone, GRAINS.grit] : [GRAINS.clod, GRAINS.crumb];
        const heading = Math.atan2(arrival.dz, arrival.dx);
        const high = (isHard ? 46 : 74) * size * random.range(0.6, 1.4);
        const jet: Jet = { bearing: heading, rise: 0, height: high, loose: isHard ? 0.2 : 0.05 };
        for (let i = ctx.amount((isHard ? 11 : 19) * size); i > 0; i--) {
            // A thin spurt that leans forward. Some of it comes out along the way it went in.
            const isBack = random.chance(0.25), isVeil = i < 1 + size * (1 - wet), isFine = !random.chance(0.22);
            jet.bearing = heading + (isBack ? Math.PI : 0) + random.spread(0.9);
            jet.rise = random.range(isHard ? 48 : 74, 88) * DEGREE - graze * (isBack ? 0 : 0.34) * random.next();
            const tones = getTones(site, isVeil && site.stuff === Stuff.Meadow ? 12 : random.next() * 12);
            this.ejecta.launch(isVeil ? GRAINS.mist : isFine ? fine : coarse, site, jet, isVeil ? random.range(0.25, 0.6) : Math.pow(random.next(), 1.1), 3,
                isVeil ? random.range(5, 9) * size : random.range(0.8, isFine ? 1.9 : 3.4) * Math.sqrt(size),
                shade(tones[Math.min(7, Math.max(0, random.int(2, 6) - wet + (isVeil ? 1 : 0)))], tint), random.next() * 0.02);
        }
        if (isHard) {
            for (let i = ctx.amount(2 * size); i > 0; i--) {
                const angle = heading + random.spread(0.9), speed = random.range(150, 420);
                ctx.particles.spawn(ctx.kit.spark, x, site.y + 4, z, Math.cos(angle) * speed, random.range(60, 360), Math.sin(angle) * speed);
            }
            ctx.particles.spawn(types.gunSmoke, x, site.y + 6, z, random.spread(30), random.range(20, 60), random.spread(30), 1, ctx.palette.row("smoke"), 0.7);
            this.bounce(site, 0.05 * size, arrival);
        }
    }
    /** Hot matter that a bolt or a ray throws out of the ground, and the mark it leaves. */
    scald(x: number, y: number, z: number, power: number, isBolt: boolean): void {
        if (!this.isShown) {
            return;
        }
        const { ctx: { random }, scars, field, ctx } = this;
        const site = this.inspect(x, y, z);
        if (isWet(site)) {
            return;
        }
        if (isBolt) {
            scars.add({ kind: Scar.Bolt, x, y: site.y, z, size: 46 + 34 * power, color: 0x120d0a, strength: 0.72, seconds: this.getScarSeconds() * 0.6 });
        }
        const jet: Jet = { bearing: 0, rise: 0, height: 60 + 60 * power, loose: 0.3 };
        for (let i = ctx.amount(5 + 7 * power); i > 0 && field.capacity; i--) {
            jet.bearing = random.next() * Math.PI * 2;
            jet.rise = random.range(35, 80) * DEGREE;
            const isHot = random.chance(0.5), tones = getTones(site, random.next() * 12);
            this.ejecta.launch(isHot ? GRAINS.ember : GRAINS.crumb, site, jet, random.next(), 8, random.range(1.4, 3.6), isHot ? 0xffffff : tones[random.int(1, 4)], 0);
        }
    }
    private getScarSeconds(): number {
        const { weather, random } = this.ctx;
        return SCAR_SECONDS * random.range(0.7, 1) * (1 - 0.4 * weather.rain) * (1 - 0.6 * weather.snowfall);
    }
    /** Many small spurts around the place. */
    private shower(site: Site, power: number, arrival: Arrival, share: number): void {
        const { random } = this.ctx;
        const reach = 40 + 90 * Math.sqrt(power);
        for (let i = Math.max(2, Math.round(SHOWER * share)); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, away = reach * Math.sqrt(random.next());
            const x = site.x + Math.cos(angle) * away, z = site.z + Math.sin(angle) * away;
            const splinter = { ...arrival, dx: Math.cos(angle), dz: Math.sin(angle), steep: 50 * DEGREE, load: Load.Slug };
            this.timeline.after(random.next() * 0.09, () => this.bullet(x, site.y, z, 1.2, splinter));
        }
    }
    /** The propellant of a rocket burns on in the air and on the ground. */
    private burnOn(site: Site, jets: readonly Jet[], power: number, share: number): void {
        const { ctx, ejecta } = this;
        const { random } = ctx;
        for (let i = ctx.amount(22 * Math.sqrt(power) * share); i > 0 && jets.length; i--) {
            const jet = random.pick(jets);
            ejecta.launch(GRAINS.ember, site, { ...jet, loose: 0.4 }, random.range(0.3, 1.1), 10, random.range(1.6, 4.4), 0xffffff, random.next() * 0.04);
        }
    }
    /** Ice breaks in a white star, a road in a dark one, rock keeps a bright scar where something scraped along. */
    private crack(site: Site, wide: number, isHole: boolean, arrival: Arrival): void {
        const { scars } = this;
        const { stuff, x, y, z } = site;
        const seconds = this.getScarSeconds(), heading = Math.atan2(arrival.dz, arrival.dx);
        if (stuff === Stuff.Rock) {
            const graze = getGraze(arrival);
            scars.add({ kind: Scar.Scrape, x: x + arrival.dx * wide * 0.4, y, z: z + arrival.dz * wide * 0.4, size: wide * (0.8 + graze), heading, color: LAYERS[Layer.Bedrock][7], strength: 0.75, seconds });
            return;
        }
        const color = stuff === Stuff.Ice ? ROWS[Tone.Ice][7] : stuff === Stuff.Concrete ? 0x2b2723 : 0x0b0b0e;
        scars.add({ kind: Scar.Star, x, y, z, size: wide * (isHole ? STAR : 1.7), hole: isHole ? 0.92 / STAR : 0, color, strength: stuff === Stuff.Ice ? 0.9 : 0.8, seconds });
    }
    /** What comes in flat can fly on: it touches the ground or the water again further away, weaker every time. */
    private bounce(site: Site, power: number, arrival: Arrival): void {
        const { ctx: { random, particles, ground }, types, timeline } = this;
        const flat = 1 - arrival.steep / BOUNCES;
        if (flat <= 0 || !(arrival.dx || arrival.dz) || !random.chance(flat * (isWet(site) ? 0.8 : 0.5))) {
            return;
        }
        const turn = Math.atan2(arrival.dz, arrival.dx) + random.spread(isWet(site) ? 0.16 : 0.5);
        const dx = Math.cos(turn), dz = Math.sin(turn), speed = random.range(1100, 1900);
        particles.spawn(types.ricochet, site.x, site.y + 4, site.z, dx * speed, speed * random.range(0.1, 0.5), dz * speed);
        if (!isWet(site) && power < 0.2) {
            return;
        }
        let way = 0, step = random.range(110, 230) * (1 + power), size = power > 0.15 ? 2.4 : 0.9;
        for (let i = random.int(1, 3); i > 0; i--) {
            way += step;
            step *= 0.62;
            size *= 0.68;
            const x = site.x + dx * way, z = site.z + dz * way, own = size;
            timeline.after(way / 900, () => {
                if (ground.isAwash(x, z, site.y) === isWet(site)) {
                    this.touch(x, site.y, z, own, { ...arrival, dx, dz });
                }
            });
        }
    }
    private touch(x: number, y: number, z: number, size: number, arrival: Arrival): void {
        const site = this.inspect(x, y, z);
        if (isWet(site)) {
            this.water.spurt(site, size, arrival);
        }
        else {
            this.bullet(x, y, z, size, { ...arrival, steep: BOUNCES });
        }
    }
}
