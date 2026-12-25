import type { ArmorType } from "@/game/type/ArmorType";
import type { GroundModel } from "../core/GroundModel";
import type { Point } from "./Shot";
import type { ShooterData, WarheadData, WeaponData } from "./weaponClass";
/** The parts of match objects that the effects read. Whatever is optional can be missing. */
export interface MatchObject extends ShooterData {
    name?: string;
    isSpawned?: boolean;
    isDestroyed?: boolean;
    /** Degrees. */
    direction?: number;
    position: { readonly worldPosition: Readonly<Point> };
    /** Height in levels of the map. */
    art?: { foundation?: { width: number; height: number }; height?: number };
    rules?: {
        armor?: ArmorType;
        deathWeaponDamageModifier?: number;
        missileSpawn?: boolean;
        naval?: boolean;
        techLevel?: number;
        wall?: boolean;
    };
    turretTrait?: { facing: number };
    cloakableTrait?: { isCloaked(): boolean };
    submergibleTrait?: { isSubmerged(): boolean };
    garrisonTrait?: { isOccupied(): boolean };
    /** A weapon of its own goes off when it dies. */
    explodes?: boolean;
    armedTrait?: { deathWeapon?: MatchWeapon };
    isBuilding(): boolean;
    isVehicle(): boolean;
    isTerrain(): boolean;
    isOverlay(): boolean;
    isProjectile(): boolean;
    isDebris(): boolean;
}
export interface MatchWeapon extends WeaponData {
    getCooldownTicks(): number;
    hasBurstsLeft(): boolean;
}
export interface MatchProjectile extends MatchObject {
    baseDamageMultiplier?: number;
    fromObject?: MatchObject;
    fromWeapon?: MatchWeapon;
    isNuke?: boolean;
    target?: { obj?: MatchObject; getWorldCoords(): Readonly<Point> };
}
export interface MatchDetonation {
    /** The warhead. */
    target?: { rules?: WarheadData };
    position: Readonly<Point>;
    explodeAnim?: string;
    isLightningStrike?: boolean;
}
/** What draws the explosions of the game. */
export interface ExplosionView {
    /** Finds the place where a detonation is seen, undefined for the place where the match has it. */
    locate?: (event: MatchDetonation) => Readonly<Point> | undefined;
}
/** What draws units and shots. */
export interface GroundView {
    /** Finds where a place on the ground is seen that is in a crater. */
    locateGround?: (place: Readonly<Point>) => Readonly<Point> | undefined;
    /** True for animations whose picture is not shown, because the effects stand for it. */
    isPainted?: (name: string) => boolean;
}
/** A shot without any distance to fly has no height in the match, it is shown on the ground. */
export function getShownPlace({ x, y, z }: Readonly<Point>, ground: Pick<GroundModel, "mapY">): Point {
    return { x, y: Number.isFinite(y) ? y : ground.mapY(x, z), z };
}
/** Writes the direction from one point to another on the map as a unit vector. */
export function aim(from: Readonly<Point>, to: Readonly<Point>, target: { dx: number; dz: number }): void {
    const x = to.x - from.x;
    const z = to.z - from.z;
    const length = Math.hypot(x, z);
    if (length > 1) {
        target.dx = x / length;
        target.dz = z / length;
    }
}
