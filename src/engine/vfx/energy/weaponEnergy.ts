import { Coords } from "@/game/Coords";
import { WeaponType } from "@/game/WeaponType";
import { PIXEL_RISE } from "../core/SpriteBatch";
import { ELECTRIC } from "./beamColors";
import type { Point } from "./ScreenLine";
/** Numbers of the colours of electricity in the palette of the game. */
const BOLT_COLOR = 10;
const ALTERNATE_BOLT_COLOR = 5;
const BOLT_PALETTE = "palette.pal";
/** Splinters of a beam fly from body to body. */
const SPLINTER_RISE = 9 * PIXEL_RISE;
export enum EnergyKind {
    Laser = 0,
    Electric = 1,
    Radiation = 2,
    /** Removes things from time. */
    Chrono = 3,
    Sonic = 4,
    /** Welding: repairs. */
    Weld = 5
}
interface WeaponLook {
    isLaser?: boolean;
    /** Beam in the colour of the player. */
    isHouseColor?: boolean;
    isElectricBolt?: boolean;
    isAlternateColor?: boolean;
    isRadBeam?: boolean;
    isSonic?: boolean;
    useSparkParticles?: boolean;
}
export function getEnergyKind(weapon: WeaponLook | undefined, warhead?: { temporal?: boolean }): EnergyKind | undefined {
    if (!weapon) {
        return undefined;
    }
    return weapon.isLaser ? EnergyKind.Laser
        : weapon.isElectricBolt ? EnergyKind.Electric
            : weapon.isRadBeam ? (warhead?.temporal ? EnergyKind.Chrono : EnergyKind.Radiation)
                : weapon.isSonic ? EnergyKind.Sonic
                    : weapon.useSparkParticles ? EnergyKind.Weld : undefined;
}
/** The colour of a laser as 0xRRGGBB. */
export function getLaserColor(weapon: WeaponLook, player: any): number {
    return weapon.isHouseColor && player?.color ? player.color.asHex() : 0xff0000;
}
export interface BoltPalette {
    getColorAsHex(index: number): number;
}
export function findBoltPalette(palettes: { get(name: string): BoltPalette | undefined }): BoltPalette | undefined {
    return palettes.get(BOLT_PALETTE);
}
/** The colour of a bolt as 0xRRGGBB. */
export function getBoltColor(weapon: WeaponLook, palette: BoltPalette | undefined): number {
    return palette?.getColorAsHex(weapon.isAlternateColor ? ALTERNATE_BOLT_COLOR : BOLT_COLOR) ?? ELECTRIC.bright;
}
/** Size of a game object on the screen in pixels, measured from the ground up. */
export interface ObjectShape {
    width: number;
    height: number;
}
export function getObjectShape(object: any): ObjectShape {
    if (object.isBuilding?.()) {
        const { width = 1, height = 1 } = object.getFoundation?.() ?? {};
        return { width: (width + height) * 24, height: Math.max(10, (object.art?.height ?? 1) * 15) + (width + height) * 4 };
    }
    if (object.isInfantry?.()) {
        return { width: 11, height: 19 };
    }
    // Heavy things are big.
    const strength = Math.min(1000, object.rules?.strength ?? 300);
    return { width: 28 + strength / 55, height: 14 + strength / 140 };
}
/** A beam meets a unit at the height of its body and not at its feet. */
export function getHitRise(object: any): number {
    return object?.position ? getObjectShape(object).height * (object.isBuilding?.() ? 0.4 : 0.5) * PIXEL_RISE : 0;
}
/** 1 = soldier or splinter, 2 = vehicle, 3 = building, 4 = overpowered building. */
export function getElectricPower(projectile: any): number {
    const shooter = projectile.fromObject;
    if (!shooter) {
        return 1;
    }
    return shooter.isBuilding() ? (projectile.fromWeapon.type === WeaponType.Secondary ? 4 : 3) : shooter.isInfantry() ? 1 : 2;
}
/** 1 = splinter, 2 = a single prism weapon, 3 and 4 = fed by one or more other towers. */
export function getLaserPower(projectile: any): number {
    const multiplier = projectile.baseDamageMultiplier ?? 1;
    if (multiplier > 1) {
        return multiplier > 3 ? 4 : 3;
    }
    return projectile.fromObject && projectile.fromWeapon.type !== WeaponType.Secondary ? 2 : 1;
}
export interface BeamEnds {
    source: Point;
    target: Point;
    /** It ends at the crystal of another tower. */
    isFeeding: boolean;
}
/** Way from the place a weapon fires from to the one its picture shows. */
function getPictureOffset(shooter: any, isLaser: boolean, pixels: readonly number[] | undefined): Point {
    if (!isLaser) {
        return { x: 0, y: shooter.isBuilding?.() ? Coords.tileHeightToWorld(1) : 0, z: 0 };
    }
    if (!pixels?.length) {
        return { x: 0, y: 0, z: 0 };
    }
    const aside = Coords.screenDistanceToWorld(pixels[0], 0);
    return { x: 4 * aside.x, y: 4 * Coords.tileHeightToWorld(-(pixels[1] ?? 0) / (Coords.ISO_TILE_SIZE / 2)), z: 4 * aside.y };
}
/** Tip of a tower, where its energy gathers before it fires. */
export function getTowerTip(tower: any, isLaser: boolean): Point {
    const { x, y, z } = tower.position.worldPosition;
    const { forward = 0, vertical = 0 } = tower.art.primaryFireFlh ?? {};
    const offset = getPictureOffset(tower, isLaser, tower.art.primaryFirePixelOffset);
    return { x: x + offset.x, y: y + vertical + offset.y, z: z - forward + offset.z };
}
/**
 * Where a beam leaves its weapon and where it hits.
 * @param prismType Name of the building whose second weapon feeds others of its kind
 */
export function getBeamEnds(projectile: any, prismType: string | undefined): BeamEnds {
    const { fromObject, fromWeapon, target } = projectile;
    const { x, y, z } = projectile.position.worldPosition;
    const end = target.getWorldCoords();
    const hit = { x: end.x, y: end.y + getHitRise(target.obj), z: end.z };
    if (!fromObject) {
        return { source: { x, y: y + SPLINTER_RISE, z }, target: hit, isFeeding: false };
    }
    const isSecondary = fromWeapon.type === WeaponType.Secondary;
    const isFeeding = isSecondary && fromObject.name === prismType;
    const { art } = fromObject;
    const offset = getPictureOffset(fromObject, !!fromWeapon.rules.isLaser,
        isSecondary && !isFeeding ? art.secondaryFirePixelOffset : art.primaryFirePixelOffset);
    const source = { x: x + offset.x, y: y + offset.y, z: z + offset.z };
    if (!isFeeding) {
        return { source, target: hit, isFeeding };
    }
    // From crystal to crystal.
    const rise = offset.y + (art.primaryFireFlh?.vertical ?? 0);
    return { source: { ...source, y: y + rise }, target: { x: end.x + offset.x, y: end.y + rise, z: end.z + offset.z }, isFeeding };
}
