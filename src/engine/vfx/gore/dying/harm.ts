import { DeathType } from "@/game/gameobject/common/DeathType";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { WeaponClass, classifyWeapon, isMelee, type ShooterData, type WeaponData } from "../../combat/weaponClass";
import type { Blow } from "../Casualty";
import { Place, type Circumstances } from "../deathPlan";
/** What kills somebody, as far as it matters for the way he dies. */
export enum Harm {
    Unknown = 0,
    Bullet = 1,
    /** Many bullets, one after another. */
    Volley = 2,
    Sniper = 3,
    Blast = 4,
    Fire = 5,
    Electricity = 6,
    /** Laser and prism: hot and clean. */
    Beam = 7,
    Radiation = 8,
    Gas = 9,
    Teeth = 10,
    /** The saws of a terror drone. */
    Blades = 11,
    Mind = 12,
    Tracks = 13,
    Fall = 14,
    Sea = 15,
    /** Sat in what blew up. */
    Wreck = 16
}
export interface UsedWeapon extends WeaponData {
    rules: WeaponData["rules"] & { name?: string };
}
/** An explosion that is felt less than this did not kill anybody. */
const DEADLY = 0.12;
const FIERCE = 0.5;
const GAS = /gas|virus|toxi/i;
/**
 * @param weapon Can be missing: planted bombs, sinking ships, triggers of the map
 * @param blow The explosion that reached him in the same moment
 */
export function findHarm({ cause, way, place, crashed }: Circumstances, weapon?: UsedWeapon, shooter?: ShooterData, blow?: Blow): Harm {
    if (way === DeathType.Crush) {
        return Harm.Tracks;
    }
    if (place === Place.Inside) {
        return Harm.Wreck;
    }
    if (crashed) {
        return Harm.Fall;
    }
    const isBlown = !!blow && blow.force > DEADLY;
    return (weapon && readWeapon(weapon, shooter, isBlown)) ?? readCause(cause, place, isBlown ? blow : undefined);
}
function readWeapon(weapon: UsedWeapon, shooter: ShooterData | undefined, isBlown: boolean): Harm | undefined {
    const { rules } = weapon;
    if (!rules) {
        return undefined;
    }
    const warhead = weapon.warhead?.rules ?? {};
    if (warhead.parasite) {
        return !shooter || shooter.isInfantry() ? Harm.Teeth : shooter.rules?.naval ? Harm.Sea : Harm.Blades;
    }
    if (rules.isRadBeam || warhead.radiation) {
        return Harm.Radiation;
    }
    if (rules.isElectricBolt || warhead.electricAssault) {
        return Harm.Electricity;
    }
    if (rules.isLaser || /prism/i.test(`${rules.name} ${warhead.name}`)) {
        return Harm.Beam;
    }
    if (warhead.psychicDamage || warhead.mindControl) {
        return Harm.Mind;
    }
    if (GAS.test(warhead.name ?? "")) {
        return Harm.Gas;
    }
    if (warhead.infDeath !== InfDeathType.Gunfire) {
        return undefined;
    }
    switch (classifyWeapon(weapon, shooter)) {
        case WeaponClass.Sniper:
            return Harm.Sniper;
        case WeaponClass.MachineGun:
            return Harm.Volley;
        case WeaponClass.Rifle:
            return Harm.Bullet;
        default:
            return isMelee(weapon) ? Harm.Teeth : isBlown ? Harm.Blast : Harm.Bullet;
    }
}
function readCause(cause: InfDeathType, place: Place, blow: Blow | undefined): Harm {
    switch (cause) {
        case InfDeathType.Gunfire:
            return blow ? Harm.Blast : Harm.Bullet;
        case InfDeathType.Explode:
        case InfDeathType.ExplodeAlt:
            return Harm.Blast;
        case InfDeathType.Fire:
            return blow && blow.force > FIERCE ? Harm.Blast : Harm.Fire;
        case InfDeathType.Electro:
            return Harm.Electricity;
        case InfDeathType.HeadExplode:
            return blow ? Harm.Blast : Harm.Mind;
        case InfDeathType.Nuke:
            return Harm.Radiation;
        default:
            return blow ? Harm.Blast : place === Place.Water ? Harm.Sea : place === Place.Air ? Harm.Fall : Harm.Unknown;
    }
}
