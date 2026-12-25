import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { HORDE_WARHEADS } from "@/game/horde/kinds";
import { WeaponType } from "@/game/WeaponType";
/** How a weapon looks when it fires, reloads and hits. */
export enum WeaponClass {
    Rifle = 0,
    MachineGun = 1,
    Sniper = 2,
    Flak = 3,
    TankGun = 4,
    NavalGun = 5,
    Artillery = 6,
    Rocket = 7,
    Flame = 8,
    /** Falls out of an aircraft, there is no muzzle. */
    Bomb = 9,
    Torpedo = 10
}
/** The rules that decide about the class. All of them can be missing in modified data. */
export interface WeaponData {
    type?: WeaponType;
    rules: {
        name?: string;
        damage: number;
        range: number;
        rof: number;
        isLaser?: boolean;
        isElectricBolt?: boolean;
        isRadBeam?: boolean;
        isSonic?: boolean;
        useSparkParticles?: boolean;
        limboLaunch?: boolean;
        areaFire?: boolean;
        suicide?: boolean;
        spawner?: boolean;
        neverUse?: boolean;
    };
    projectileRules?: {
        arcing?: boolean;
        flakScatter?: boolean;
        iniRot?: number;
        inviso?: boolean;
        level?: boolean;
        vertical?: boolean;
    };
    warhead?: { rules?: WarheadData };
}
export interface WarheadData {
    animList?: readonly string[];
    bombDisarm?: boolean;
    bullets?: boolean;
    cellSpread?: number;
    electricAssault?: boolean;
    infDeath?: InfDeathType;
    ivanBomb?: boolean;
    makesDisguise?: boolean;
    mindControl?: boolean;
    name?: string;
    nukeMaker?: boolean;
    parasite?: boolean;
    psychicDamage?: boolean;
    radiation?: boolean;
    sonic?: boolean;
    temporal?: boolean;
}
export interface ShooterData {
    isInfantry(): boolean;
    isAircraft(): boolean;
    rules?: { naval?: boolean };
    garrisonTrait?: unknown;
}
const MELEE_RANGE = 2;
const LONG_RANGE = 10;
/** Shots per match second and slower: single shots instead of bursts. */
const AUTOMATIC_ROF = 15;
/** Laser, tesla, radiation, sound and chrono weapons, which have effects of their own. */
export function isEnergyWeapon({ rules, warhead }: WeaponData): boolean {
    return !!(rules.isLaser || rules.isElectricBolt || rules.isRadBeam || rules.isSonic || rules.useSparkParticles ||
        warhead?.rules?.temporal || warhead?.rules?.electricAssault);
}
/** Undefined for everything that is no gun: teeth, mind control, bombs to plant, energy weapons. */
export function classifyWeapon(weapon: WeaponData, shooter?: ShooterData): WeaponClass | undefined {
    const { rules, projectileRules: projectile = {} } = weapon;
    const warhead = weapon.warhead?.rules ?? {};
    if (isEnergyWeapon(weapon) || weapon.type === WeaponType.DeathWeapon || rules.limboLaunch || rules.areaFire ||
        rules.suicide || rules.spawner || rules.neverUse || !(rules.damage > 1) || isTrick(warhead)) {
        return undefined;
    }
    if (projectile.vertical) {
        return WeaponClass.Bomb;
    }
    if ((projectile.iniRot ?? 0) > 0) {
        return projectile.level ? WeaponClass.Torpedo : WeaponClass.Rocket;
    }
    if (projectile.flakScatter) {
        return WeaponClass.Flak;
    }
    if (projectile.arcing) {
        return shooter?.rules?.naval ? WeaponClass.NavalGun
            : rules.range >= LONG_RANGE || (warhead.cellSpread ?? 0) >= 1 ? WeaponClass.Artillery : WeaponClass.TankGun;
    }
    if (!(rules.range > MELEE_RANGE)) {
        return undefined;
    }
    if (warhead.infDeath === InfDeathType.Fire) {
        return shooter?.isInfantry() ? WeaponClass.Flame : WeaponClass.TankGun;
    }
    if (!warhead.bullets) {
        return WeaponClass.TankGun;
    }
    if (rules.range >= LONG_RANGE && rules.damage >= 100) {
        return WeaponClass.Sniper;
    }
    // Soldiers in a house shoot with their rifles, all other buildings and vehicles have machine guns.
    const byHand = !shooter || shooter.isInfantry() || !!shooter.garrisonTrait;
    return byHand && rules.rof > AUTOMATIC_ROF ? WeaponClass.Rifle : WeaponClass.MachineGun;
}
/** Teeth and tentacles: neither bullets nor explosions. */
export function isMelee(weapon: WeaponData): boolean {
    const { rules, type } = weapon;
    return rules.range <= MELEE_RANGE && !rules.suicide && type !== WeaponType.DeathWeapon && classifyWeapon(weapon) === undefined;
}
function isTrick(warhead: WarheadData): boolean {
    return !!(warhead.bombDisarm || warhead.ivanBomb || warhead.makesDisguise || warhead.mindControl || warhead.nukeMaker ||
        warhead.parasite || warhead.psychicDamage || warhead.radiation || warhead.sonic || isOfTheDead(warhead));
}
/** Teeth, fists, acid and gas of the dead who walk again: `HordeModule` shows them, and nothing of it burns or explodes. */
export function isOfTheDead({ name }: WarheadData): boolean {
    return !!name && DEAD_WARHEADS.has(name.toUpperCase());
}
const DEAD_WARHEADS: ReadonlySet<string> = new Set(HORDE_WARHEADS.map((name) => name.toUpperCase()));
