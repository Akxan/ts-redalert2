import { EventType } from "@/game/event/EventType";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { EndingShots } from "../combat/EndingShots";
import { getFlight } from "../combat/MatchHits";
import { aim, getShownPlace, type MatchDetonation, type MatchProjectile, type MatchWeapon } from "../combat/matchTypes";
import { getTracerSeconds } from "../combat/MuzzleFx";
import type { Point } from "../combat/Shot";
import { WeaponClass, classifyWeapon, isEnergyWeapon, type WarheadData } from "../combat/weaponClass";
import { toDrawn } from "../core/drawnPlace";
import type { GroundModel } from "../core/GroundModel";
import type { VfxWorld } from "../core/VfxContext";
import { getHitRise } from "../energy/weaponEnergy";
import { getPlace } from "../wreck/match/describe";
import { getHitSource, HitSource } from "./HitSource";
import type { HitSurfaces } from "./HitSurfaces";
import { getForce } from "./hitTable";
import type { HitTarget } from "./matchTypes";
/** One hit on one unit or building. */
export interface Blow {
    readonly target: HitTarget;
    readonly source: HitSource;
    /** 0 to 1, see `getForce`. */
    readonly force: number;
    /** Percent, after and before the hit. */
    readonly health: number;
    readonly before: number;
    /** Way of the shot along the ground, a unit vector. Both are 0 if it came from nowhere. */
    readonly dx: number;
    readonly dz: number;
    readonly fromAbove: boolean;
    /** Something beside the target blew up, the shot itself did not hit it. */
    readonly isSplash: boolean;
    /** The target was hit, but the weapon can do nothing to it. */
    readonly isBlocked: boolean;
    /** Seconds until the bullet is seen to arrive. */
    readonly delay: number;
    /** What was fired, left out for everything that did not hit the target itself. */
    readonly shot?: object;
}
/** A shot or an explosion came down, whether it hurt somebody or not. */
export interface Arrival extends Point {
    readonly source: HitSource;
    /** Hit points that it takes from whoever stands there. */
    readonly damage: number;
    readonly dx: number;
    readonly dz: number;
    readonly hurt: ReadonlySet<HitTarget>;
}
export interface BlowListener {
    strike(blow: Blow): void;
    arrive(arrival: Arrival): void;
    /** A vehicle has run over somebody. */
    smear(vehicle: HitTarget): void;
}
interface Attacker {
    obj?: HitTarget;
    weapon?: MatchWeapon;
}
interface Hurt {
    target: HitTarget;
    attacker?: Attacker;
    damage: number;
    health: number;
    before: number;
}
/** More than this in one step of the match: nobody can tell them apart. */
const MAX_HURT = 64;
/** A shot that ended farther away from its target has missed it. */
const DIRECT_HIT = 220;
/** Buildings stand far more hits than units, but each of them breaks the wall at one place only. */
const BUILDING_SHARE = 2.5;
const NO_WARHEAD: WarheadData = {};
/** Finds out who was hit by what and from where: the match reports the damage first and the place of the detonation afterwards. */
export class MatchBlows {
    private waiting: Hurt[] = [];
    private ending: EndingShots;
    /** @param surfaces Knows where shots are seen to hit */
    constructor(private world: VfxWorld, private ground: Pick<GroundModel, "mapY">, private surfaces: HitSurfaces, private listener: BlowListener) {
        this.ending = new EndingShots(world.game);
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: HitTarget; attackerInfo?: Attacker }) => {
            this.ending.add(target);
            this.crush(target, attackerInfo?.obj);
        });
        world.on(EventType.InflictDamage, (event) => this.hurt(event));
        world.on(EventType.WarheadDetonate, (event: MatchDetonation) => this.detonate(event));
    }
    /** Call it once per frame: some damage comes without a detonation. */
    update(): void {
        this.waiting.splice(0).forEach((hurt) => this.report(hurt));
    }
    /** Soldiers, fences and cars leave their traces on whoever drives over them. */
    private crush(target: HitTarget, by: HitTarget | undefined): void {
        if (target.deathType !== DeathType.Crush || !by?.healthTrait) {
            return;
        }
        if (target.isInfantry()) {
            this.listener.smear(by);
            return;
        }
        const { health } = by.healthTrait;
        const heading = ((by.direction ?? 0) * Math.PI) / 180;
        this.listener.strike({
            target: by, source: HitSource.Contact, force: getForce(0, target.rules?.strength ?? 0), health, before: health,
            dx: Math.sin(heading), dz: Math.cos(heading), fromAbove: false, isSplash: false, isBlocked: false, delay: 0,
        });
    }
    private hurt({ target, attacker, damageHitPoints, currentHealth, prevHealth }:
        { target: HitTarget; attacker?: Attacker; damageHitPoints: number; currentHealth: number; prevHealth: number }): void {
        if (this.waiting.length < MAX_HURT) {
            this.waiting.push({ target, attacker, damage: damageHitPoints, health: currentHealth, before: prevHealth });
        }
    }
    private detonate({ target, position: at, isLightningStrike }: MatchDetonation): void {
        const warhead = target?.rules;
        if (!warhead) {
            return;
        }
        const projectile = this.ending.take(at, warhead);
        const position = getShownPlace(at, this.ground);
        if (projectile) {
            this.placeBeam(projectile, position);
        }
        const hurt = this.waiting;
        this.waiting = [];
        for (const one of hurt) {
            const own = one.attacker?.weapon?.warhead?.rules;
            const belongs = own ? own === warhead : !this.isRadiated(one);
            this.report(one, belongs ? { warhead, position, projectile, isLightning: isLightningStrike } : undefined);
        }
        const weapon = projectile?.fromWeapon;
        const obj = projectile?.target?.obj as HitTarget | undefined;
        const { dx, dz } = projectile ? getFlight(projectile) : { dx: 0, dz: 0 };
        const source = isLightningStrike ? HitSource.Tesla : getHitSource(weapon, warhead, projectile?.fromObject);
        const damage = weapon?.rules.damage ?? 0;
        if (weapon && obj && damage > 0 && !hurt.some(({ target: other }) => other === obj) && isSolid(obj) && isNear(obj, position) && canHurt(warhead)) {
            const { health } = obj.healthTrait!;
            this.listener.strike({
                target: obj, source, force: getForce(0, damage), health, before: health, dx, dz,
                fromAbove: isFromAbove(projectile), isSplash: false, isBlocked: true, delay: this.getDelay(warhead, projectile, position), shot: projectile,
            });
        }
        if (canHurt(warhead)) {
            const { x, y, z } = position;
            this.listener.arrive({ x, y, z, source, damage, dx, dz, hurt: new Set(hurt.map((one) => one.target)) });
        }
    }
    private report({ target, attacker, damage, health, before }: Hurt,
        shot?: { warhead: WarheadData; position: Readonly<Point>; projectile?: MatchProjectile; isLightning?: boolean }): void {
        if (!target.position || !(before > health)) {
            return;
        }
        const weapon = attacker?.weapon;
        const isRadiated = !shot && !attacker;
        const warhead = shot?.warhead ?? weapon?.warhead?.rules ?? NO_WARHEAD;
        const place = getPlace(target);
        const isDirect = !!shot?.projectile && shot.projectile.target?.obj === target;
        const way = { dx: 0, dz: 0 };
        if (isDirect) {
            Object.assign(way, getFlight(shot!.projectile!));
        }
        else if (shot) {
            aim(shot.position, place, way);
        }
        else if (attacker?.obj && attacker.obj !== target) {
            aim(attacker.obj.position.worldPosition, place, way);
        }
        // The explosion is seen on the deck, so that is where its marks belong.
        const isDeck = !!shot && target.isOverlay() && !!target.isBridge?.(), fired = isDirect ? shot!.projectile : isDeck ? {} : undefined;
        if (isDeck && !this.surfaces.getPlace(fired)) {
            this.surfaces.remember(fired!, shot.position);
        }
        this.listener.strike({
            target, health, before, ...way,
            source: isRadiated ? HitSource.Radiation : shot?.isLightning ? HitSource.Tesla : getHitSource(weapon, warhead, attacker?.obj),
            force: getForce(((before - health) / 100) * (target.isBuilding() ? BUILDING_SHARE : 1), damage),
            fromAbove: isDeck || !!shot && (!!shot.isLightning || isFromAbove(shot.projectile)),
            isSplash: !!shot && !isDirect, isBlocked: false, delay: isDirect ? this.getDelay(warhead, shot!.projectile!, shot!.position) : 0,
            shot: fired,
        });
    }
    /** Beams and bolts end in the middle of the picture of their target. */
    private placeBeam(projectile: MatchProjectile, { x, y, z }: Readonly<Point>): void {
        const { fromWeapon, target } = projectile;
        if (fromWeapon && target?.obj && isEnergyWeapon(fromWeapon)) {
            const place = { x, y: y + getHitRise(target.obj), z };
            toDrawn(this.world, target.obj, place);
            this.surfaces.remember(projectile, place);
        }
    }
    /** Only bullets are drawn on their way, everything else arrives when the match says so. */
    private getDelay(warhead: WarheadData, projectile: MatchProjectile, position: Readonly<Point>): number {
        const from = projectile.fromObject?.position.worldPosition;
        const { x, y, z } = this.surfaces.getPlace(projectile) ?? position;
        return warhead.bullets && from ? getTracerSeconds(Math.hypot(from.x - x, from.y - y, from.z - z)) : 0;
    }
    /** Radiation hurts without a detonation of its own, right between the shots. */
    private isRadiated({ target, attacker }: Hurt): boolean {
        const { mapRadiationTrait } = this.world.game;
        return !attacker && !!target.tile && (mapRadiationTrait?.getRadLevel(target.tile) ?? 0) > 0;
    }
}
function isSolid(object: HitTarget): boolean {
    return !!object.isSpawned && !object.isDestroyed && !!object.healthTrait && !object.isInfantry();
}
function isNear(object: HitTarget, { x, y, z }: Readonly<Point>): boolean {
    const place = object.position.worldPosition;
    return object.isBuilding() || !!object.isBridge?.() || Math.hypot(place.x - x, place.y - y, place.z - z) < DIRECT_HIT;
}
function canHurt(warhead: WarheadData): boolean {
    return !(warhead.bombDisarm || warhead.ivanBomb || warhead.makesDisguise || warhead.mindControl || warhead.nukeMaker || warhead.temporal ||
        warhead.psychicDamage || warhead.electricAssault);
}
function isFromAbove(projectile: MatchProjectile | undefined): boolean {
    const weaponClass = projectile?.fromWeapon && classifyWeapon(projectile.fromWeapon, projectile.fromObject);
    return !projectile?.fromWeapon || weaponClass === WeaponClass.Bomb || weaponClass === WeaponClass.Artillery;
}
