import type { Cargo } from "../../../sea/Jetsam";
/** What kind of ship goes down. */
export enum Vessel {
    Warship = 0,
    /** With aircraft on its deck. */
    Carrier = 1,
    /** Ferries and passenger ships: no ammunition on board, but many people. */
    Liner = 2,
    Submarine = 3,
    /** Hovercraft with vehicles and soldiers. */
    Lander = 4,
    Boat = 5,
    /** An aircraft that fell into the water. */
    Aircraft = 6
}
/** What finished it off. */
export enum Blow {
    /** Bullets, or nobody knows. */
    Light = 0,
    Shell = 1,
    Bomb = 2,
    Torpedo = 3,
    /** Flames, lasers, lightning. */
    Heat = 4,
    /** Dolphins and other things that open its seams. */
    Shake = 5
}
/** What swims away from it. */
export function getCargo(vessel: Vessel | undefined): Cargo {
    switch (vessel) {
        case Vessel.Lander:
            return "freight";
        case Vessel.Submarine:
            return "submarine";
        case Vessel.Boat:
        case Vessel.Liner:
            return "boat";
        case Vessel.Aircraft:
            return "aircraft";
        default:
            return "warship";
    }
}
