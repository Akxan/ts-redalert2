import type { Cause } from "../blow";
import type { Chances } from "../Variety";
import type { Fate } from "./acts";
/** What kind of vehicle it is, as far as it changes the way it breaks. */
export type Build =
    /** Armoured, on tracks. */
    | "tank"
    /** Armoured or heavy, on wheels. */
    | "truck"
    /** So light that every blast throws it around. */
    | "car"
    /** Hovers or swims, nothing below it can come off. */
    | "hover";
/** Its load decides about its end more than anything else. */
export type Load = "ammunition" | "fuel" | "explosives" | "ore" | "charge" | "none";
/** How often each cause leads to each end of a tank. What is missing never happens. */
const TANK: Record<Cause, Chances<Fate>> = {
    shell: { cookOff: 30, burnOut: 20, loseTrack: 20, breakApart: 16, turnOver: 10, burst: 9 },
    bomb: { turnOver: 28, breakApart: 20, burst: 24, cookOff: 18, loseTrack: 7, burnOut: 5 },
    bullets: { riddled: 32, burnOut: 22, loseTrack: 14, cookOff: 14, fallApart: 8, breakApart: 5 },
    laser: { cut: 46, cookOff: 16, melt: 14, breakApart: 12, burnOut: 10, burst: 4 },
    tesla: { shortCircuit: 46, cookOff: 16, burst: 10, burnOut: 12, loseTrack: 8, breakApart: 6 },
    fire: { burnOut: 40, melt: 20, cookOff: 24, loseTrack: 6, burst: 5, breakApart: 4 },
    toxic: { melt: 44, burnOut: 16, shortCircuit: 12, cookOff: 12, fallApart: 10, breakApart: 4 },
    sonic: { fallApart: 40, loseTrack: 18, breakApart: 16, cookOff: 10, burnOut: 8, burst: 8 },
    claws: { fallApart: 34, loseTrack: 20, shortCircuit: 14, burnOut: 14, riddled: 8, cookOff: 8 },
    nuke: { burst: 40, turnOver: 34, melt: 14, breakApart: 14, burnOut: 6 },
};
/** Without ammunition and tracks other things happen instead. */
const TRUCK_INSTEAD: Partial<Record<Fate, Chances<Fate>>> = {
    cookOff: { fireball: 0.5, breakApart: 0.35, burst: 0.3 }, loseTrack: { loseWheels: 1.2 }, burnOut: { burnOut: 1 },
    turnOver: { turnOver: 1.5 },
};
/** A light car goes over at the first shell. */
const CAR_INSTEAD: Partial<Record<Fate, Chances<Fate>>> = {
    ...TRUCK_INSTEAD, turnOver: { turnOver: 2.6 }, cookOff: { turnOver: 0.5, fireball: 0.3 }, breakApart: { breakApart: 0.6, burst: 0.5 },
};
const HOVER_INSTEAD: Partial<Record<Fate, Chances<Fate>>> = { ...TRUCK_INSTEAD, loseTrack: { burnOut: 0.6, turnOver: 0.6 } };
const INSTEAD: Record<Build, Partial<Record<Fate, Chances<Fate>>>> = { tank: {}, truck: TRUCK_INSTEAD, car: CAR_INSTEAD, hover: HOVER_INSTEAD };
const LOADED: Partial<Record<Load, Chances<Fate>>> = {
    fuel: { fireball: 60 }, explosives: { fireball: 60, burst: 60 }, charge: { shortCircuit: 26 },
};
export function getChances(cause: Cause, build: Build, load: Load): Chances<Fate> {
    const table = TANK[cause];
    const instead = INSTEAD[build];
    const chances: Chances<Fate> = {};
    for (const fate of Object.keys(table) as Fate[]) {
        const others = instead[fate] ?? { [fate]: 1 };
        for (const other of Object.keys(others) as Fate[]) {
            chances[other] = (chances[other] ?? 0) + table[fate]! * others[other]!;
        }
    }
    const loaded = LOADED[load] ?? {};
    for (const fate of Object.keys(loaded) as Fate[]) {
        chances[fate] = (chances[fate] ?? 0) + loaded[fate]!;
    }
    return chances;
}
