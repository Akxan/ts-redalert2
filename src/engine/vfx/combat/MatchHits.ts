import { EventType } from "@/game/event/EventType";
import { WeaponType } from "@/game/WeaponType";
import { RAZING_POWER } from "../core/GroundZeros";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { ironclad } from "../iron/ironclad";
import { getHitRise } from "../energy/weaponEnergy";
import { classifyBlast, estimateDamage, getCraterRadius, type BlastClass } from "./blastClass";
import type { CombatModule } from "./CombatModule";
import { EndingShots } from "./EndingShots";
import { getCalibre, getLoad, getSteepness, Load, type Arrival } from "./ground/arrival";
import type { Flight, Hit, HitFinder } from "./HitFinder";
import { HitMaterial } from "./ImpactFx";
import {
    aim, getShownPlace, type ExplosionView, type GroundView, type MatchDetonation, type MatchObject, type MatchProjectile,
} from "./matchTypes";
import { getTracerSeconds } from "./MuzzleFx";
import { isPainted } from "./paintedAnims";
import type { Point } from "./Shot";
import { WeaponClass, classifyWeapon, isEnergyWeapon, isMelee, type WarheadData } from "./weaponClass";
const DEGREE = Math.PI / 180;
const LIGHTNING_POWER = 1.3;
const VIEW_MARGIN = 60;
/** World units between the bullets of one shot in the ground. */
const SCATTER = 32;
/** Bullets at a man who flies higher than this do not hit the ground. */
const FLYING_HEIGHT = 80;
/** What is not stronger than this glances off the iron of the curtain and does not blow up. */
const GLANCES_OFF = 0.9;
/** Bullets of one shot that are seen to hit. */
const BULLETS: Partial<Record<WeaponClass, number>> = { [WeaponClass.Rifle]: 2, [WeaponClass.MachineGun]: 3 };
/** How much they throw up, 1 = the bullet of a rifle. */
const SIZES: Partial<Record<WeaponClass, number>> = { [WeaponClass.MachineGun]: 1.5, [WeaponClass.Sniper]: 1.7 };
/** Height of a weapon above the place of whoever fires it. */
const SHOULDER = 70;
/** Angles of what nobody followed, in radians. */
const FROM_ABOVE = 1.2;
const FLAT = 0.6;
/** Shows what the shots of a match hit and what explodes. */
export class MatchHits {
    private ending: EndingShots;
    /** What went off in the detonations of the match, `undefined` if that is not known. */
    private causes = new WeakMap<MatchDetonation, { projectile?: MatchProjectile }>();
    constructor(private ctx: VfxContext, private world: VfxWorld, private combat: CombatModule, private hits: HitFinder) {
        this.ending = new EndingShots(world.game);
        world.on(EventType.ObjectDestroy, ({ target }: { target: MatchObject }) => {
            this.ending.add(target);
            this.announce(target);
        });
        world.on(EventType.WarheadDetonate, (event: MatchDetonation) => this.handleDetonation(event));
        this.guide(world.explosions, world.renderableManager);
    }
    /** The explosions of the game have to be where the shot is seen to hit, and its shots have to come in there. */
    private guide(explosions: ExplosionView | undefined, drawings: GroundView | undefined): void {
        const { world, hits } = this;
        if (explosions) {
            explosions.locate = world.guard((event) => this.locate(event));
            world.onDispose(() => (explosions.locate = undefined));
        }
        if (drawings) {
            drawings.locateGround = world.guard((place) => hits.bringNearer({ x: place.x, y: hits.findGroundY(place), z: place.z }));
            drawings.isPainted = isPainted;
            world.onDispose(() => (drawings.locateGround = drawings.isPainted = undefined));
        }
    }
    /**
     * Whatever dies of one of the strongest explosions is reported before it, but the missile ends before all of that,
     * and so does whatever blows itself up.
     */
    private announce(target: MatchObject): void {
        const projectile: MatchProjectile | undefined = target.isProjectile() ? target : undefined;
        const weapon = projectile ? projectile.fromWeapon : target.explodes ? target.armedTrait?.deathWeapon : undefined;
        const warhead = weapon?.warhead?.rules;
        const damage = projectile || !weapon ? undefined : weapon.rules.damage * (target.rules?.deathWeaponDamageModifier ?? 1);
        const blast = warhead && classifyBlast(warhead, damage ?? getDamage(warhead, projectile, undefined));
        if (blast?.kind === "nuke" && blast.power >= RAZING_POWER) {
            this.ctx.zeros.expect(getShownPlace(target.position.worldPosition, this.ctx.ground), blast.power, getCraterRadius(blast.power, blast.kind));
        }
    }
    private locate(event: MatchDetonation): Readonly<Point> {
        const { ctx: { ground, random }, hits } = this;
        const projectile = this.findCause(event);
        const weapon = projectile?.isDebris() ? undefined : projectile?.fromWeapon;
        const at = getShownPlace(event.position, ground);
        const place: Hit = { ...at, y: hits.findGroundY(at), material: HitMaterial.Ground, tree: false };
        if (weapon && isEnergyWeapon(weapon)) {
            place.y += getHitRise(projectile!.target?.obj);
        }
        else if (!projectile?.isDebris() && !isOnGround(classify(event, projectile), projectile)) {
            Object.assign(place, hits.findOnce(projectile ?? event, this.describeFlight(at, projectile)));
        }
        if (event.target?.rules?.bullets && place.material === HitMaterial.Ground) {
            place.x += random.spread(SCATTER);
            place.z += random.spread(SCATTER);
        }
        return hits.bringNearer(place);
    }
    private findCause(event: MatchDetonation): MatchProjectile | undefined {
        let cause = this.causes.get(event);
        if (!cause) {
            const warhead = event.isLightningStrike ? undefined : event.target?.rules;
            cause = { projectile: warhead && this.ending.take(event.position, warhead) };
            this.causes.set(event, cause);
        }
        return cause.projectile;
    }
    private handleDetonation(event: MatchDetonation): void {
        const { target, explodeAnim, isLightningStrike } = event;
        const at = getShownPlace(event.position, this.ctx.ground);
        if (isLightningStrike) {
            this.combat.explode(at.x, this.hits.findGroundY(at), at.z, LIGHTNING_POWER, "electric");
            return;
        }
        const warhead = target?.rules;
        if (!warhead) {
            return;
        }
        const projectile = this.findCause(event);
        const weapon = projectile?.fromWeapon;
        if (projectile?.isDebris() || (weapon && (isEnergyWeapon(weapon) || isMelee(weapon)))) {
            return;
        }
        if (warhead.bullets) {
            this.showBullets(at, projectile);
        }
        else if (projectile || explodeAnim || !this.ctx.ground.hasRoof(at.x, at.z)) {
            this.showBlast(event, at, projectile);
        }
    }
    private showBullets(at: Readonly<Point>, projectile: MatchProjectile | undefined): void {
        const { ctx, combat } = this;
        const weapon = projectile?.fromWeapon;
        const weaponClass = weapon && classifyWeapon(weapon, projectile.fromObject);
        if (weaponClass === undefined || !combat.isWatched || !ctx.view.contains(at.x, at.y, at.z, VIEW_MARGIN) ||
            !this.world.isRevealed(at.x, at.z)) {
            return;
        }
        const target = projectile!.target?.obj;
        const flight = this.describeFlight(at, projectile!);
        const { dx, dz } = flight;
        const hit = this.hits.findOnce(projectile!, flight);
        if (ironclad.has(target) && hit.material !== HitMaterial.Ground) {
            hit.material = HitMaterial.Metal;
        }
        // The match knows no craters: whoever stands in one is at the height of the map.
        const floor = ctx.ground.floorY(at.x, at.z, at.y) - ctx.terrain.reliefAt(at.x, at.z);
        if (hit.material === HitMaterial.Ground && at.y > floor + FLYING_HEIGHT) {
            return;
        }
        const from = projectile!.fromObject?.position.worldPosition ?? at;
        const seconds = getTracerSeconds(Math.hypot(from.x - hit.x, from.y - hit.y, from.z - hit.z));
        const steep = Math.atan2(Math.max(0, from.y + SHOULDER - hit.y), Math.max(1, Math.hypot(from.x - hit.x, from.z - hit.z)));
        let count = BULLETS[weaponClass] ?? 1;
        if (hit.rock) {
            combat.impacts.hitRock(hit.rock, () => this.hits.find(flight).rock, dx, dz, count, seconds);
            return;
        }
        if (combat.ground.isShown && count > 1) {
            // One more makes a row of them.
            count++;
        }
        if (target?.isInfantry() && hit.material === HitMaterial.Ground) {
            // The first one hits the man, the others the ground behind him.
            count--;
            hit.x += dx * 70;
            hit.z += dz * 70;
        }
        if (hit.tree) {
            combat.impacts.hitTree(hit.x, hit.y, hit.z, dx, dz, count);
        }
        combat.impacts.hitRepeatedly(hit, dx, dz, count, seconds, steep, SIZES[weaponClass]);
    }
    private showBlast(event: MatchDetonation, at: Readonly<Point>, projectile: MatchProjectile | undefined): void {
        const { combat } = this;
        const blast = classify(event, projectile);
        if (!blast) {
            return;
        }
        const { power, kind } = blast;
        if (isOnGround(blast, projectile)) {
            combat.explode(at.x, this.hits.findGroundY(at), at.z, power, kind);
            return;
        }
        const flight = this.describeFlight(at, projectile);
        const { dx, dz } = flight;
        const hit = this.hits.findOnce(projectile ?? event, flight);
        if (power < GLANCES_OFF && hit.material !== HitMaterial.Ground && ironclad.has(projectile?.target?.obj)) {
            if (combat.isWatched && this.world.isRevealed(hit.x, hit.z)) {
                combat.impacts.hit(hit.x, hit.y, hit.z, HitMaterial.Metal, dx, dz);
            }
            return;
        }
        combat.explode(hit.x, hit.y, hit.z, power, kind, hit.material, this.describeArrival(flight, projectile, power));
        if (hit.tree && combat.isWatched && this.world.isRevealed(hit.x, hit.z)) {
            combat.impacts.hitTree(hit.x, hit.y, hit.z, dx, dz, 4 + Math.round(power * 4));
        }
    }
    /** How it comes down. What nobody followed came from above. */
    private describeArrival({ dx, dz, fromAbove, way }: Flight, projectile: MatchProjectile | undefined, power: number): Arrival {
        const weapon = projectile?.fromWeapon;
        const load = weapon ? getLoad(weapon, classifyWeapon(weapon, projectile!.fromObject)) : fromAbove && !projectile ? Load.Rocket : Load.Charge;
        const steep = load === Load.Charge ? Math.PI / 2 : getSteepness(way, fromAbove ? FROM_ABOVE : FLAT);
        return { dx, dz, steep, load, calibre: getCalibre(weapon?.rules.name, power) };
    }
    private describeFlight(at: Readonly<Point>, projectile: MatchProjectile | undefined): Flight {
        if (!projectile) {
            // Rockets that fly like planes, and bombs that somebody has put on a roof.
            return { at, dx: 0, dz: 0, fromAbove: true };
        }
        const weapon = projectile.fromWeapon;
        const weaponClass = weapon && classifyWeapon(weapon, projectile.fromObject);
        return {
            at, ...getFlight(projectile), fromAbove: weaponClass === WeaponClass.Bomb || weaponClass === WeaponClass.Artillery,
            isBullet: weapon?.warhead?.rules?.bullets,
            // A torpedo hits below the water line and throws up the water beside the ship.
            target: weaponClass === WeaponClass.Torpedo ? undefined : projectile.target?.obj,
            way: this.combat.flight.getWay(projectile),
        };
    }
}
/** The direction in which a projectile flew on the map. */
export function getFlight({ fromObject, direction = 0, position }: MatchProjectile): { dx: number; dz: number } {
    const flight = { dx: -Math.sin(direction * DEGREE), dz: -Math.cos(direction * DEGREE) };
    if (fromObject) {
        aim(fromObject.position.worldPosition, position.worldPosition, flight);
    }
    return flight;
}
/** The cloud of a nuclear missile outlasts the building it hits, and whatever blows itself up stands on the ground. */
function isOnGround(blast: BlastClass | undefined, projectile: MatchProjectile | undefined): boolean {
    return (blast?.power ?? 0) >= RAZING_POWER && blast!.kind === "nuke" || projectile?.fromWeapon?.type === WeaponType.DeathWeapon;
}
function classify({ target, explodeAnim }: MatchDetonation, projectile: MatchProjectile | undefined): BlastClass | undefined {
    const warhead = target?.rules;
    return warhead && classifyBlast(warhead, getDamage(warhead, projectile, explodeAnim), projectile?.fromWeapon?.projectileRules?.flakScatter);
}
function getDamage(warhead: WarheadData, projectile: MatchProjectile | undefined, anim: string | undefined): number {
    const weapon = projectile?.fromWeapon;
    if (!weapon || weapon.warhead?.rules !== warhead) {
        return estimateDamage(warhead, anim);
    }
    const modifier = weapon.type === WeaponType.DeathWeapon ? projectile.fromObject?.rules?.deathWeaponDamageModifier ?? 1 : 1;
    return weapon.rules.damage * (projectile.baseDamageMultiplier ?? 1) * modifier;
}
