import { PACE } from "@/engine/view3d/things/proportions";
import { dust as air } from "../air/dust/Dust";
import { Surface } from "../core/GroundModel";
import { RAZING_POWER } from "../core/GroundZeros";
import type { VfxContext } from "../core/VfxContext";
import type { Blast } from "../core/VfxSignals";
import { getCraterDepth, getCraterRadius, getScorchRadius } from "./blastClass";
import type { CombatTypes } from "./CombatTypes";
import { AT_REST, getBite, getGraze, type Arrival } from "./ground/arrival";
import type { GroundHits } from "./ground/GroundHits";
import { isSlab } from "./ground/groundStuff";
import type { Crowd } from "./Crowd";
import type { GroundFire } from "./GroundFire";
import { isHard, type GroundMatter } from "./GroundMatter";
import { HitMaterial } from "./ImpactFx";
import type { NukeFx } from "./NukeFx";
import type { SmokeSources } from "./SmokeSources";
import type { Timeline } from "./Timeline";
/** An explosion of which the sender knows what was hit. */
export interface HitBlast extends Blast {
    material?: HitMaterial;
    /** What came in, and from where. */
    arrival?: Arrival;
}
enum Place {
    Ground = 0,
    Lake = 1,
    /** Rain water in a crater: too shallow to protect the ground below. */
    Pool = 2,
    /** On the deck of a bridge or on a yard, only in the 3D view. */
    Slab = 3,
    /** On a roof or a bridge: there is no soil to throw up. */
    Structure = 4,
    Air = 5
}
/** Higher above the ground than this it is an air burst. */
const AIR_HEIGHT = 115;
const TAU = Math.PI * 2;
/** Draws every explosion and leaves its traces on the ground. */
export class BlastFx {
    private slope = { x: 0, y: 0 };
    constructor(private ctx: VfxContext, private types: CombatTypes, private timeline: Timeline, private smoke: SmokeSources,
        private crowd: Crowd, private groundFire: GroundFire, private nuke: NukeFx, private matter: GroundMatter, private hits: GroundHits) { }
    /** @param visible False for a place nobody sees: only the ground changes then */
    explode(blast: HitBlast, visible: boolean): void {
        const { x, y, z, power, kind, material } = blast;
        const place = this.findPlace(x, y, z, material);
        const armored = material === HitMaterial.Metal && power < 0.8;
        const share = visible ? this.crowd.enter(x, z, power) : 0;
        const site = visible && !armored && place <= Place.Slab && this.isThrown(blast) ? this.hits.inspect(x, y, z) : undefined;
        if (visible) {
            this.show(blast, share, place, armored);
        }
        // After that, because everything flies off the ground as it was before.
        if (kind === "nuke" && power >= RAZING_POWER && place !== Place.Air) {
            // Also on a roof: nothing is left of the house.
            this.ctx.zeros.strike({ x, y: this.ctx.ground.groundY(x, z), z }, power, getCraterRadius(power, kind));
        }
        else if (place === Place.Ground || place === Place.Pool) {
            this.markGround(blast, armored);
        }
        if (visible && blast.kind === "electric" && (place === Place.Ground || place === Place.Slab)) {
            this.hits.scald(x, y, z, power, true);
        }
        if (site) {
            const { radius, depth } = this.getHole(blast);
            this.hits.blast(site, place === Place.Ground || place === Place.Pool ? radius : 0, depth, power, blast.arrival, share);
        }
        if (visible) {
            this.smolder(blast, share, place, armored);
        }
    }
    /** Whether the ground flies as grains of its own, not as pictures. */
    private isThrown({ kind }: HitBlast): boolean {
        return this.hits.isShown && kind === "shell";
    }
    /** What goes in steeply is deep, what comes in flat ploughs along. */
    private getHole({ power, kind, arrival = AT_REST }: HitBlast): { radius: number; depth: number } {
        const { wide, deep } = kind === "shell" ? getBite(arrival, power) : { wide: 1, deep: 1 };
        const radius = getCraterRadius(power, kind) * wide;
        return { radius, depth: getCraterDepth(radius) * deep };
    }
    private show(blast: HitBlast, share: number, place: Place, armored: boolean): void {
        const { x, y, z, power, kind } = blast;
        if (kind === "nuke" && this.nuke.hasRoom) {
            this.nuke.explode(blast);
            if (place === Place.Lake) {
                this.throwWater(x, z, y, Math.min(5, power), 1);
            }
            return;
        }
        switch (kind) {
            case "electric":
                this.discharge(x, y, z, power, share);
                break;
            case "toxic":
                this.poison(x, y, z, power, share);
                break;
            case "fire":
                this.burn(x, y, z, power, share, place);
                break;
            default:
                this.burst(blast, share, place, armored);
        }
        this.ctx.bodies.blast(x, y, z, 210 * Math.pow(power, 0.45) + 60, 370 * Math.pow(power, 0.3));
    }
    private findPlace(x: number, y: number, z: number, material?: HitMaterial): Place {
        const { ground } = this.ctx;
        const floor = ground.floorY(x, z, y);
        if (this.hits.isShown && (!material || material === HitMaterial.Stone) && isSlab(this.ctx, x, y, z)) {
            return Place.Slab;
        }
        if (material === HitMaterial.Stone || material === HitMaterial.Wood) {
            return Place.Structure;
        }
        if (ground.hasRoof(x, z) || floor > ground.groundY(x, z) + 8) {
            return y > Math.max(floor, ground.roofY(x, z)) + AIR_HEIGHT ? Place.Air : Place.Structure;
        }
        if (y > this.matter.getMapY(x, z) + AIR_HEIGHT) {
            return Place.Air;
        }
        if (ground.isAwash(x, z, floor)) {
            // On the side of a ship there is as little to throw up as in the air.
            return material === HitMaterial.Metal ? Place.Air : Place.Lake;
        }
        return this.matter.isFlooded(x, z, floor) ? Place.Pool : Place.Ground;
    }
    private markGround(blast: HitBlast, armored: boolean): void {
        const { terrain } = this.ctx;
        const { x, z, power, kind, arrival = AT_REST } = blast;
        const { radius, depth } = this.getHole(blast);
        if (radius && !armored) {
            terrain.dig(x, z, radius, depth, false, { dx: arrival.dx, dz: arrival.dz, graze: getGraze(arrival) });
        }
        const scorch = getScorchRadius(power, kind);
        if (scorch) {
            // The crater has soot of its own, more of it would hide its shape.
            terrain.scorch(x, z, armored ? scorch * 0.6 : scorch, kind === "fire" || kind === "nuke" ? 0.95 : Math.min(0.5, 0.3 + power * 0.1));
        }
    }
    /** Shells, bombs, vehicles and buildings. */
    private burst(blast: HitBlast, share: number, place: Place, armored: boolean): void {
        const { ctx, types } = this;
        const { x, y, z, power, kind, arrival = AT_REST } = blast;
        const isThrown = this.isThrown(blast);
        const { kit, random, particles } = ctx;
        const force = Math.sqrt(power);
        const building = kind === "building";
        const wet = place === Place.Lake || place === Place.Pool;
        const muddy = place === Place.Ground && this.matter.isMuddy(x, z, ctx.ground.surfaceAt(x, z, y));
        // Water smothers the fire, mud some of it, armour turns most of it into sparks.
        const fire = wet || armored ? power * 0.3 : muddy ? power * 0.6 : power;
        this.flash(x, y + 20 * force, z, armored ? fire : power, share);
        kit.flash(x, y, z, 140 + 270 * force, "fire", 0.26 + 0.2 * force, Math.min(1, 0.65 + power * 0.25) * Math.max(0.5, share));
        this.throwFire(x, y + 14, z, fire, share, building);
        kit.burst(kit.spark, ctx.amount((7 + 17 * force) * share * (armored ? 2.2 : 1)), x, y + 20, z, 420 + 420 * force, 420 + 500 * force);
        for (let i = ctx.amount((fire < 0.4 ? 0 : 1 + 4.5 * force) * share); i > 0; i--) {
            const angle = random.next() * TAU;
            const speed = random.range(160, 560) * (0.6 + force * 0.4);
            particles.spawn(types.comet, x, y + 16, z, Math.cos(angle) * speed, random.range(420, 900) * (0.62 + force * 0.32), Math.sin(angle) * speed);
        }
        if (wet && !armored && !isThrown) {
            this.throwWater(x, z, y, power, share);
        }
        if (building || place === Place.Structure || (place === Place.Slab && !isThrown)) {
            this.throwRubble(x, y, z, power, share);
        }
        else if ((place === Place.Ground || place === Place.Pool || place === Place.Slab) && !armored) {
            isThrown ? this.throwDust(x, z, y, power, share, arrival) : this.throwSoil(x, z, y, wet ? power * 0.6 : power, share);
        }
        if (place === Place.Ground && !armored && power > 0.5) {
            this.rollDust(x, z, power, share);
        }
        if (!wet) {
            this.raiseSmoke(x, y, z, armored ? fire : power, share, building);
        }
    }
    private flash(x: number, y: number, z: number, power: number, share: number, palette: number = -1): void {
        const { particles } = this.ctx;
        const big = power > 0.55 && share > 0.45;
        particles.spawn(this.types.burst[big ? 1 : 0], x, y, z, 0, 0, 0, power > 2.4 && share > 0.6 ? 2 : 1, palette);
    }
    /** A heap of fireballs that go off one after the other, from the middle outwards and up. */
    private throwFire(x: number, y: number, z: number, power: number, share: number, wide: boolean): void {
        const { ctx, types, timeline } = this;
        const { kit, random, particles } = ctx;
        const force = Math.sqrt(power);
        const count = Math.max(1, Math.round((0.6 + 6.4 * Math.pow(power, 0.62)) * share));
        const reach = (30 + 52 * force) * (wide ? 1.7 : 1);
        const start = random.next() * TAU;
        for (let i = 0; i < count; i++) {
            const angle = start + i * 2.4 + random.spread(0.4);
            const away = i ? reach * random.range(0.35, 1) : 0;
            const up = i ? random.range(0, 105 * force) : 14;
            const main = power > 0.5 && i % 3 !== 2;
            const size = power > 1.8 && i % 3 === 0 && share > 0.5 ? 2 : 1;
            timeline.after(i < count * 0.35 ? i * 0.012 : (i / count) * (0.09 + 0.13 * force) * (wide ? 2.4 : 1), () =>
                particles.spawn(main ? types.fireball : types.fire, x + Math.cos(angle) * away, y + up, z + Math.sin(angle) * away,
                    Math.cos(angle) * 130, random.range(60, 240), Math.sin(angle) * 130, size));
        }
        kit.burst(kit.ember, ctx.amount(9 * force * share), x, y + 20, z, 260 * force + 120, 420 * force + 120);
    }
    private throwSoil(x: number, z: number, height: number, power: number, share: number): void {
        const { ctx, types, timeline, slope } = this;
        const { random, particles, ground, bodies } = ctx;
        // Out of the water of a pool, and where the near bank of a deep crater does not hide it.
        const y = Math.max(this.matter.getWaterY(x, z, height), ground.bankY(x, z));
        const surface = ground.surfaceAt(x, z, y);
        const row = this.matter.getSoilRow(x, z, surface);
        const muddy = this.matter.isMuddy(x, z, surface);
        const force = Math.sqrt(power);
        const big = power > 0.55;
        // The soil comes up right behind the flash, in one jet or in several.
        const jets = 1 + (power > 0.8 ? Math.min(6, Math.round((1 + power * 1.3) * share)) : 0);
        for (let i = 0; i < jets; i++) {
            const angle = (i / jets) * TAU + random.spread(0.6);
            const away = i ? 62 * force * random.range(0.6, 1.1) : 0;
            timeline.after(0.045 + i * 0.03, () =>
                particles.spawn(types.fountain[big && (!i || random.chance(0.35)) ? 2 : 1], x + Math.cos(angle) * away, y, z + Math.sin(angle) * away,
                    0, 0, 0, 1, row));
        }
        // It leaves at a right angle to the ground: on a hillside most of it flies downhill.
        ground.slope(x, z, slope);
        for (let i = ctx.amount(16 * force * share); i > 0; i--) {
            const angle = random.next() * TAU;
            const speed = random.range(120, 520) * (0.5 + force * 0.5);
            const rise = random.range(320, 920) * (0.55 + force * 0.35);
            particles.spawn(i % 3 ? types.crumb : ctx.kit.chip, x, y + 10, z, Math.cos(angle) * speed - slope.x * rise, rise,
                Math.sin(angle) * speed - slope.y * rise, 1, row);
        }
        for (let i = ctx.amount((muddy ? 12 : power < 0.4 ? 0 : 6) * force * share); i > 0; i--) {
            const angle = random.next() * TAU;
            const speed = random.range(80, 280) * (0.5 + force * 0.5);
            const rise = random.range(245, 580) * (0.55 + force * 0.35);
            bodies.spawn(isHard(surface) ? types.rubble : muddy ? types.mudClod : types.clod, x, y + 12, z, Math.cos(angle) * speed - slope.x * rise, rise,
                Math.sin(angle) * speed - slope.y * rise, -1, row);
        }
        if (muddy) {
            timeline.after(0.03, () => particles.spawn(types.column[big ? 1 : 0], x, y, z, 0, 0, 0, 1, row));
            ctx.kit.burst(ctx.kit.droplet, ctx.amount(20 * force * share), x, y + 10, z, 300 * force + 90, 700 * force + 240, 1, row);
        }
        if (surface === Surface.Grass && !this.matter.isSnowy(x, z, surface)) {
            for (let i = ctx.amount(7 * force * share); i > 0; i--) {
                particles.spawn(types.leaf, x + random.spread(60), y + 30, z + random.spread(60),
                    random.spread(330), random.range(260, 760), random.spread(330));
            }
        }
    }
    /** The finest of the ground hangs in the air between the grains, and is blown the way the shot came in. */
    private throwDust(x: number, z: number, height: number, power: number, share: number, arrival: Arrival): void {
        const { random, particles, ground, terrain } = this.ctx;
        const surface = isSlab(this.ctx, x, height, z) ? Surface.Hard : terrain.kindAt(x, z) ?? ground.surfaceAt(x, z, height);
        const row = this.matter.getDustRow(x, z, surface);
        const force = Math.sqrt(power), graze = getGraze(arrival);
        for (let i = this.ctx.amount((2 + 4.5 * force) * share * this.matter.getDustShare(x, z, surface)); i > 0; i--) {
            const angle = random.next() * TAU, out = random.range(10, 90) * force, away = 34 * force * random.next();
            const rise = random.range(60, 420) * force, along = graze * random.range(0.2, 0.8) * rise;
            this.timeline.after(random.next() * 0.08, () =>
                particles.spawn(this.types.rollingDust, x + Math.cos(angle) * away, height + 6, z + Math.sin(angle) * away,
                    Math.cos(angle) * out + arrival.dx * along, rise, Math.sin(angle) * out + arrival.dz * along, power > 1.4 && random.chance(0.5) ? 2 : 1, row, 1 + 0.5 * force));
        }
    }
    private throwWater(x: number, z: number, height: number, power: number, share: number): void {
        const { ctx, types, timeline } = this;
        const { random, particles, ground, kit, signals } = ctx;
        const y = Math.max(this.matter.getWaterY(x, z, height), ground.bankY(x, z));
        const onLake = ground.isAwash(x, z, y);
        const muddy = !onLake && this.matter.isMuddy(x, z, ground.surfaceAt(x, z, y));
        const row = muddy ? types.palettes.mud : kit.waterRow(x, z);
        const force = Math.sqrt(power);
        const big = power > 0.5;
        particles.spawn(types.column[big ? 1 : 0], x, y, z, 0, 0, 0, 1, row);
        if (onLake) {
            particles.spawn(types.foam, x, y, z, 0, 0, 0, power > 1.6 ? 2 : 1);
        }
        const more = onLake ? Math.round((power > 0.9 ? 1 + power : 0) * share) : 0;
        for (let i = 0; i < Math.min(5, more); i++) {
            const angle = random.next() * TAU;
            const away = 85 * force;
            timeline.after(random.range(0.04, 0.16), () =>
                particles.spawn(types.column[i % 2 ? 1 : 0], x + Math.cos(angle) * away, y, z + Math.sin(angle) * away));
        }
        kit.burst(kit.droplet, ctx.amount(26 * force * share), x, y + 10, z, 330 * force + 90, 760 * force + 240, 1, row);
        for (let i = muddy ? 0 : ctx.amount(7 * force * share); i > 0; i--) {
            particles.spawn(kit.steam, x + random.spread(70), y + random.range(20, 160), z + random.spread(70), random.spread(120), random.range(20, 160),
                random.spread(120));
        }
        timeline.after(onLake ? 0.35 : 0.05, () => particles.spawn(onLake ? kit.wideRipple : kit.ripple, x, y, z, 0, 0, 0, 1, row));
        signals.splash.emit({ x, y, z, size: Math.min(6, 2 + power * 2) });
    }
    private throwRubble(x: number, y: number, z: number, power: number, share: number): void {
        const { ctx, types } = this;
        const { random, particles, bodies, kit, palette } = ctx;
        const force = Math.sqrt(power);
        for (let i = ctx.amount(14 * force * share); i > 0; i--) {
            const angle = random.next() * TAU;
            const speed = random.range(120, 560) * (0.5 + force * 0.4);
            const vy = random.range(260, 860) * (0.6 + force * 0.25);
            if (i % 3) {
                particles.spawn(kit.chip, x, y + 14, z, Math.cos(angle) * speed, vy, Math.sin(angle) * speed, 1, palette.row("smoke"));
            }
            else {
                bodies.spawn(types.rubble, x, y + 14, z, Math.cos(angle) * speed * PACE, vy * PACE, Math.sin(angle) * speed * PACE);
            }
        }
        for (let i = ctx.amount(5 * force * share); i > 0; i--) {
            particles.spawn(types.rollingDust, x + random.spread(60), y + random.range(0, 60), z + random.spread(60), random.spread(240), random.range(20, 120),
                random.spread(240), power > 2 ? 2 : 1, types.palettes.dust);
        }
    }
    /** The pressure wave: a ring that runs over the ground and drives dust in front of it. */
    private rollDust(x: number, z: number, power: number, share: number): void {
        const { ctx, types } = this;
        const { random, particles, ground } = ctx;
        const y = this.matter.getMapY(x, z);
        const force = Math.sqrt(power);
        const surface = ground.surfaceAt(x, z, y);
        const dust = this.matter.getDustRow(x, z, surface);
        const dry = this.matter.getDustShare(x, z, surface);
        if (air.isShown && dry > 0.3) {
            // There the front itself takes the dust of the ground along, see `DustLifter`.
            return;
        }
        if (share > 0.4) {
            // On wet ground it drives spray instead of dust.
            particles.spawn(types.ring, x, y + 2, z, 0, 0, 0, power > 1.8 ? 2 : 1,
                dry > 0.3 ? dust : this.matter.isMuddy(x, z, surface) ? types.palettes.mud : ctx.palette.row("steam"));
        }
        const count = ctx.amount((4 + 14 * force) * share * dry);
        for (let i = 0; i < count; i++) {
            const angle = ((i + random.next()) / count) * TAU;
            const speed = random.range(430, 760) * (0.5 + force * 0.6);
            particles.spawn(types.rollingDust, x + Math.cos(angle) * 40, y + 8, z + Math.sin(angle) * 40, Math.cos(angle) * speed, random.range(8, 60),
                Math.sin(angle) * speed, power > 2 && i % 2 ? 2 : 1, dust, 0.7 + force * 0.4);
        }
    }
    private raiseSmoke(x: number, y: number, z: number, power: number, share: number, building: boolean): void {
        const { ctx, timeline } = this;
        const { random, particles, kit } = ctx;
        const force = Math.sqrt(power);
        const count = ctx.amount((1.6 + 5.5 * force) * share * (building ? 1.5 : 1));
        for (let i = 0; i < count; i++) {
            timeline.after(0.1 + (i / count) * 0.24 * force, () => {
                particles.spawn((building || power > 0.9) && i % 2 ? kit.blackSmoke : kit.smoke,
                    x + random.spread(45 * force), y + random.range(20, 120) * force, z + random.spread(45 * force),
                    random.spread(70), random.range(90, 260) * (0.6 + force * 0.4), random.spread(70), power > 2 && i % 2 ? 2 : 1);
            });
        }
    }
    /** The hot place keeps smoking, and steams in the rain and where water runs back into the crater. */
    private smolder({ x, y, z, power, kind }: HitBlast, share: number, place: Place, armored: boolean): void {
        const { ground, kit, weather } = this.ctx;
        if (place === Place.Air || place === Place.Lake || armored || power < 0.4 || kind === "nuke" || kind === "electric" || kind === "toxic") {
            return;
        }
        const force = Math.sqrt(kind === "fire" ? power * 1.3 : power);
        const steaming = place === Place.Pool || weather.rain > 0.15;
        this.smoke.add({
            type: steaming ? kit.steam : this.types.plume, x, y: (place === Place.Structure || place === Place.Slab ? y : ground.floorY(x, z, y)) + 4, z,
            seconds: 1.6 + 2.4 * force, perSecond: (5 + 5 * force) * share, radius: 22 * force, rise: 300 + 110 * force,
        });
    }
    /** Fuel and napalm: a low, rolling fire that sticks to the ground. */
    private burn(x: number, y: number, z: number, power: number, share: number, place: Place): void {
        const { ctx, types, timeline } = this;
        const { kit, random, particles, ground } = ctx;
        const force = Math.sqrt(power);
        this.flash(x, y + 20, z, power * 0.8, share);
        kit.flash(x, y, z, 260 + 300 * force, "fire", 0.5 + 0.35 * force, 1);
        const count = Math.max(2, Math.round((2 + 8 * Math.pow(power, 0.7)) * share));
        for (let i = 0; i < count; i++) {
            const angle = (i / count) * TAU + random.spread(0.4);
            const away = random.range(0.2, 1) * 120 * force;
            timeline.after(random.range(0, 0.16 + 0.1 * force), () => {
                const fx = x + Math.cos(angle) * away * 0.5;
                const fz = z + Math.sin(angle) * away * 0.5;
                particles.spawn(i % 3 ? types.fireball : types.fire, fx, Math.max(y, ground.floorY(fx, fz, y)) + random.range(8, 50), fz,
                    Math.cos(angle) * 300 * force, random.range(60, 260), Math.sin(angle) * 300 * force, power > 1.8 && i % 2 ? 2 : 1, -1, 1.25);
            });
        }
        kit.burst(kit.ember, ctx.amount(26 * force * share), x, y + 20, z, 420 * force, 560 * force);
        kit.burst(kit.spark, ctx.amount(10 * force * share), x, y + 20, z, 500, 620);
        this.raiseSmoke(x, y + 20, z, power * 1.3, share, true);
        if (place !== Place.Air) {
            this.groundFire.ignite(x, y, z, 95 * force, Math.round(Math.min(3 + 6 * force, 7 * power * power) * share));
        }
    }
    private discharge(x: number, y: number, z: number, power: number, share: number): void {
        const { ctx, types, timeline } = this;
        const { kit, random, particles, palette } = ctx;
        const electric = palette.row("electric");
        const force = Math.sqrt(power);
        this.flash(x, y + 24, z, power, share, electric);
        kit.flash(x, y, z, 300 + 260 * force, "electric", 0.3 + 0.16 * force, 1);
        const arcs = Math.max(2, Math.round((3 + 6 * force) * share));
        for (let i = 0; i < arcs; i++) {
            timeline.after(i * 0.035, () =>
                particles.spawn(types.arc, x + random.spread(80 * force), y + random.range(6, 90), z + random.spread(80 * force)));
        }
        kit.burst(kit.spark, ctx.amount(24 * force * share), x, y + 20, z, 700, 760, 1, electric);
        kit.burst(kit.ember, ctx.amount(10 * force * share), x, y + 20, z, 300, 420, 1, electric);
        // Nothing burns yet: what was hit only smokes, thinly and for a while.
        for (let i = ctx.amount(9 * force * share); i > 0; i--) {
            timeline.after(random.range(0.06, 0.7), () =>
                particles.spawn(types.gunSmoke, x + random.spread(38), y + random.range(8, 80), z + random.spread(38), random.spread(40), random.range(70, 190), random.spread(40), random.range(1, 1.8)));
        }
        if (ctx.weather.wetness > 0.3 || ctx.weather.rain > 0.1) {
            kit.burst(kit.steam, ctx.amount(6 * share), x, y + 10, z, 160, 90);
        }
    }
    /** A heavy cloud that creeps along the ground. */
    private poison(x: number, y: number, z: number, power: number, share: number): void {
        const { ctx, types } = this;
        const { kit, random, particles, palette } = ctx;
        const toxic = palette.row("acid");
        const force = Math.sqrt(power);
        this.flash(x, y + 20, z, power * 0.6, share, toxic);
        kit.flash(x, y, z, 260 + 240 * force, "acid", 0.7, 0.9);
        const count = ctx.amount((6 + 16 * force) * share);
        for (let i = 0; i < count; i++) {
            const angle = random.next() * TAU;
            const speed = random.range(80, 900) * force;
            particles.spawn(types.gas, x, y + random.range(6, 40), z, Math.cos(angle) * speed, random.range(6, 90), Math.sin(angle) * speed);
        }
        kit.burst(kit.droplet, ctx.amount(14 * force * share), x, y + 12, z, 330, 620, 1, toxic);
    }
}
