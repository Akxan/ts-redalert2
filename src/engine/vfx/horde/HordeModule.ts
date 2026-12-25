import * as THREE from "three";
import { EventType } from "@/game/event/EventType";
import { HordeNews, type HordeEvent } from "@/game/event/HordeEvent";
import { HordeSignal, type HordeSignalEvent } from "@/game/horde/hordeSignals";
import { BOSS, BRUTE, BURSTER, isDead, SPITTER } from "@/game/horde/kinds";
import { getWorldPlace } from "../core/drawnPlace";
import { BodyType } from "../core/BodyPool";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import type { WakeCall } from "../core/VfxSignals";
import type { Movement } from "../hits/body/movement";
import type { MotionModule } from "../motion/MotionModule";
import { defineGoreSprites } from "../gore/goreSprites";
import { Acid } from "./Acid";
import { unarmoured } from "./armour";
import { Clouds } from "./Clouds";
import { Infected } from "./Infected";
import { restless } from "./restless";
import { Risers, TICKS_PER_SECOND } from "./Risers";
import { stomp } from "./stomp";
const TILE = 256;
/** World units above his feet to the mouth and to the middle of somebody without a model. */
const MOUTH = 88, MIDDLE = 45;
/** Pixels around the screen in which something is worth showing. */
const VIEW_MARGIN = 140;
/** How large the big ones are compared to a man. */
const SIZES: Record<string, number> = { [BRUTE]: 1.45, [BOSS]: 2 };
/** Those among them who do not bite. */
const TOOTHLESS: readonly string[] = [BRUTE, BOSS, SPITTER, BURSTER];
/** Pieces into which a vest breaks. */
const VEST_PIECES = 4;
/** World units in front of a brute at which its fist comes down on something large. */
const ARM = 130;
/** Seconds between two steps of somebody who storms ahead, the force of a step, and world units from him to its dust. */
const STRIDE = 0.34, STEP_POWER = 0.3, BEHIND = 70;
/** Movements that go on top of what the match shows: name in the pack, seconds, and how much of it is played. */
const HOWL = { clip: "Cheer", seconds: 2.4 }, SCENT = { clip: "Idle1", seconds: 2.2 };
/** Share of the movement for a bite at which somebody is stretched out: he leaps like that. */
const STRETCHED = 0.42;
/** Seconds in which the ring of a roar runs over its whole radius, and rings that follow each other. */
const RING_SECONDS = 0.7, RINGS = 3;
/** Seconds that the ground stirs where others will come out. */
const STIRRING = 1.6;
interface Gesture {
    readonly unit: any;
    readonly seconds: number;
    readonly movement: { clip: string; share: number; layer?: Movement["layer"] };
    /** Share that is shown all the time, for a pose that is held. */
    readonly held?: number;
    age: number;
}
/** Somebody or something with weight that is on its way. */
interface Run {
    readonly unit: any;
    left: number;
    next: number;
}
/** A vehicle that turns over in the air. */
interface Tumble {
    readonly unit: any;
    readonly seconds: number;
    readonly axis: THREE.Vector3;
    readonly base: THREE.Quaternion;
    readonly last: THREE.Quaternion;
    age: number;
}
interface Ring {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly reach: number;
    left: number;
    next: number;
}
interface Stir {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    left: number;
}
const turn = new THREE.Quaternion(), place = new THREE.Vector3();
/** What the dead who walk again do to the picture: they come out of the ground, spit, burst, storm ahead, strike and roar. Asleep in every other match. */
export class HordeModule implements VfxModule {
    readonly name = "horde";
    readonly comesLate = true;
    private ctx!: VfxContext;
    private world?: VfxWorld;
    private risers?: Risers;
    private vest!: BodyType;
    private acid!: Acid;
    private clouds!: Clouds;
    private infected!: Infected;
    private readonly gestures = new Map<object, Gesture>();
    private readonly runs = new Map<object, Run>();
    private readonly tumbles = new Map<object, Tumble>();
    private rings: Ring[] = [];
    private stirs: Stir[] = [];
    /** Where somebody has fallen for a while. */
    private readonly beds: { readonly x: number; readonly z: number; left: number }[] = [];
    /** Something of the kind has happened in this match. */
    private isOn = false;
    /** @param motion Moves whoever is not where the match has him */
    constructor(private readonly motion?: MotionModule) { }
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.vest = new BodyType({
            sprite: defineGoreSprites(ctx.sprites).helmet, palette: ctx.palette.row("master"), radius: 8, weight: 0.9, bounce: 0.1, friction: 0.85, drag: 0.3, models: ["PC_PACK", "PC_RAG"],
        });
        this.acid = new Acid(ctx);
        this.clouds = new Clouds(ctx);
        this.infected = new Infected(ctx, (x, y, z) => this.isSeen(x, y, z));
    }
    connect(world: VfxWorld): void {
        this.world = world;
        const risers = this.risers = new Risers(this.ctx, world, this.motion);
        world.on(EventType.Horde, ({ news, unit, isBitten }: HordeEvent) => {
            if (news !== HordeNews.Risen || !unit) {
                return;
            }
            this.isOn = true;
            const { x, z } = unit.position.worldPosition;
            // Whoever fell and was not dead for good gets up where his body lies, just as somebody who was bitten.
            const lay = !isBitten && this.takeBed(x, z), call: WakeCall = { x, z, isRisen: lay };
            if (isBitten || lay) {
                this.ctx.signals.wake.emit(call);
            }
            // Nobody has seen a body of the crew of a wreck, or of whoever was torn to pieces: they come out of the earth.
            const isBuried = !lay && (!isBitten || !call.body && this.ctx.models.isShown);
            risers.add(unit, isBuried, SIZES[unit.name], call.body);
        });
        world.on(EventType.InflictDamage, ({ target, attacker, damageHitPoints, currentHealth }: { target: any; attacker?: { obj?: any }; damageHitPoints: number; currentHealth: number }) => {
            const biter = attacker?.obj?.name;
            if (biter && damageHitPoints > 0 && currentHealth > 0 && isDead(biter) && !TOOTHLESS.includes(biter) && target.isInfantry?.() && target.rules?.isHuman !== false && !isDead(target.name)) {
                this.isOn = true;
                this.infected.bite(target, target.healthTrait?.health ?? 100);
            }
        });
        world.on(EventType.HordeSignal, (event: HordeSignalEvent) => {
            this.isOn = true;
            this.show(event);
        });
    }
    update({ dt }: VfxFrame): void {
        if (!this.isOn || dt <= 0) {
            return;
        }
        this.acid.update(dt);
        this.clouds.update(dt);
        this.infected.update(dt);
        this.play(dt);
        this.risers?.update(dt);
        this.storm(dt);
        this.tumble(dt);
        this.spread(dt);
        for (let i = this.beds.length - 1; i >= 0; i--) {
            if ((this.beds[i].left -= dt) <= 0) {
                this.beds.splice(i, 1);
            }
        }
    }
    dispose(): void {
        this.acid.clear();
        this.clouds.dispose();
        this.infected.clear();
        this.risers?.clear();
        this.gestures.clear();
        this.runs.clear();
        this.tumbles.clear();
    }
    private show({ signal, unit, tile, more }: HordeSignalEvent): void {
        const { ctx } = this, { target, to, tiles, radius = 1, ticks = 0, strength = 1 } = more, seconds = ticks / TICKS_PER_SECOND;
        const x = (tile.rx + 0.5) * TILE, z = (tile.ry + 0.5) * TILE, y = ctx.ground.mapY(x, z);
        switch (signal) {
            case HordeSignal.Puddle:
            case HordeSignal.Gas:
                this.clouds.add(signal === HordeSignal.Gas, tile, radius, seconds);
                return;
            case HordeSignal.Slump:
                unit && restless.add(unit);
                this.beds.push({ ...findPlace(unit, x, z), left: seconds + 2 });
                unit && this.infected.turn(unit, unit.position.worldPosition.x, y, unit.position.worldPosition.z, seconds, true);
                return;
            case HordeSignal.Infected:
                // The crew of a wreck lies nowhere.
                if (target?.isInfantry?.()) {
                    const at = findPlace(target, x, z);
                    restless.add(target);
                    this.infected.turn(target, at.x, y, at.z, seconds, false);
                }
                return;
            case HordeSignal.Charge:
                this.runs.set(unit, { unit, left: seconds, next: 0 });
                return;
        }
        if (signal === HordeSignal.VestBroken && unit) {
            unarmoured.add(unit);
        }
        if (!this.isSeen(x, y, z)) {
            return;
        }
        switch (signal) {
            case HordeSignal.VestHit:
                this.glance(unit, target, 3);
                break;
            case HordeSignal.VestBroken: {
                this.glance(unit, target, 8);
                const [dx, dz] = away(unit, target);
                ctx.signals.unhelm.emit({ unit, dx, dz });
                this.shed(unit, dx, dz);
                break;
            }
            case HordeSignal.Leap:
                this.gestures.set(unit, { unit, seconds: Math.max(0.2, seconds), age: 0, held: STRETCHED, movement: { clip: "FireUp", share: 0 } });
                this.kick(unit, 0.25);
                break;
            case HordeSignal.Scent:
                this.gesture(unit, SCENT);
                break;
            case HordeSignal.Spit:
                if (unit && target) {
                    const from = this.locate(unit, "head", MOUTH), aim = this.locate(target, "wound", MIDDLE);
                    this.acid.spit(from, aim, seconds);
                }
                break;
            case HordeSignal.Corrode:
                if (target) {
                    const at = this.locate(target, "wound", 30);
                    this.acid.splash(at.x, at.y, at.z, 0.6);
                }
                break;
            case HordeSignal.Burst: {
                const at = findPlace(unit, x, z);
                this.clouds.burst(at.x, ctx.ground.floorY(at.x, at.z, y), at.z, radius);
                break;
            }
            case HordeSignal.Smash: {
                const at = target?.position?.worldPosition ?? { x, y, z }, from = findPlace(unit, x, z), far = Math.hypot(at.x - from.x, at.z - from.z);
                // The middle of a house or of a tank is further away than his fist comes.
                const share = target?.isInfantry?.() || far < ARM ? 1 : ARM / far;
                stomp(ctx, from.x + (at.x - from.x) * share, at.y, from.z + (at.z - from.z) * share, (unit?.name === BOSS ? 1.05 : 0.6) + 0.6 * strength);
                break;
            }
            case HordeSignal.Throw:
                if (target && to) {
                    this.toss(target, (to.rx + 0.5) * TILE - x, (to.ry + 0.5) * TILE - z, seconds);
                }
                break;
            case HordeSignal.Land: {
                const at = target?.position?.worldPosition ?? { x, y, z };
                this.tumbles.delete(target);
                stomp(ctx, at.x, at.y, at.z, 0.9);
                ctx.signals.clatter.emit({ x: at.x, y: at.y, z: at.z, speed: 620, material: "metal", surface: ctx.ground.surfaceAt(at.x, at.z, at.y) });
                break;
            }
            case HordeSignal.Roar: {
                this.gesture(unit, HOWL);
                const at = findPlace(unit, x, z);
                this.rings.push({ x: at.x, y, z: at.z, reach: radius * TILE, left: RINGS, next: 0.45 });
                ctx.signals.fright.emit({ x: at.x, z: at.z, radius: radius * TILE });
                break;
            }
            case HordeSignal.Call:
                for (const { rx, ry } of tiles ?? []) {
                    const px = (rx + 0.5) * TILE, pz = (ry + 0.5) * TILE;
                    this.stirs.push({ x: px, y: ctx.ground.mapY(px, pz), z: pz, left: STIRRING });
                }
                this.gesture(unit, HOWL);
                break;
        }
    }
    private isSeen(x: number, y: number, z: number): boolean {
        return this.world!.isRevealed(x, z) && this.ctx.view.contains(x, y, z, VIEW_MARGIN);
    }
    /** Somebody does something once, on top of what the match lets him do. */
    private gesture(unit: any, { clip, seconds }: typeof HOWL): void {
        if (unit) {
            this.gestures.set(unit, { unit, seconds, age: 0, movement: { clip, share: 0 } });
        }
    }
    private play(dt: number): void {
        for (const gesture of this.gestures.values()) {
            const { unit, seconds, movement, held } = gesture;
            gesture.age += dt;
            // Nobody howls on while he walks: his feet would slide.
            if (gesture.age >= seconds || unit.isDestroyed || !unit.isSpawned || held === undefined && unit.isMoving) {
                this.gestures.delete(unit);
                continue;
            }
            const drawn = this.world!.renderableManager?.getRenderableByGameObject(unit);
            if (drawn) {
                movement.share = held ?? gesture.age / seconds;
                movement.layer = drawn.movement?.layer;
                drawn.movement = movement;
            }
        }
    }
    /** The ground feels every step of those who charge. */
    private storm(dt: number): void {
        for (const run of this.runs.values()) {
            const { unit } = run;
            run.left -= dt;
            run.next -= dt;
            if (run.left <= 0 || unit.isDestroyed || !unit.isSpawned) {
                this.runs.delete(unit);
                continue;
            }
            if (run.next <= 0 && unit.isMoving) {
                run.next = STRIDE;
                this.kick(unit, STEP_POWER, BEHIND);
            }
        }
    }
    /** @param behind World units behind him, so that he can still be seen in front of his dust */
    private kick(unit: any, power: number, behind = 0): void {
        const { x, y, z } = unit.position.worldPosition, angle = ((unit.direction ?? 0) + 90) * Math.PI / 180;
        if (this.isSeen(x, y, z)) {
            stomp(this.ctx, x - Math.cos(angle) * behind, y, z + Math.sin(angle) * behind, power);
        }
    }
    /** A light vehicle flies and turns over once. The match moves it. */
    private toss(unit: any, dx: number, dz: number, seconds: number): void {
        const far = Math.hypot(dx, dz) || 1;
        this.tumbles.set(unit, { unit, seconds: Math.max(0.3, seconds), age: 0, axis: new THREE.Vector3(dz / far, 0, -dx / far), base: new THREE.Quaternion(), last: new THREE.Quaternion(0, 0, 0, 0) });
        const { x, y, z } = unit.position.worldPosition;
        stomp(this.ctx, x, y, z, 0.8);
    }
    private tumble(dt: number): void {
        for (const tumble of this.tumbles.values()) {
            const { unit, seconds, axis, base, last } = tumble, drawn = this.world!.renderableManager?.getRenderableByGameObject(unit), pose = drawn?.poseObj as THREE.Object3D | undefined;
            tumble.age += dt;
            const isOver = tumble.age >= seconds;
            if (pose) {
                // Whoever poses it does so anew most of the time, but not in every frame.
                if (!pose.quaternion.equals(last)) {
                    base.copy(pose.quaternion);
                }
                const share = Math.min(1, tumble.age / seconds);
                pose.quaternion.copy(base);
                if (!isOver) {
                    pose.quaternion.premultiply(turn.setFromAxisAngle(axis, share * Math.PI * 2));
                }
                last.copy(pose.quaternion);
                pose.updateMatrix();
            }
            if (isOver || unit.isDestroyed) {
                this.tumbles.delete(unit);
            }
        }
    }
    /** Dust runs outwards from a roar, and the ground stirs where the next ones are. */
    private spread(dt: number): void {
        const { ctx, ctx: { particles, kit, random, ground, signals } } = this;
        for (const ring of this.rings) {
            ring.next -= dt;
            if (ring.next <= 0) {
                const { x, y, z, reach } = ring, speed = Math.min(1500, reach / RING_SECONDS);
                ring.next = 0.38;
                ring.left--;
                signals.tremor.emit({ x, y, z, strength: 0.4, seconds: 0.45 });
                for (let i = ctx.amount(26); i > 0; i--) {
                    const angle = random.next() * Math.PI * 2, dirX = Math.cos(angle), dirZ = Math.sin(angle), px = x + dirX * 90, pz = z + dirZ * 90;
                    particles.spawn(kit.dust, px, ground.floorY(px, pz, y) + 8, pz, dirX * speed * random.range(0.6, 1), random.range(5, 40), dirZ * speed * random.range(0.6, 1), 1, kit.surfaceRow(ground.surfaceAt(px, pz, y)));
                }
            }
        }
        this.rings = this.rings.filter(({ left }) => left > 0);
        for (const stir of this.stirs) {
            stir.left -= dt;
            if (random.chance(9 * dt) && this.world!.isRevealed(stir.x, stir.z) && ctx.view.contains(stir.x, stir.y, stir.z, 40)) {
                const { x, y, z } = stir, floor = ground.floorY(x, z, y);
                kit.burst(kit.chip, ctx.amount(3), x + random.spread(40), floor + 3, z + random.spread(40), 60, 170, 1, kit.surfaceRow(ground.surfaceAt(x, z, y)));
            }
        }
        this.stirs = this.stirs.filter(({ left }) => left > 0);
    }
    /** A shot glances off steel. */
    private glance(unit: any, shooter: any, count: number): void {
        const { kit, palette, signals, ground } = this.ctx, { x, y, z } = this.locate(unit, "wound", 70), [dx, dz] = away(unit, shooter);
        kit.burst(kit.spark, this.ctx.amount(count), x - dx * 12, y, z - dz * 12, 190, 170, 1, palette.row("gold"));
        signals.clatter.emit({ x, y, z, speed: 240 + 20 * count, material: "metal", surface: ground.surfaceAt(x, z, y) });
    }
    /** What is left of a vest flies off him in pieces. */
    private shed(unit: any, dx: number, dz: number): void {
        const { bodies, random } = this.ctx, { x, y, z } = this.locate(unit, "wound", 70);
        for (let i = Math.max(1, Math.round(this.ctx.amount(VEST_PIECES))); i > 0; i--) {
            bodies.spawn(this.vest, x, y, z, dx * random.range(40, 130) + random.spread(70), random.range(90, 190), dz * random.range(40, 130) + random.spread(70));
        }
    }
    /** A point of the model of a unit, or the same height above its feet. */
    private locate(unit: any, point: string, height: number): { x: number; y: number; z: number } {
        const at = this.ctx.models.find(unit)?.locate(point, place);
        if (at) {
            return { x: at.x, y: at.y, z: at.z };
        }
        const { x, y, z } = getWorldPlace(this.world!, this.ctx.ground, unit, height);
        return { x, y, z };
    }
    private takeBed(x: number, z: number): boolean {
        const index = this.beds.findIndex((bed) => Math.hypot(bed.x - x, bed.z - z) < TILE);
        return index >= 0 && !!this.beds.splice(index, 1);
    }
}
function findPlace(unit: any, x: number, z: number): { x: number; z: number } {
    const at = unit?.position?.worldPosition;
    return at ? { x: at.x, z: at.z } : { x, z };
}
/** Unit vector from somebody to a unit, 0/0 if nobody knows where he is. */
function away(unit: any, from: any): [number, number] {
    const here = unit?.position?.worldPosition, there = from?.position?.worldPosition;
    if (!here || !there) {
        return [0, 0];
    }
    const x = here.x - there.x, z = here.z - there.z, far = Math.hypot(x, z) || 1;
    return [x / far, z / far];
}
