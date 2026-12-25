import { WeaponClass, type WeaponData } from "../weaponClass";
import type { Point } from "../Shot";
/** What a shot carries into the ground. */
export enum Load {
    /** A bullet. */
    Slug = 0,
    /** Hard and pointed: it goes in deep before it bursts. */
    Armour = 1,
    HighExplosive = 2,
    /** Bursts into a shower of splinters. */
    Flak = 3,
    Rocket = 4,
    Bomb = 5,
    /** Goes off below the water line. */
    Torpedo = 6,
    /** Lies on the ground when it goes off: something planted, a barrel, a vehicle. */
    Charge = 7
}
/** How a shot comes down. */
export interface Arrival {
    /** Direction of its flight on the map, a unit vector, or 0, 0 if nobody knows. */
    readonly dx: number;
    readonly dz: number;
    /** Angle to the ground in radians, PI / 2 = straight down. */
    readonly steep: number;
    readonly load: Load;
    /** Millimetres, 0 if nobody knows. */
    readonly calibre: number;
}
/** What does not come from anywhere goes up to all sides. */
export const AT_REST: Arrival = { dx: 0, dz: 0, steep: Math.PI / 2, load: Load.Charge, calibre: 0 };
const DEGREE = Math.PI / 180;
/** Steeper than this a hole is as good as round, and so much flatter it is a furrow. */
const ROUND = 80 * DEGREE;
const FURROW = 58 * DEGREE;
/** World units of its way that tell the direction in which something arrives. */
const LAST_WAY = 90;
const LOADS: Partial<Record<WeaponClass, Load>> = {
    [WeaponClass.Rifle]: Load.Slug,
    [WeaponClass.MachineGun]: Load.Slug,
    [WeaponClass.Sniper]: Load.Slug,
    [WeaponClass.Flak]: Load.Flak,
    [WeaponClass.TankGun]: Load.HighExplosive,
    [WeaponClass.NavalGun]: Load.HighExplosive,
    [WeaponClass.Artillery]: Load.HighExplosive,
    [WeaponClass.Rocket]: Load.Rocket,
    [WeaponClass.Bomb]: Load.Bomb,
    [WeaponClass.Torpedo]: Load.Torpedo,
};
/** Warheads of the guns of tanks, those of the elite have an E behind it. */
const ARMOUR_PIERCING = /APE?$|SABOT/i;
/** Width and depth of the hole, compared with that of a high explosive shell. */
const BITES: Record<Load, { wide: number; deep: number }> = {
    [Load.Slug]: { wide: 0.6, deep: 1 },
    [Load.Armour]: { wide: 0.82, deep: 1.75 },
    [Load.HighExplosive]: { wide: 1, deep: 1 },
    [Load.Flak]: { wide: 0, deep: 0 },
    [Load.Rocket]: { wide: 0.95, deep: 0.85 },
    [Load.Bomb]: { wide: 1.08, deep: 1.3 },
    [Load.Torpedo]: { wide: 1, deep: 1 },
    [Load.Charge]: { wide: 1.12, deep: 0.78 },
};
/** Heaviest and lightest shell that a gun of the same force can have. */
const HEAVIEST = 1.5;
const LIGHTEST = 0.45;
/** 0 for a shot that comes down steeply, 1 for one that ploughs along the ground. */
export function getGraze({ dx, dz, steep }: Arrival): number {
    return dx || dz ? Math.min(1, Math.max(0, (ROUND - steep) / FURROW)) : 0;
}
export function getLoad(weapon: WeaponData | undefined, weaponClass: WeaponClass | undefined): Load {
    const load = weaponClass === undefined ? Load.Charge : LOADS[weaponClass] ?? Load.Charge;
    return load === Load.HighExplosive && ARMOUR_PIERCING.test(weapon?.warhead?.rules?.name ?? "") ? Load.Armour : load;
}
/** Many guns have their calibre in their name, for the others it goes by their force. */
export function getCalibre(name: string | undefined, power: number): number {
    const known = Number(/(\d{2,3})\s*mm/i.exec(name ?? "")?.[1]);
    return known > 0 ? known : getUsualCalibre(power);
}
/** The match knows only how much a shell hurts. A slow, thick one throws up more than a thin one that hurts as much. */
export function getWeight({ calibre }: Arrival, power: number): number {
    return calibre ? Math.min(HEAVIEST, Math.max(LIGHTEST, calibre / getUsualCalibre(power))) : 1;
}
/** Factors for the usual radius and depth of a hole. */
export function getBite(arrival: Arrival, power: number): { wide: number; deep: number } {
    const { wide, deep } = BITES[arrival.load];
    return { wide: wide * Math.sqrt(getWeight(arrival, power)), deep };
}
function getUsualCalibre(power: number): number {
    return 60 + 90 * Math.min(4, power);
}
/**
 * Angle to the ground at the end of a way.
 * @param way Places it passed, the latest one last
 * @param usual For what nobody followed
 */
export function getSteepness(way: readonly Readonly<Point>[] | undefined, usual: number): number {
    if (!way || way.length < 2) {
        return usual;
    }
    const end = way[way.length - 1];
    let from = way[0];
    for (let i = way.length - 2; i >= 0; i--) {
        from = way[i];
        if (Math.hypot(end.x - from.x, end.y - from.y, end.z - from.z) > LAST_WAY) {
            break;
        }
    }
    const flat = Math.hypot(end.x - from.x, end.z - from.z), fall = from.y - end.y;
    return flat + Math.abs(fall) < 8 ? usual : Math.min(Math.PI / 2, Math.max(3 * DEGREE, Math.atan2(fall, flat)));
}
