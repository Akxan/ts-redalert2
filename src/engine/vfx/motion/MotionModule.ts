import type * as THREE from "three";
import { EventType } from "@/game/event/EventType";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import type { Blast, Clatter, Material } from "../core/VfxSignals";
import { viewFrame } from "../core/ViewFrame";
import { AircraftMotion } from "./AircraftMotion";
import { BuildingMotion } from "./BuildingMotion";
import { DebrisMotion } from "./DebrisMotion";
import { clearPose, type Motion } from "./Motion";
import { MotionStage } from "./MotionStage";
import { getShot, ROCKET_LAUNCH } from "./Shot";
import { SpriteMotion } from "./SpriteMotion";
import { VehicleMotion } from "./VehicleMotion";
const RADIANS = Math.PI / 180;
const MAX_ACTORS = 400;
const MAX_REMAINS = 48;
/** Damage that hits like the shell of a tank. */
const SHELL_DAMAGE = 90;
const MAX_FORCE = 2.5;
const HEAVY_DAMAGE = 20;
/** World units a blast of power 1 is felt, and its force next to it. */
const BLAST_REACH = 560;
const BLAST_FORCE = 1.15;
/** The pressure of a big blast needs time to get around, in world units per second. */
const PRESSURE_SPEED = 2600;
const NOTICEABLE_DELAY = 0.05;
const CRUSH_FORCE = 0.4;
/** Wreckage that is hit or rolled over at this speed is felt, at the other one with full force. */
const TRIP_SPEED = [160, 420] as const;
const HARD = new Set<Material>(["metal", "stone", "wood"]);
/** Units and buildings on the screen. `world.scan` is one. */
export interface Cast {
    readonly vehicles: readonly any[];
    readonly infantry: readonly any[];
    readonly aircraft: readonly any[];
    readonly buildings: readonly any[];
}
interface Actor {
    readonly unit: any;
    readonly drawn: any;
    readonly motion: Motion;
    seen: number;
    /** The strongest blast on its way to it. */
    force: number;
    pushX: number;
    pushZ: number;
    /** Seconds until it arrives. */
    delay: number;
}
/**
 * Gives units weight: recoil, nodding, waves, the way they rest on uneven ground. It moves only
 * an extra node inside the drawn entities (`poseObj`), so that health bars, the clickable
 * area and the match itself stay where they are.
 */
