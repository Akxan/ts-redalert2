import type { WeaponClass } from "./weaponClass";
export interface Point {
    x: number;
    y: number;
    z: number;
}
/** End of a barrel, `dx, dy, dz` is a unit vector along it. */
export interface Muzzle extends Point {
    dx: number;
    dy: number;
    dz: number;
}
/** One shot as the effects see it. */
export interface Shot extends Muzzle {
    weapon: WeaponClass;
    /** Fired by a soldier, not from a vehicle or building. */
    byHand: boolean;
    /** Where it hits, for shots that the match does not show. */
    target?: Point;
    /** Where the muzzle is later on. Returns false when the shooter is gone or out of sight. */
    locate?: (muzzle: Muzzle) => boolean;
}
