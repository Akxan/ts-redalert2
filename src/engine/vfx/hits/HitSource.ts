import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { classifyWeapon, isMelee, WeaponClass, type ShooterData, type WarheadData, type WeaponData } from "../combat/weaponClass";
/** What hits. */
export enum HitSource {
    Rifle = 0,
    MachineGun = 1,
    Sniper = 2,
    Flak = 3,
    Autocannon = 4,
    Shell = 5,
    Artillery = 6,
    Rocket = 7,
    Bomb = 8,
    Torpedo = 9,
    Flame = 10,
    Tesla = 11,
    Beam = 12,
    Radiation = 13,
    Sound = 14,
    /** Teeth, tentacles and knives. */
    Bite = 15,
    /** The saw of a terror drone inside the hull. */
    Saw = 16,
    /** Something that a vehicle runs over scratches it. */
    Contact = 17,
    /** Explosions of all kinds that no gun has fired. */
    Blast = 18,
    /** Eats itself into things. The rules of the game have no such weapon, those of changed games can. */
    Acid = 19
}
/** Bullets that hit harder than this come from a cannon. */
const CANNON_DAMAGE = 25;
/** Names of warheads that eat things away. */
const CORROSIVE = /acid|toxi|corro|spitwh|fume/i;
const SOURCES: Record<WeaponClass, HitSource> = {
    [WeaponClass.Rifle]: HitSource.Rifle,
    [WeaponClass.MachineGun]: HitSource.MachineGun,
    [WeaponClass.Sniper]: HitSource.Sniper,
    [WeaponClass.Flak]: HitSource.Flak,
    [WeaponClass.TankGun]: HitSource.Shell,
    [WeaponClass.NavalGun]: HitSource.Shell,
    [WeaponClass.Artillery]: HitSource.Artillery,
    [WeaponClass.Rocket]: HitSource.Rocket,
    [WeaponClass.Flame]: HitSource.Flame,
    [WeaponClass.Bomb]: HitSource.Bomb,
    [WeaponClass.Torpedo]: HitSource.Torpedo,
};
/**
 * @param weapon Left out for explosions and radiation that belong to nobody
 * @param warhead What the weapon does when it arrives
 */
export function getHitSource(weapon: WeaponData | undefined, warhead: WarheadData, shooter?: ShooterData): HitSource {
    if (warhead.radiation) {
        return HitSource.Radiation;
    }
    if (CORROSIVE.test(warhead.name ?? "")) {
        return HitSource.Acid;
    }
    if (warhead.parasite) {
        return shooter?.isInfantry() ? HitSource.Bite : HitSource.Saw;
    }
    if (weapon?.rules.isLaser) {
        return HitSource.Beam;
    }
    if (weapon?.rules.isElectricBolt || warhead.electricAssault || warhead.infDeath === InfDeathType.Electro) {
        return HitSource.Tesla;
    }
    if (weapon?.rules.isSonic || warhead.sonic || warhead.psychicDamage) {
        return HitSource.Sound;
    }
    if (weapon && isMelee(weapon)) {
        return HitSource.Bite;
    }
    const weaponClass = weapon && classifyWeapon(weapon, shooter);
    if (weaponClass === undefined) {
        return warhead.infDeath === InfDeathType.Fire ? HitSource.Flame : warhead.bullets ? HitSource.MachineGun : HitSource.Blast;
    }
    return weaponClass === WeaponClass.MachineGun && weapon!.rules.damage > CANNON_DAMAGE ? HitSource.Autocannon : SOURCES[weaponClass];
}
