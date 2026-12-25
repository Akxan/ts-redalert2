import type { Tile } from '../map/TileCollection';
import { EventType } from '../event/EventType';
/**
 * What the dead can do besides walking and biting, for whoever draws it and makes it heard. Every signal has
 * `unit` (who does it, may be gone already), `tile` (where) and in `more` what the line of the signal names:
 *   target    whom it is meant for or whom it has hit
 *   to        the cell where somebody lands
 *   tiles     cells where others will come out of the ground
 *   radius    cells around `tile`
 *   ticks     how long it lasts, 15 of them are one second at the usual speed
 *   strength  0 to 1
 * Who comes out of the ground or gets up is told by `HordeEvent` (`HordeNews.Risen`, with the unit), waves too.
 */
export enum HordeSignal {
    /** Soldier: a shot glances off helmet and vest. target = who fired (may be missing), strength = what is left of them. */
    VestHit = 0,
    /** Soldier: helmet and vest are gone, from now on every hit counts. */
    VestBroken = 1,
    /** Runner: leaps over a wall or over people in the way. to, ticks = time in the air. */
    Leap = 2,
    /** Dog: has smelled somebody and calls the pack. target. */
    Scent = 3,
    /** Spitter: acid is on its way and hits at once. target, ticks = time that the picture of it may take. */
    Spit = 4,
    /** Spitter: acid lies on the ground (`unit` may be missing). radius, ticks. The same cell again = it lies there longer. */
    Puddle = 5,
    /** Armour of `target` is being eaten, it stands in acid. ticks = how long the armour stays weak from now on. */
    Corrode = 6,
    /** Burster: bursts. radius. */
    Burst = 7,
    /** Burster: poison gas stays there. radius, ticks. Hurts people only. */
    Gas = 8,
    /** Brute: storms ahead. target, ticks = at most. */
    Charge = 9,
    /** Brute or boss: a blow lands. target, strength (1 = out of a charge). */
    Smash = 10,
    /** Brute or boss: throws a light vehicle aside. target = the vehicle, to, ticks = time in the air. */
    Throw = 11,
    /** The vehicle that was thrown is on the ground again. target = the vehicle, `unit` is missing. */
    Land = 12,
    /** Boss: roars, all dead ones around are faster for a while. radius, ticks. */
    Roar = 13,
    /** Boss: calls new ones out of the ground. tiles. */
    Call = 14,
    /** Walker: falls, but will get up again there. ticks until then. Whoever is burnt, crushed or blown up sends nothing. */
    Slump = 15,
    /** Somebody was bitten to death or died in the gas and will get up as one of them. target = the victim, ticks until then. */
    Infected = 16
}
export interface HordeSignalData {
    readonly target?: any;
    readonly to?: Tile;
    readonly tiles?: readonly Tile[];
    readonly radius?: number;
    readonly ticks?: number;
    readonly strength?: number;
}
export class HordeSignalEvent {
    readonly type: EventType = EventType.HordeSignal;
    constructor(readonly signal: HordeSignal, readonly unit: any, readonly tile: Tile, readonly more: HordeSignalData = {}) { }
}
