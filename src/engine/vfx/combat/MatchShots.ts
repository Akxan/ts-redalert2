import { EventType } from "@/game/event/EventType";
import { toDrawnMuzzle } from "../core/drawnPlace";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import type { CombatModule } from "./CombatModule";
import { Trail } from "./FlightFx";
import type { HitFinder } from "./HitFinder";
import { aim, type MatchObject, type MatchProjectile, type MatchWeapon } from "./matchTypes";
import type { Muzzle, Point, Shot } from "./Shot";
import { WeaponClass, classifyWeapon, isEnergyWeapon } from "./weaponClass";
const DEGREE = Math.PI / 180;
const VIEW_MARGIN = 120;
/** Where a soldier is aimed at, above his feet. */
const CHEST_HEIGHT = 44;
/** Shows the shots of a match: muzzle, reload and the trail of the projectile. */
export class MatchShots {
    /** Appears right before the match reports the shot. */
    private latest?: MatchProjectile;
    constructor(private ctx: VfxContext, private world: VfxWorld, private combat: CombatModule, private hits: HitFinder) {
        world.on(EventType.ObjectSpawn, ({ gameObject }: { gameObject: MatchObject }) => this.handleSpawn(gameObject));
        world.on(EventType.WeaponFire, ({ weapon, gameObject }: { weapon: MatchWeapon; gameObject: MatchObject }) =>
            this.handleFire(weapon, gameObject));
    }
    private handleSpawn(object: MatchObject): void {
        if (object.isProjectile()) {
            this.latest = object;
        }
        const trail = getTrail(object);
        if (trail !== undefined) {
            this.combat.flight.follow(trail, (target) => {
                if (!object.isSpawned || object.isDestroyed) {
                    return false;
                }
                const { x, y, z } = this.getDrawnPosition(object);
                target.x = x;
                target.y = y;
                target.z = z;
                return true;
            }, object);
        }
    }
    private handleFire(weapon: MatchWeapon, shooter: MatchObject): void {
        const projectile = this.latest;
        this.latest = undefined;
        const weaponClass = classifyWeapon(weapon, shooter);
        if (weaponClass === undefined || projectile?.fromWeapon !== weapon || !this.combat.isWatched || isHidden(shooter)) {
            return;
        }
        const shot = this.createShot(weaponClass, weapon, shooter, projectile);
        const { view } = this.ctx;
        if (!this.world.isRevealed(shot.x, shot.z)) {
            return;
        }
        shot.locate = this.createLocator(shooter, shot);
        toDrawnMuzzle(this.world, shooter, shot, weaponClass === WeaponClass.Rocket);
        if (!view.contains(shot.x, shot.y, shot.z, VIEW_MARGIN)) {
            if (shot.target && view.contains(shot.target.x, shot.target.y, shot.target.z, 0)) {
                this.combat.trace(shot);
            }
        }
        else if (shooter.isAircraft() || shooter.garrisonTrait) {
            this.combat.fire(shot);
        }
        else {
            this.combat.fireAndReload(shooter, shot, weapon.getCooldownTicks(), !weapon.hasBurstsLeft());
        }
    }
    private createShot(weaponClass: WeaponClass, weapon: MatchWeapon, shooter: MatchObject, projectile: MatchProjectile): Shot {
        const { x, y, z } = projectile.position.worldPosition;
        const angle = (projectile.direction ?? shooter.direction ?? 0) * DEGREE;
        const shot: Shot = { weapon: weaponClass, byHand: shooter.isInfantry(), x, y, z, dx: -Math.sin(angle), dy: 0, dz: -Math.cos(angle) };
        const goal = projectile.target?.getWorldCoords();
        if (goal) {
            // Whoever has no turret aims with the whole body, or through one of the windows.
            if (!shooter.turretTrait && (shooter.isInfantry() || shooter.isBuilding())) {
                aim(shot, goal, shot);
            }
            if (shooter.garrisonTrait && !toDrawnMuzzle(this.world, shooter, shot)) {
                this.hits.findPort(shooter, x, z, shot.dx, shot.dz, shot);
            }
            const target = this.findTarget(shot, goal, projectile);
            if (weapon.projectileRules?.inviso) {
                shot.target = target;
            }
            pitch(shot, target);
        }
        return shot;
    }
    private findTarget(shot: Shot, goal: Readonly<Point>, projectile: MatchProjectile): Point {
        const object = projectile.target?.obj;
        const towards = { dx: shot.dx, dz: shot.dz };
        aim(shot, goal, towards);
        const weapon = projectile.fromWeapon, flight = { at: goal, ...towards, fromAbove: false, isBullet: weapon?.warhead?.rules?.bullets, target: object };
        const { x, y, z } = weapon?.projectileRules?.inviso ? this.hits.findOnce(projectile, flight) : this.hits.find(flight);
        return { x, y: object?.isInfantry() ? y + CHEST_HEIGHT : y, z };
    }
    /** Follows the muzzle while the shooter drives and turns. */
    private createLocator(shooter: MatchObject, { weapon, x, y, z, dx, dy, dz }: Shot): (muzzle: Muzzle) => boolean {
        const { worldPosition: start } = shooter.position;
        const offsetX = x - start.x;
        const offsetY = y - start.y;
        const offsetZ = z - start.z;
        const facing = getFacing(shooter);
        const isFixed = shooter.isBuilding() && !shooter.turretTrait;
        return (muzzle) => {
            if (!shooter.isSpawned || shooter.isDestroyed || isHidden(shooter)) {
                return false;
            }
            if (isFixed) {
                return this.world.isRevealed(muzzle.x, muzzle.z);
            }
            const now = shooter.position.worldPosition;
            const turn = (getFacing(shooter) - facing) * DEGREE;
            const cos = Math.cos(turn);
            const sin = Math.sin(turn);
            muzzle.x = now.x + offsetX * cos + offsetZ * sin;
            muzzle.y = now.y + offsetY;
            muzzle.z = now.z - offsetX * sin + offsetZ * cos;
            muzzle.dx = dx * cos + dz * sin;
            muzzle.dy = dy;
            muzzle.dz = dz * cos - dx * sin;
            toDrawnMuzzle(this.world, shooter, muzzle, weapon === WeaponClass.Rocket);
            return this.world.isRevealed(muzzle.x, muzzle.z);
        };
    }
    /** The match moves in ticks, what is on the screen moves smoothly in between. */
    private getDrawnPosition(object: MatchObject): Readonly<Point> {
        return this.world.renderableManager?.getRenderableByGameObject(object)?.getPosition?.() ?? object.position.worldPosition;
    }
}
function getTrail(object: MatchObject): Trail | undefined {
    if (!object.isProjectile()) {
        return object.isAircraft() && object.rules?.missileSpawn ? Trail.BigRocket : undefined;
    }
    const { isNuke, fromWeapon, fromObject } = object as MatchProjectile;
    if (isNuke) {
        return Trail.Reentry;
    }
    if (fromWeapon?.warhead?.rules?.nukeMaker) {
        return Trail.Launch;
    }
    if (!fromWeapon || fromWeapon.projectileRules?.inviso || isEnergyWeapon(fromWeapon)) {
        return undefined;
    }
    switch (classifyWeapon(fromWeapon, fromObject)) {
        case WeaponClass.Rocket:
            return Trail.Rocket;
        case WeaponClass.Torpedo:
            return Trail.Torpedo;
        case WeaponClass.TankGun:
        case WeaponClass.NavalGun:
        case WeaponClass.Artillery:
            return Trail.Shell;
    }
    return undefined;
}
/** Raises the barrel: artillery always, light weapons as far as the target needs it. */
function pitch(shot: Shot, target: Readonly<Point>): void {
    let slope = 0;
    if (shot.weapon === WeaponClass.Artillery) {
        slope = 0.4;
    }
    else if (shot.weapon !== WeaponClass.TankGun && shot.weapon !== WeaponClass.NavalGun && shot.weapon !== WeaponClass.Torpedo) {
        const distance = Math.max(60, Math.hypot(target.x - shot.x, target.z - shot.z));
        slope = Math.max(-0.7, Math.min(2, (target.y - shot.y) / distance));
    }
    const flat = 1 / Math.hypot(1, slope);
    shot.dx *= flat;
    shot.dy = slope * flat;
    shot.dz *= flat;
}
function getFacing({ turretTrait, direction = 0 }: MatchObject): number {
    return turretTrait?.facing ?? direction;
}
function isHidden({ cloakableTrait, submergibleTrait }: MatchObject): boolean {
    return !!cloakableTrait?.isCloaked() || !!submergibleTrait?.isSubmerged();
}
