import type { Figure } from "@/engine/view3d/model/Figure";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { isDead } from "@/game/horde/kinds";
import { Shine } from "../../core/cloudShader";
import { Surface } from "../../core/GroundModel";
import { Animation, GroundRule, ParticleType } from "../../core/ParticlePool";
import { Budget } from "../../gore/Budget";
import type { WoundKind } from "../../core/VfxSignals";
import { isMachine, type Soldier } from "../../gore/readCasualty";
import { defineMachineSprites } from "../../wreck/sprites/machineSprites";
import type { TargetState } from "../HitState";
import { defineHitSprites } from "../hitSprites";
import { HitSource } from "../HitSource";
import { Force, getForceLevel } from "../hitTable";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import type { Blow } from "../MatchBlows";
import { Build, Cause } from "./choose";
import type { Helmets } from "./Helmets";
import { Spot } from "./Jolt";
import { Mode } from "./Mode";
import { findCloth } from "./modelColors";
import type { Landing } from "./PeopleHits";
import type { StruckBody } from "./StruckBody";
/** What lies on somebody or drips from him, and is beaten off by a blow. */
enum Coat {
    Dust,
    Snow,
    Mud,
    Wet
}
/** Share from which on snow, mud and water count. */
const SNOWY = 0.3;
const MUDDY = 0.4;
const RAINY = 0.3;
/** Water in which somebody lies or stands, in world units. */
const DEEP = 5;
/** Compared to the pictures of the classic view, the things of the 3D view are fine. */
const SHRED = 0.55;
const FLAME = 0.42;
/** Share of the speed of somebody who runs that the flames on him have. */
const KEEPING_UP = 0.85;
const ARC = 0.42;
/** Bullets of one burst that show, and seconds between them. */
const BURST: Partial<Record<HitSource, number>> = { [HitSource.MachineGun]: 2, [HitSource.Autocannon]: 1, [HitSource.Flak]: 2 };
const STITCH = 0.07;
/** Places that the next bullet of a burst hits. */
const NEXT = [Spot.Shoulder, Spot.Chest, Spot.Belly, Spot.Arm, Spot.Hip, Spot.Leg] as const;
/** How much dust lies on every ground, compared to dry earth: there is hardly any between blades of grass. */
const DUSTY: Record<Surface, number> = {
    [Surface.Soil]: 0.8, [Surface.Grass]: 0.45, [Surface.Hard]: 0.8, [Surface.Rock]: 0.6, [Surface.Sand]: 1, [Surface.Snow]: 0.9, [Surface.Water]: 0,
};
/** Teeth and saws tear on for some moments: how often, and seconds between two of them. */
const TEARS = 4;
const TEARING = 0.13;
const SAWING = 0.075;
/** Share of the hits on an arm or on the back that meet what he carries. */
const GEAR = 0.3;
/** A bullet that a helmet stops costs little blood. */
const STOPPED = 0.35;
/** How often a blow on the head knocks out teeth: of an animal, and of a soldier who is hit hard. Compared to a chip of stone they are small. */
const FANGS = 0.7;
const TEETH = 0.35;
const TOOTH = 0.4;
/** Seconds that a wound drips, and between two drops. */
const DRIPPING = 9;
const BETWEEN = 0.42;
/** A hard hit there can open an artery: from which strength on, how often, how many beats of the heart pump it out, and seconds between two of them. */
const ARTERIES: readonly Spot[] = [Spot.Head, Spot.Shoulder, Spot.Arm, Spot.Hip, Spot.Leg];
const DEEP_WOUND = 0.6;
const ARTERY = 0.4;
const BEATS: readonly [number, number] = [4, 9];
const HEARTBEAT = 0.46;
/** Places that burn on somebody: more on the arms and on the back than elsewhere. */
const BURNING = [Spot.Arm, Spot.Arm, Spot.Shoulder, Spot.Back, Spot.Back, Spot.Chest, Spot.Hip, Spot.Leg] as const;
const ANYWHERE = [Spot.Head, Spot.Shoulder, Spot.Arm, Spot.Chest, Spot.Belly, Spot.Back, Spot.Leg] as const;
/** Force from which on it is heard and seen that somebody or something comes down. */
const SOFT = 0.12;
/** Seconds that somebody drips after he has been in the water. */
const SOAKED = 9;
/** World units to the side of his feet at which a bullet that has missed him goes into the ground, and above them at which it goes past. */
const PAST = 34;
const EAR = 78;
/** What one body loses for a while. */
interface Bleeding {
    readonly spot: Spot;
    readonly side: number;
    left: number;
    next: number;
    /** Beats of the heart that still pump it out, and seconds until the next one. */
    beats: number;
    beat: number;
}
/** What flies off people and animals of the 3D view who are hit, besides their blood: cloth, dust, snow, sparks, smoke, flames, water. */
export class BodyFx {
    /** A shred of cloth, in the colours of `teamRow`. It flutters down. */
    private readonly shred: ParticleType;
    private readonly arc: ParticleType;
    /** Fine dust, snow or water beaten out of cloth. */
    private readonly puff: ParticleType;
    private readonly bleeding = new WeakMap<object, Bleeding>();
    private readonly wet = new WeakMap<object, number>();
    private readonly at = { x: 0, y: 0, z: 0 };
    /** Shots that go past somebody and are heard and seen. */
    private readonly misses = new Budget(5, 7);
    /** @param bodyOf Finds the body of somebody again, a moment later */
    constructor(private readonly tools: HitTools, private readonly helmets: Helmets, private readonly bodyOf: (target: object) => StruckBody | undefined) {
        const { ctx: { sprites, palette } } = tools, { flake, dust } = defineHitSprites(sprites);
        this.shred = new ParticleType({
            sprite: flake, palettes: [palette.row("master")], life: [0.9, 2], animation: Animation.Loop, fps: 9, gravity: 330, drag: 2.4, wind: 0.8, jitter: 260,
            ground: GroundRule.Stop, nearer: 5, coverage: [1, 1, 1, 0.5], flags: 0,
        });
        this.arc = new ParticleType({
            sprite: defineMachineSprites(sprites).arc, palettes: [palette.row("electric")], life: [0.05, 0.12], lit: false, animation: Animation.Still, turned: true, nearer: 12,
            shine: Shine.Arc,
        });
        this.puff = new ParticleType({ sprite: dust[0], palettes: [palette.row("dust")], life: [0.3, 0.75], drag: 3, gravity: 30, wind: 0.6, jitter: 30, nearer: 5, priority: 0 });
    }
    /** A blow lands. @param isBleeding Somebody with blood in him, and it may be shown */
    strike(blow: Blow, landing: Landing, figure: Figure, body: StruckBody, isBleeding: boolean): void {
        const { source, dx, dz, target, force } = blow, { x, y, z, spot, cause, build } = landing, { ctx, types } = this.tools, { random, particles, kit, signals, palette } = ctx;
        const level = getForceLevel(force), isHeavy = level === Force.Heavy, isRobot = isMachine(target as unknown as Soldier);
        const bleed = (kind: WoundKind, strength: number, wayX = dx, wayZ = dz) => {
            if (isBleeding) {
                signals.wound.emit({ x, y, z, dirX: wayX, dirZ: wayZ, strength: Math.min(1, strength), kind, isRotten: isDead(target.name ?? "") });
                this.keepBleeding(target, landing, strength);
            }
        };
        if (landing.mode === Mode.Swimming) {
            this.splash(figure, x, z, 0.35 + 0.8 * force);
        }
        if (isRobot && cause !== Cause.Current && cause !== Cause.Flame) {
            this.spark(x, y, z, -dx, -dz, 3 + 5 * force);
            kit.burst(types.oil, ctx.amount(2 + 4 * force), x, y, z, 120, 240);
        }
        switch (cause) {
            case Cause.Bullet: {
                const isStopped = spot === Spot.Head && build === Build.Human && this.helmets.isHard(target);
                this.beat(figure, x, y, z, -dx, -dz, force);
                if (isStopped) {
                    this.ring(x, y, z, dx, dz, force);
                }
                else {
                    signals.body.emit({ x, y, z, sound: source === HitSource.Sniper ? "pierce" : "bullet", force });
                    this.tear(target, figure, x, y, z, dx, dz, isHeavy ? 3 : level === Force.Solid ? 1.4 : 0.5);
                }
                if ((spot === Spot.Arm || spot === Spot.Back) && build === Build.Human && random.chance(GEAR)) {
                    this.spark(x, y, z, -dx, -dz, 3);
                    signals.body.emit({ x, y, z, sound: "gear", force: 0.4 + 0.5 * force });
                }
                if (source === HitSource.Flak || source === HitSource.Autocannon) {
                    particles.spawn(types.plume, x, y, z, -dx * 30, 40, -dz * 30, 0.8);
                }
                bleed(source === HitSource.Sniper ? "pierced" : source === HitSource.Rifle ? "shot" : "stitch", isStopped ? force * STOPPED : source === HitSource.Sniper ? 0.4 + 0.6 * force : force);
                this.stitch(blow, landing.mode, BURST[source] ?? 0, isBleeding);
                break;
            }
            case Cause.Blast:
                // The pressure goes through his clothes, splinters follow.
                for (let n = ctx.amount(2 + 3 * force); n > 0; n--) {
                    this.beat(figure, x + random.spread(16), figure.place.y + random.range(20, 85), z + random.spread(16), dx, dz, 0.5 + 0.5 * force);
                }
                particles.spawn(types.plume, x, y, z, dx * 60, 50, dz * 60, 1);
                this.tear(target, figure, x, y, z, dx, dz, 1 + 4 * force);
                bleed("blown", force * 0.8);
                signals.body.emit({ x, y, z, sound: "blow", force });
                break;
            case Cause.Bite:
            case Cause.Saw:
                signals.body.emit({ x, y, z, sound: "tear", force });
                this.bite(target, spot, landing.side, cause === Cause.Saw, force, isBleeding);
                break;
            case Cause.Contact:
                this.beat(figure, x, y, z, dx, dz, 0.4 + 0.6 * force);
                signals.body.emit({ x, y, z, sound: "blow", force });
                if (isHeavy) {
                    bleed("blown", force * 0.4);
                }
                break;
            case Cause.Flame:
                kit.burst(kit.ember, ctx.amount(2 + 4 * force), x, y, z, 90, 190);
                break;
            case Cause.Beam:
                particles.spawn(types.star[0], x, y, z, 0, 0, 0, 1);
                particles.spawn(types.plume, x, y, z, dx * 25, 70, dz * 25, 1);
                kit.burst(kit.ember, ctx.amount(3 + 5 * force), x, y, z, 110, 210);
                this.tear(target, figure, x, y, z, dx, dz, 0.8);
                break;
            case Cause.Current:
                particles.spawn(types.star[1], x, y, z, 0, 0, 0, 0.8, palette.row("electric"));
                kit.flash(x, y, z, 120, "electric", 0.16, 0.75);
                kit.burst(types.crackle, ctx.amount(5 + 6 * force), x, y, z, 170, 260);
                signals.body.emit({ x, y, z, sound: "arc", force });
                break;
            case Cause.Sound:
                for (let n = ctx.amount(2 + 3 * force); n > 0; n--) {
                    this.beat(figure, x + random.spread(18), figure.place.y + random.range(15, 90), z + random.spread(18), random.spread(1), random.spread(1), force);
                }
                break;
        }
        if (spot === Spot.Head && isBleeding && (cause === Cause.Bullet || cause === Cause.Contact) && level !== Force.Graze && random.chance(build === Build.Beast ? FANGS : isHeavy ? TEETH : 0)) {
            for (let n = ctx.amount(random.range(1, 4)); n > 0; n--) {
                particles.spawn(kit.chip, x, y, z, (dx + random.spread(0.7)) * random.range(60, 200), random.range(60, 210), (dz + random.spread(0.7)) * random.range(60, 200), TOOTH, palette.row("snow"));
            }
        }
        if (isHeavy && landing.mode === Mode.Upright && build === Build.Human && cause !== Cause.Current && cause !== Cause.Flame && random.chance(0.55)) {
            const { x: hx, y: hy, z: hz } = this.find(body, figure, Spot.Head, 0);
            signals.body.emit({ x: hx, y: hy, z: hz, sound: "breath", force });
        }
    }
    update(dt: number): void {
        this.misses.refill(dt);
    }
    /**
     * A bullet has gone past somebody: it cracks, and the ground jumps up at his feet.
     * @param x, z Where it came down
     * @param isSpent It has hit somebody else
     */
    miss({ position }: HitTarget, x: number, z: number, dx: number, dz: number, closeness: number, isSpent: boolean): void {
        if (!this.misses.take()) {
            return;
        }
        const { ctx } = this.tools, { random, particles, kit, ground, terrain, signals } = ctx, place = position.worldPosition;
        signals.body.emit({ x: place.x, y: place.y + EAR, z: place.z, sound: "whip", force: closeness });
        if (isSpent) {
            return;
        }
        const wayX = x - place.x, wayZ = z - place.z, way = Math.max(1, Math.hypot(wayX, wayZ)), out = Math.min(way, PAST), atX = place.x + (wayX / way) * out + random.spread(8), atZ = place.z + (wayZ / way) * out + random.spread(8);
        if (terrain.waterAt(atX, atZ) > DEEP) {
            kit.splash(atX, place.y + 3, atZ, 0.35);
            return;
        }
        const y = ground.floorY(atX, atZ, place.y), row = kit.surfaceRow(ground.surfaceAt(atX, atZ, place.y));
        particles.spawn(this.puff, atX, y + 5, atZ, dx * 20, random.range(60, 110), dz * 20, 0.6, row);
        for (let n = ctx.amount(4); n > 0; n--) {
            particles.spawn(kit.chip, atX, y + 3, atZ, dx * 45 + random.spread(60), random.range(110, 260), dz * 45 + random.spread(60), 0.55, row);
        }
    }
    /** His helmet was struck off, or it has stopped a bullet: it rings. */
    ring(x: number, y: number, z: number, dx: number, dz: number, force: number): void {
        const { ctx: { particles, random, signals }, types } = this.tools;
        particles.spawn(types.star[0], x, y, z, 0, 0, 0, 1);
        this.spark(x, y, z, -dx * 0.4, -dz * 0.4, 3 + 5 * force);
        if (random.chance(0.6)) {
            const speed = random.range(700, 1300);
            particles.spawn(types.ricochet, x, y, z, (dx + random.spread(0.6)) * speed, random.range(0.1, 0.5) * speed, (dz + random.spread(0.6)) * speed);
        }
        signals.body.emit({ x, y, z, sound: "helmet", force });
    }
    /** He comes down on the ground: what lies there is thrown up, and what he carries rattles. */
    land(target: HitTarget, figure: Figure, body: StruckBody, force: number): void {
        const { ctx } = this.tools, { random, particles, kit, ground, terrain, signals } = ctx, { y } = figure.place, { x, z } = this.find(body, figure, Spot.Belly, 0);
        if (target.zone === ZoneType.Water || terrain.waterAt(x, z) > DEEP) {
            this.splash(figure, x, z, 0.5 + force);
            signals.body.emit({ x, y, z, sound: "fall", force });
            return;
        }
        const surface = ground.surfaceAt(x, z, y), row = kit.surfaceRow(surface), isHard = surface === Surface.Hard || surface === Surface.Rock, dusty = DUSTY[surface];
        for (let n = ctx.amount(2 + 5 * force * dusty); n > 0; n--) {
            const round = random.next() * Math.PI * 2, out = random.range(40, 120) * (0.5 + force), dx = Math.cos(round), dz = Math.sin(round);
            particles.spawn(this.puff, x + dx * 26, y + 5, z + dz * 26, dx * out, random.range(10, 45), dz * out, (0.42 + 0.35 * force) * (0.5 + 0.5 * dusty), row);
        }
        if (!isHard) {
            kit.burst(kit.chip, ctx.amount(2 + 4 * force), x, y + 5, z, 110, 190, 0.5, row);
        }
        signals.body.emit({ x, y, z, sound: "fall", force });
    }
    /** What goes on for a while: fire on his clothes, current, blood that drips, water that runs out of them. */
    linger(target: HitTarget, { burning, shocked }: TargetState, figure: Figure, body: StruckBody, dt: number, isBleeding: boolean): void {
        const { ctx, types } = this.tools, { random, particles, kit, signals } = ctx, share = ctx.amount(100) / 100, { harm } = body;
        const isIn = target.zone === ZoneType.Water, fallen = body.takeFall(), knelt = body.takeKnees(), noise = body.takeNoise(), { weapon } = body;
        if (fallen > SOFT) {
            this.land(target, figure, body, fallen);
        }
        if (knelt > SOFT && !isIn) {
            const { x, y, z } = figure.place;
            signals.body.emit({ x, y, z, sound: "knees", force: knelt });
        }
        if (noise) {
            const { x, y, z } = this.find(body, figure, Spot.Chest, 0);
            signals.body.emit({ x, y, z, sound: noise, force: 0.5 });
        }
        if (weapon.impact > SOFT) {
            const [x, y, z] = weapon.place;
            signals.body.emit({ x, y, z, sound: "rifle", force: weapon.impact });
        }
        weapon.impact = 0;
        if (burning > 0 && !isIn) {
            if (random.chance(share * dt * 16)) {
                const { x, y, z } = this.find(body, figure, random.pick(BURNING), random.sign());
                // It burns on him, so it goes where he goes.
                particles.spawn(types.lick, x, y, z, body.speedX * KEEPING_UP + random.spread(8), 26, body.speedZ * KEEPING_UP + random.spread(8), FLAME * random.range(0.7, 1.15) * Math.min(1, 0.5 + burning * 0.4));
            }
            if (random.chance(share * dt * 7)) {
                const { x, y, z } = this.find(body, figure, Spot.Shoulder, random.sign());
                particles.spawn(types.plume, x, y + 6, z, 0, 80, 0, 0.8);
            }
        }
        const current = Math.max(shocked, harm.shaken);
        if (current > 0 && random.chance(share * dt * Math.min(16, 3 + 7 * current))) {
            const { x, y, z } = this.find(body, figure, random.pick(ANYWHERE), random.sign());
            particles.spawn(this.arc, x, y, z, 0, 0, 0, ARC * random.range(0.6, 1.1));
            if (random.chance(0.4)) {
                kit.burst(types.crackle, 1, x, y, z, 110, 170);
            }
            if (random.chance(0.25)) {
                // Scorched cloth.
                particles.spawn(types.plume, x, y, z, 0, 55, 0, 0.6);
            }
        }
        const wound = isBleeding ? this.bleeding.get(target) : undefined;
        if (wound) {
            wound.left -= dt;
            wound.next -= dt;
            if (wound.next <= 0) {
                wound.next = BETWEEN * random.range(0.5, 1.6) / Math.max(0.15, share * Math.min(1, 0.35 + wound.left / DRIPPING));
                const { x, y, z } = this.find(body, figure, wound.spot, wound.side);
                signals.wound.emit({ x, y, z, dirX: 0, dirZ: 0, strength: 0.2, kind: "drip", isRotten: isDead(target.name ?? "") });
            }
            if (wound.beats >= 1 && (wound.beat -= dt) <= 0) {
                wound.beat = HEARTBEAT * random.range(0.85, 1.2);
                wound.beats--;
                const { x, y, z } = this.find(body, figure, wound.spot, wound.side), turn = body.angle - wound.side * (Math.PI / 2) + random.spread(0.5);
                signals.wound.emit({ x, y, z, dirX: Math.cos(turn), dirZ: -Math.sin(turn), strength: Math.min(0.7, 0.2 + 0.07 * wound.beats), kind: "pulse", isRotten: isDead(target.name ?? "") });
            }
            if (wound.left <= 0) {
                this.bleeding.delete(target);
            }
        }
        const soaked = isIn ? SOAKED : this.wet.get(target) ?? 0;
        if (soaked > 0) {
            this.wet.set(target, soaked - dt);
            if (!isIn && random.chance(share * dt * (2 + soaked * 1.6))) {
                const { x, y, z } = this.find(body, figure, random.pick(ANYWHERE), random.sign());
                particles.spawn(kit.droplet, x, y - 4, z, 0, -10, 0, 0.7);
            }
        }
    }
    forget(target: object): void {
        this.bleeding.delete(target);
        this.wet.delete(target);
    }
    /** The other bullets of a burst, one after the other, each of them at another place. */
    private stitch({ target, source, dx, dz, force }: Blow, mode: Mode, count: number, isBleeding: boolean): void {
        const { tools: { timeline, surfaces, ctx: { random, signals } } } = this;
        for (let i = getForceLevel(force) === Force.Graze ? 0 : count; i > 0; i--) {
            timeline.after(i * STITCH * random.range(0.8, 1.2), () => {
                const figure = surfaces.getFigure(target) as Figure | undefined, body = target.isSpawned && this.bodyOf(target);
                if (figure && body) {
                    const spot = random.pick(NEXT), side = random.sign(), { x, y, z } = this.find(body, figure, spot, side), strength = force * random.range(0.5, 0.8);
                    body.strike(spot, side, dx, dz, 0, strength);
                    this.beat(figure, x, y, z, -dx, -dz, strength);
                    if (source !== HitSource.Flak || random.chance(0.5)) {
                        signals.body.emit({ x, y, z, sound: "bullet", force: strength });
                    }
                    if (isBleeding) {
                        signals.wound.emit({ x, y, z, dirX: dx, dirZ: dz, strength, kind: "stitch", isRotten: isDead(target.name ?? "") });
                    }
                    if (mode === Mode.Swimming) {
                        this.splash(figure, x + random.spread(30), z + random.spread(30), 0.4);
                    }
                }
            });
        }
    }
    /** Teeth that shake him, or the blades of a drone: blood and shreds to one side and to the other. */
    private bite(target: HitTarget, spot: Spot, side: number, isSaw: boolean, force: number, isBleeding: boolean): void {
        const { timeline, surfaces, ctx: { random, signals } } = this.tools;
        for (let i = 0; i < TEARS; i++) {
            timeline.after(i * (isSaw ? SAWING : TEARING), () => {
                const figure = surfaces.getFigure(target) as Figure | undefined, body = target.isSpawned && this.bodyOf(target);
                if (!figure || !body) {
                    return;
                }
                const { x, y, z } = this.find(body, figure, spot, side), turn = body.angle + (i % 2 ? 1 : -1) * (Math.PI / 2) + random.spread(0.7), dx = Math.cos(turn), dz = -Math.sin(turn);
                if (isBleeding) {
                    signals.wound.emit({ x, y, z, dirX: dx, dirZ: dz, strength: force * (1 - i * 0.18), kind: "torn", isRotten: isDead(target.name ?? "") });
                }
                this.tear(target, figure, x, y, z, dx, dz, isSaw ? 1.5 : 1);
                if (i) {
                    body.strike(spot, side, dx, dz, 0, force * 0.35);
                }
                if (isSaw && isMachine(target as unknown as Soldier)) {
                    this.spark(x, y, z, dx, dz, 4);
                }
            });
        }
    }
    /** Shreds of his uniform, or tufts of its fur. */
    private tear(target: HitTarget, figure: Figure, x: number, y: number, z: number, dx: number, dz: number, count: number): void {
        const { ctx } = this.tools, { random, particles, palette } = ctx, cloth = findCloth(figure.model), owner = target.owner?.color?.asHex();
        for (let n = ctx.amount(count); n > 0; n--) {
            const speed = random.range(60, 240);
            particles.spawn(this.shred, x + random.spread(5), y + random.spread(6), z + random.spread(5), (dx + random.spread(0.5)) * speed, random.range(40, 190), (dz + random.spread(0.5)) * speed,
                SHRED * random.range(0.7, 1.25), palette.teamRow(owner !== undefined && random.chance(0.3) ? owner : cloth));
        }
    }
    /** What lies on his clothes comes off: dust, snow, mud or water. */
    private beat(figure: Figure, x: number, y: number, z: number, dx: number, dz: number, force: number): void {
        const { ctx } = this.tools, { random, particles, kit, palette, ground } = ctx, coat = this.findCoat(x, z);
        if (coat === Coat.Wet) {
            for (let n = ctx.amount(2 + 5 * force); n > 0; n--) {
                particles.spawn(kit.droplet, x, y, z, (dx + random.spread(0.8)) * random.range(50, 190), random.range(20, 200), (dz + random.spread(0.8)) * random.range(50, 190), 0.8);
            }
            return;
        }
        const surface = ground.surfaceAt(x, z, figure.place.y), row = coat === Coat.Snow ? palette.row("snow") : kit.surfaceRow(surface);
        if (coat !== Coat.Mud) {
            const speed = random.range(30, 90), size = (0.36 + 0.34 * force) * (coat === Coat.Snow ? 1 : 0.5 + 0.5 * DUSTY[surface]);
            particles.spawn(this.puff, x, y, z, dx * speed + random.spread(20), random.range(5, 40), dz * speed + random.spread(20), size, row);
        }
        for (let n = coat === Coat.Dust ? 0 : ctx.amount(1 + 3 * force); n > 0; n--) {
            particles.spawn(kit.chip, x, y, z, (dx + random.spread(0.9)) * random.range(40, 150), random.range(20, 170), (dz + random.spread(0.9)) * random.range(40, 150), 0.55, row);
        }
    }
    private findCoat(x: number, z: number): Coat {
        const { terrain, weather, ground } = this.tools.ctx;
        return terrain.waterAt(x, z) > DEEP || weather.rain > RAINY ? Coat.Wet : ground.isSnowy || weather.snow > SNOWY || terrain.snowAt(x, z) > SNOWY ? Coat.Snow
            : terrain.mudAt(x, z) > MUDDY ? Coat.Mud : weather.wetness > MUDDY ? Coat.Wet : Coat.Dust;
    }
    private spark(x: number, y: number, z: number, dx: number, dz: number, count: number): void {
        const { ctx } = this.tools, { random, particles, kit } = ctx;
        for (let n = ctx.amount(count); n > 0; n--) {
            const speed = random.range(110, 420);
            particles.spawn(kit.spark, x, y, z, (dx + random.spread(0.8)) * speed, random.range(0.1, 1) * speed, (dz + random.spread(0.8)) * speed);
        }
    }
    private splash(figure: Figure, x: number, z: number, size: number): void {
        this.tools.ctx.kit.splash(x, figure.place.y + 3, z, size);
    }
    private keepBleeding(target: object, { spot, side }: Landing, strength: number): void {
        const { random } = this.tools.ctx, left = DRIPPING * Math.min(1, strength * 1.3), known = this.bleeding.get(target);
        if (strength > 0.25 && (!known || known.left < left)) {
            const isArtery = strength > DEEP_WOUND && ARTERIES.includes(spot) && random.chance(ARTERY);
            this.bleeding.set(target, { spot, side, left, next: 0.3, beats: isArtery ? random.range(...BEATS) : 0, beat: 0.3 });
        }
    }
    private find(body: StruckBody, figure: Figure, spot: Spot, side: number): Readonly<{ x: number; y: number; z: number }> {
        body.locate(figure, spot, side, this.at);
        return this.at;
    }
}
