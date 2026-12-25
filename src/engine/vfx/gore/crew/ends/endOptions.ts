import type { DeathFx } from "../../dying/DeathFx";
import type { Death } from "../../dying/moves";
import type { Victim } from "../../dying/Victim";
import { blownOn, deafened, flungBurning, halfOfHim, inPieces, jumpsInTime, leftHisLegs, looksOutTooLate, shotUp, sweptOut } from "./byBlast";
import { crawlsFromCockpit, jumpsWithChute, jumpsWithoutChute, throughTheGlass, thrownInFuel, walksFromWreck } from "./byFall";
import {
    beatsFlames, burnsInHatch, chokesOnSmoke, crawlsBurning, goesBack, rollsItOut, runsInFlames, runsToWater, sinksBack, standsAsTorch,
} from "./byFire";
import {
    crawlsMelting, cutAtRim, fallsIll, feelsHisWay, jerksInHatch, meltsInHatch, statueInHatch, stuckToHull, thrownStiff, walksOutOfGlow,
} from "./byRays";
import {
    crawlsAway, dragsHisLegs, fallsFromDoor, fallsTwice, handComesOut, limpsAway, shotOnTheHull, sitsAgainstWreck, slumpsOverRim,
} from "./byShot";
import { caughtByLegs, jumpsTooLate, pressedOut } from "./byWeight";
import type { Stage } from "./Stage";
/** What somebody does from the moment in which one sees him until he lies there. */
export type End = (victim: Victim, fx: DeathFx, stage: Stage) => Death;
/** What drives people out of a wreck, or what throws them out of it. */
export enum Cause {
    Fire = 0,
    Shot = 1,
    /** It has just gone off. */
    Blast = 2,
    /** It is about to go off. */
    Fuse = 3,
    Current = 4,
    Rays = 5,
    Beam = 6,
    Nuclear = 7,
    Weight = 8,
    /** An aircraft that has hit the ground. */
    Crash = 9,
    /** One that still falls. */
    Fall = 10
}
export interface EndOption {
    readonly name: string;
    readonly end: End;
    /** How often it is chosen compared to the others. */
    readonly weight: number;
    /** Factor for the place, the weather and the hour. 0 = it cannot happen here. */
    readonly fits?: (stage: Stage) => number;
    /** He stays in his hatch, so the wreck has to stay as well. */
    readonly isInHatch?: boolean;
    /** Nobody wants to see it twice in a match. */
    readonly isRare?: boolean;
}
type Fit = NonNullable<EndOption["fits"]>;
/** Something cold to roll in is right there. */
const isCold: Fit = ({ situation: { snow, mud, rain, relief } }) => 0.7 + 1.6 * Math.max(snow, mud, rain * 0.8) + (relief && !relief.isWater ? 0.5 : 0);
const hasWater: Fit = ({ situation: { relief } }) => (relief?.isWater ? 1.6 : 0);
/** Flames light up the night. */
const isDusk: Fit = ({ situation: { gloom } }) => 0.6 + 1.6 * gloom;
const isHatch: Fit = ({ exit }) => (exit.isDoor ? 0 : 1);
const isDoor: Fit = ({ exit }) => (exit.isDoor ? 1 : 0);
/** One has to look closely to see it. */
const isClose: Fit = ({ situation }) => (situation.isClose ? 1.4 : 0.35);
const isWide: Fit = ({ situation }) => (situation.isNarrow ? 0.4 : 1);
const isFrom = (...sides: string[]): Fit => ({ situation: { side } }) => (sides.includes(side) ? 2.2 : 0.6);
/** Not in front of those who shoot. */
const isBehind: Fit = ({ situation: { side } }) => (side === "above" ? 0.5 : 1.1);
const isUntorn: Fit = ({ wreck }) => (wreck.isUpright ? 1 : 0.2);
export const END_OPTIONS: Record<Cause, readonly EndOption[]> = {
    [Cause.Fire]: [
        { name: "runsInFlames", end: runsInFlames, weight: 1.3, fits: isWide },
        { name: "rollsItOut", end: rollsItOut, weight: 1.2, fits: isCold },
        { name: "runsToWater", end: runsToWater, weight: 1.4, fits: hasWater },
        { name: "burnsInHatch", end: burnsInHatch, weight: 1.1, isInHatch: true },
        { name: "sinksBack", end: sinksBack, weight: 0.8, isInHatch: true, fits: isHatch },
        { name: "beatsFlames", end: beatsFlames, weight: 0.8 },
        { name: "crawlsBurning", end: crawlsBurning, weight: 0.9 },
        { name: "chokesOnSmoke", end: chokesOnSmoke, weight: 0.9 },
        { name: "standsAsTorch", end: standsAsTorch, weight: 0.45, isInHatch: true, isRare: true, fits: isDusk },
        { name: "goesBack", end: goesBack, weight: 0.4, isInHatch: true, isRare: true, fits: (stage) => (stage.isLast ? 0 : isHatch(stage)) },
    ],
    [Cause.Shot]: [
        { name: "slumpsOverRim", end: slumpsOverRim, weight: 1.6, isInHatch: true },
        { name: "shotOnTheHull", end: shotOnTheHull, weight: 1, fits: isHatch },
        { name: "limpsAway", end: limpsAway, weight: 1.1, fits: isBehind },
        { name: "crawlsAway", end: crawlsAway, weight: 1 },
        { name: "sitsAgainstWreck", end: sitsAgainstWreck, weight: 0.8, isInHatch: true, fits: isBehind },
        { name: "handComesOut", end: handComesOut, weight: 0.5, isInHatch: true, fits: (stage) => isHatch(stage) * isClose(stage) },
        { name: "dragsHisLegs", end: dragsHisLegs, weight: 0.7, fits: isFrom("below", "side") },
        { name: "fallsTwice", end: fallsTwice, weight: 0.8, fits: isWide },
        { name: "fallsFromDoor", end: fallsFromDoor, weight: 1.6, fits: isDoor },
    ],
    [Cause.Blast]: [
        { name: "shotUp", end: shotUp, weight: 1.3, fits: isFrom("below", "above") },
        { name: "flungBurning", end: flungBurning, weight: 1.2, fits: (stage) => 0.8 + 0.6 * stage.situation.gloom },
        { name: "sweptOut", end: sweptOut, weight: 1.2, fits: isFrom("side", "front", "rear") },
        { name: "halfOfHim", end: halfOfHim, weight: 0.9 },
        { name: "inPieces", end: inPieces, weight: 0.9 },
        { name: "leftHisLegs", end: leftHisLegs, weight: 0.8, fits: isFrom("below") },
        { name: "deafened", end: deafened, weight: 0.9, fits: (stage) => (stage.isLast ? 1 : 0) * isUntorn(stage) },
    ],
    [Cause.Fuse]: [
        { name: "jumpsInTime", end: jumpsInTime, weight: 1 },
        { name: "looksOutTooLate", end: looksOutTooLate, weight: 0.8, fits: isHatch },
    ],
    [Cause.Current]: [
        { name: "jerksInHatch", end: jerksInHatch, weight: 1.2, isInHatch: true },
        { name: "thrownStiff", end: thrownStiff, weight: 1.1 },
        { name: "stuckToHull", end: stuckToHull, weight: 0.9, isInHatch: true },
        { name: "feelsHisWay", end: feelsHisWay, weight: 0.9 },
    ],
    [Cause.Rays]: [
        { name: "meltsInHatch", end: meltsInHatch, weight: 1.1, isInHatch: true },
        { name: "crawlsMelting", end: crawlsMelting, weight: 1 },
        { name: "fallsIll", end: fallsIll, weight: 1 },
    ],
    [Cause.Beam]: [
        { name: "cutAtRim", end: cutAtRim, weight: 1.2, isInHatch: true, fits: isHatch },
        { name: "crawlsBurning", end: crawlsBurning, weight: 0.8 },
        { name: "chokesOnSmoke", end: chokesOnSmoke, weight: 0.7 },
        { name: "burnsInHatch", end: burnsInHatch, weight: 0.7, isInHatch: true },
        { name: "rollsItOut", end: rollsItOut, weight: 0.6, fits: isCold },
    ],
    [Cause.Nuclear]: [
        { name: "statueInHatch", end: statueInHatch, weight: 1, isInHatch: true, fits: isHatch },
        { name: "walksOutOfGlow", end: walksOutOfGlow, weight: 1 },
        { name: "runsInFlames", end: runsInFlames, weight: 0.6 },
    ],
    [Cause.Weight]: [
        { name: "pressedOut", end: pressedOut, weight: 1.2 },
        { name: "caughtByLegs", end: caughtByLegs, weight: 1 },
        { name: "jumpsTooLate", end: jumpsTooLate, weight: 0.9 },
    ],
    [Cause.Crash]: [
        { name: "throughTheGlass", end: throughTheGlass, weight: 1.3 },
        { name: "thrownInFuel", end: thrownInFuel, weight: 1.1, fits: (stage) => 0.8 + 0.6 * stage.situation.gloom },
        { name: "crawlsFromCockpit", end: crawlsFromCockpit, weight: 0.9 },
        { name: "walksFromWreck", end: walksFromWreck, weight: 0.45, isRare: true },
        { name: "halfOfHim", end: halfOfHim, weight: 0.6 },
        { name: "inPieces", end: inPieces, weight: 0.6 },
    ],
    [Cause.Fall]: [
        { name: "jumpsWithoutChute", end: jumpsWithoutChute, weight: 1 },
        { name: "jumpsWithChute", end: jumpsWithChute, weight: 0.8 },
    ],
};
export { blownOn };