export class MotionModule implements VfxModule {
    readonly name = "motion";
    private stage!: MotionStage;
    private cast?: Cast;
    private getDrawn: (unit: any) => any = () => undefined;
    private enabled = false;
    private frame = 0;
    private readonly actors = new Map<any, Actor>();
    private readonly debris = new DebrisMotion((object) => this.getDrawn(object));
    /** What is left of dead units and still moved, for example bodies in a crater. */
    private readonly remains: THREE.Object3D[] = [];
    init(ctx: VfxContext): void {
        this.stage = new MotionStage(ctx);
        const push = ({ x, y, z, power }: Blast) => this.blast(x, y, z, power);
        ctx.signals.blast.on(push);
        ctx.signals.gust.on(push);
        ctx.signals.clatter.on((clatter) => this.trip(clatter));
    }
    connect(world: VfxWorld): void {
        const { game, renderableManager } = world;
        this.watch(world.scan, (unit) => renderableManager.getRenderableByGameObject(unit));
        world.on(EventType.WeaponFire, ({ weapon, gameObject }) => this.fire(gameObject, weapon));
        world.on(EventType.ObjectLiftOff, ({ gameObject }) =>
            this.launch(gameObject.missileSpawnTrait?.launcher, gameObject.direction));
        world.on(EventType.InflictDamage, ({ target, attacker, damageHitPoints }) =>
            this.hit(target, attacker?.obj, attacker?.weapon, damageHitPoints));
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }) => {
            if (target.deathType === DeathType.Crush) {
                this.crush(attackerInfo?.obj);
            }
        });
        const spawned = game.getWorld().onObjectSpawned;
        const addDebris = world.guard((object: any) => {
            if (this.enabled && object.isDebris()) {
                this.debris.add(object);
            }
        });
        spawned.subscribe(addDebris);
        world.onDispose(() => spawned.unsubscribe(addDebris));
    }
    /**
     * Moves these units from now on.
     * @param getDrawn Finds the entity in the scene that shows a unit
     */
    watch(cast: Cast, getDrawn: (unit: any) => any): void {
        this.cast = cast;
        this.getDrawn = getDrawn;
    }
    update(frame: VfxFrame): void {
        const { cast, stage } = this;
        if (!cast) {
            return;
        }
        this.choose();
        if (!this.enabled) {
            return;
        }
        this.frame++;
        stage.begin(frame);
        for (const unit of cast.vehicles) {
            this.move(unit);
        }
        for (const unit of cast.infantry) {
            this.move(unit);
        }
        for (const unit of cast.aircraft) {
            this.move(unit);
        }
        for (const unit of cast.buildings) {
            this.move(unit);
        }
        for (const actor of this.actors.values()) {
            if (actor.seen !== this.frame) {
                this.drop(actor);
            }
        }
        this.debris.update(stage);
        stage.waterline.end();
    }
    onQualityChange(): void {
        this.stage.applyQuality();
        this.choose();
    }
    /** The lowest level does without. Only in the 3D view the ground has its depth at every level, units would float above the craters. */
    private choose(): void {
        const isWanted = this.stage.ctx.quality.tier !== EffectsQuality.Minimal || viewFrame.isSolid;
        if (this.enabled && !isWanted) {
            this.clear();
        }
        this.enabled = isWanted;
    }
    dispose(): void {
        this.clear();
        this.enabled = false;
        this.cast = undefined;
        this.stage?.waterline.dispose();
    }
    /** A unit or building fires. */
    fire(unit: any, weapon: any): void {
        const actor = this.actors.get(unit);
        if (actor) {
            const facing = weapon?.getMuzzleFacing?.() ?? unit.direction ?? 0;
            actor.motion.fire(getShot(weapon), facing * RADIANS);
        }
    }
    /** A big rocket leaves the unit that carried it. */
    launch(unit: any, direction: number): void {
        this.actors.get(unit)?.motion.fire(ROCKET_LAUNCH, direction * RADIANS);
    }
    /** @param attacker Undefined if nobody knows where it came from */
    hit(target: any, attacker: any, weapon: any, damage: number): void {
        const actor = this.actors.get(target);
        const { impact } = getShot(weapon);
        if (!actor || impact === 0 || !(damage > 0)) {
            return;
        }
        actor.motion.flash?.(impact >= 0.9 && damage >= HEAVY_DAMAGE);
        const from = attacker?.position?.worldPosition;
        if (from && attacker !== target) {
            const { x, z } = target.position.worldPosition;
            const wayX = x - from.x;
            const wayZ = z - from.z;
            const way = Math.hypot(wayX, wayZ) || 1;
            actor.motion.knock(wayX / way, wayZ / way, Math.min(MAX_FORCE, impact * Math.sqrt(damage / SHELL_DAMAGE)));
        }
    }
    /** See `Motion.shake`. */
    shake(unit: any, turn: number, lift: number): void {
        this.actors.get(unit)?.motion.shake?.(turn, lift);
    }
    /** See `Motion.list`. */
    list(unit: any, front: number, right: number, depth: number): void {
        this.actors.get(unit)?.motion.list?.(front, right, depth);
    }
    /** See `Motion.stand`. */
    stand(unit: any, x: number, z: number, up: number): void {
        this.actors.get(unit)?.motion.stand?.(x, z, up);
    }
    /** Something blew up. `power` as in the signal `blast`. */
    blast(x: number, y: number, z: number, power: number): void {
        const reach = BLAST_REACH * Math.pow(power, 0.6);
        const force = BLAST_FORCE * Math.pow(power, 0.55);
        const { ground } = this.stage.ctx;
        for (const actor of this.actors.values()) {
            const place = actor.unit.position.worldPosition;
            const wayX = place.x - x;
            const wayY = ground.shownY(place.x, place.z, place.y) - y;
            const wayZ = place.z - z;
            const distance = Math.sqrt(wayX * wayX + wayY * wayY + wayZ * wayZ);
            if (distance >= reach) {
                continue;
            }
            const share = 1 - distance / reach;
            const pressure = Math.min(MAX_FORCE, force * share * Math.sqrt(share));
            const way = Math.hypot(wayX, wayZ) || 1;
            const delay = distance / PRESSURE_SPEED;
            if (delay < NOTICEABLE_DELAY) {
                actor.motion.knock(wayX / way, wayZ / way, pressure);
            }
            else if (pressure > actor.force) {
                actor.pushX = wayX / way;
                actor.pushZ = wayZ / way;
                actor.force = pressure;
                actor.delay = delay;
            }
        }
    }
    /** A vehicle drives over something. */
    crush(unit: any): void {
        const actor = this.actors.get(unit);
        if (actor) {
            const heading = this.stage.ctx.random.next() * 2 * Math.PI;
            actor.motion.knock(Math.sin(heading), Math.cos(heading), CRUSH_FORCE);
        }
    }
    /** Wreckage gets below the tracks of a vehicle. */
    private trip({ x, y, z, speed, material }: Clatter): void {
        const [least, most] = TRIP_SPEED;
        if (speed >= least && HARD.has(material)) {
            const force = Math.min(1, speed / most);
            for (const { motion } of this.actors.values()) {
                if (motion instanceof VehicleMotion) {
                    motion.trip(x, y, z, force);
                }
            }
        }
    }
    private move(unit: any): void {
        if (!unit.isSpawned) {
            return;
        }
        let actor = this.actors.get(unit);
        const drawn = this.getDrawn(unit);
        if (actor && actor.drawn !== drawn) {
            this.drop(actor);
            actor = undefined;
        }
        if (!actor) {
            const motion = drawn?.poseObj && this.actors.size < MAX_ACTORS ? this.createMotion(unit, drawn) : undefined;
            if (!motion) {
                return;
            }
            actor = { unit, drawn, motion, seen: 0, force: 0, pushX: 0, pushZ: 0, delay: 0 };
            this.actors.set(unit, actor);
        }
        actor.seen = this.frame;
        if (actor.force > 0) {
            actor.delay -= this.stage.dt;
            if (actor.delay <= 0) {
                actor.motion.knock(actor.pushX, actor.pushZ, actor.force);
                actor.force = 0;
            }
        }
        if (!actor.motion.rests?.(this.stage)) {
            actor.motion.update(this.stage);
        }
    }
    private createMotion(unit: any, drawn: any): Motion | undefined {
        if (unit.isBuilding()) {
            return unit.rules.isLightpost ? undefined : new BuildingMotion(unit, drawn);
        }
        if (unit.isAircraft()) {
            return unit.rules.missileSpawn ? undefined : new AircraftMotion(unit, drawn, this.stage.rides.jet);
        }
        return unit.isInfantry() || !unit.art.isVoxel
            ? new SpriteMotion(unit, drawn, this.stage)
            : new VehicleMotion(unit, drawn, this.stage.rides.find(unit.rules));
    }
    private drop(actor: Actor): void {
        this.actors.delete(actor.unit);
        if (actor.unit.isSpawned) {
            actor.motion.reset();
            return;
        }
        const pose = actor.motion.leave();
        if (pose) {
            this.remains.push(pose);
            if (this.remains.length > MAX_REMAINS) {
                this.remains.shift();
            }
        }
    }
    private clear(): void {
        for (const { motion } of this.actors.values()) {
            motion.reset();
        }
        this.actors.clear();
        this.remains.splice(0).forEach(clearPose);
        this.debris.reset();
        this.stage?.waterline.clear();
    }
}
