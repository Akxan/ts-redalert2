import { SequenceType } from "@/game/art/SequenceType";
import { BURSTER } from "@/game/horde/kinds";
import { Place } from "../deathPlan";
import { armFalls, burntThrough, cutThrough, fallsApart, headFalls, legsCut, vaporised } from "./deaths/beamed";
import {
    beastBurns, beastBurnsHere, beastDrops, beastFalls, beastFlattened, beastHurled, beastLimps, beastMelts, beastShocked, beastTorn,
    beastTumbles, beastTurns, dropsOnSide,
} from "./deaths/beasts";
import {
    blownUp, cutInTwo, fullOfSplinters, hurledAway, losesArm, losesHead, losesLeg, losesLegs, pushedOver, tornApart,
} from "./deaths/blown";
import { blowsUp, collapses, losesParts, machineHurled, scrapped, shutsDown } from "./deaths/broken";
import {
    circlesBurning, crawlsBurning, fallsBurning, hurledBurning, rollsBurning, runsBurning, standsBurning,
} from "./deaths/burnt";
import { convulses, coughs, gasps } from "./deaths/choked";
import { burstsUnderTracks, flattened, halfUnder, pulledAlong, rolledUnder, thrownAside } from "./deaths/crushed";
import { driftsDead, drowns, pulledUnder } from "./deaths/drowned";
import {
    crashesDown, explodesOnImpact, fallsFlailing, fallsFromBelt, fallsLimp, hangsDead, losesGround, skids,
} from "./deaths/fallen";
import { burstsKneeling, fightsItself, goesMad, goesOut, headBursts } from "./deaths/maddened";
import { armTorn, draggedOff, mauled, mownDown, shredded, throatTorn } from "./deaths/mauled";
import {
    burstsGreen, kneelsAsBones, melts, meltsCrawling, meltsKneeling, meltsLying, walksToBones, wilts,
} from "./deaths/melted";
import { catchesFire, curlsUp, jolted, shocked, staggersBlind, turnsToAsh } from "./deaths/shocked";
import { burstsOpen, comesDownHard, dragsOn, fallsLikeTree, shedsArm, shedsHead } from "./deaths/rotten";
import {
    crawlsAway, crumples, diesProne, dropsLikeSack, fallsAsEver, fallsLikeBoard, holdsWound, knockedBack, lastShot, runsOn, shaken,
    sinksToKnees, spunAround, staggersBack,
} from "./deaths/shot";
import { climbsOutBurning, comesOutInPieces, crawlsOut, stumblesOut, thrownOut, thrownOutBurning } from "./deaths/thrownOut";
import { Harm } from "./harm";
import type { DeathScript } from "./moves";
import type { Victim } from "./Victim";
type Test = (victim: Victim) => boolean;
export interface Option {
    death: DeathScript;
    /** How often it is chosen compared to the others. */
    weight: number;
    fits?: Test;
    /** Not shown while the player does not want to see blood. */
    needsBlood?: boolean;
}
const isStanding: Test = ({ casualty }) => !casualty.isProne;
const isProne: Test = ({ casualty }) => casualty.isProne;
const isMoving: Test = ({ casualty }) => casualty.isMoving && !casualty.isProne;
const isArmed: Test = ({ casualty }) => casualty.weapon !== undefined;
const hangsOnChute: Test = ({ casualty }) => !!casualty.chute;
/** Shown with a figure, and not with pictures. */
const isSolid: Test = ({ doll }) => !!doll;
const all = (...tests: Test[]): Test => (victim) => tests.every((test) => test(victim));
/** World units above the ground from which a parachute takes too long. */
const HIGH = 550;
/** Force of an explosion, from the edge to the middle. */
const FAR = 0.26;
/** Where splinters reach somebody rather than the pressure. */
const EDGE = 0.4;
const NEAR = 0.52;
const UNKNOWN_FORCE = 0.4;
const MOST = Infinity;
const between = (least: number, most: number): Test => ({ blow }) => {
    const force = blow?.force ?? UNKNOWN_FORCE;
    return force >= least && force < most;
};
/** The explosion itself is hot. */
const isFiery: Test = ({ blow }) => blow?.kind === "fire" || blow?.kind === "nuke";
const SHOT: readonly Option[] = [
    { death: knockedBack, weight: 1.2, fits: isStanding },
    { death: spunAround, weight: 1, fits: isStanding },
    { death: sinksToKnees, weight: 1, fits: isStanding },
    { death: holdsWound, weight: 1, fits: isStanding },
    { death: crumples, weight: 0.9, fits: isStanding },
    { death: fallsAsEver, weight: 0.8, fits: all(isStanding, (victim) => victim.count(SequenceType.Die1) > 1) },
    { death: runsOn, weight: 3, fits: isMoving },
    { death: crawlsAway, weight: 0.8, needsBlood: true, fits: isStanding },
    { death: lastShot, weight: 0.9, fits: all(isStanding, isArmed, (victim) => victim.has(SequenceType.Cheer)) },
    { death: fallsLikeBoard, weight: 0.7, fits: isStanding },
    { death: staggersBack, weight: 1, fits: isStanding },
    { death: diesProne, weight: 1, fits: isProne },
];
const DEAD_AT_ONCE: readonly Option[] = [
    { death: crumples, weight: 1 }, { death: fallsLikeBoard, weight: 1 }, { death: sinksToKnees, weight: 1 },
    { death: dropsLikeSack, weight: 1 }, { death: fightsItself, weight: 0.5 },
];
const HUMANS: Record<Harm, readonly Option[]> = {
    [Harm.Unknown]: DEAD_AT_ONCE,
    [Harm.Bullet]: SHOT,
    [Harm.Volley]: [{ death: shaken, weight: 3, fits: isStanding }, ...SHOT],
    [Harm.Sniper]: [
        { death: dropsLikeSack, weight: 2, fits: isStanding },
        { death: losesHead, weight: 2, needsBlood: true, fits: isStanding },
        { death: fallsLikeBoard, weight: 1, fits: isStanding },
        { death: knockedBack, weight: 0.7, fits: isStanding },
        { death: crumples, weight: 0.7, fits: isStanding },
        { death: spunAround, weight: 0.6, fits: isStanding },
        { death: diesProne, weight: 1, fits: isProne },
    ],
    [Harm.Blast]: [
        { death: tornApart, weight: 2, needsBlood: true, fits: between(NEAR, MOST) },
        { death: cutInTwo, weight: 1.4, needsBlood: true, fits: between(0.4, MOST) },
        { death: hurledBurning, weight: 2, fits: all(isFiery, between(FAR, MOST)) },
        { death: losesLegs, weight: 1.2, needsBlood: true, fits: between(0.36, 0.9) },
        { death: losesHead, weight: 1, needsBlood: true, fits: between(0.34, 0.9) },
        { death: blownUp, weight: 1.4, fits: between(0.42, MOST) },
        { death: losesArm, weight: 1.2, needsBlood: true, fits: between(FAR, 0.7) },
        { death: losesLeg, weight: 1.2, needsBlood: true, fits: between(FAR, 0.7) },
        { death: hurledAway, weight: 1.4, fits: between(FAR, MOST) },
        { death: pushedOver, weight: 1.6, fits: between(0, EDGE) },
        { death: fullOfSplinters, weight: 1.2, fits: all(isStanding, between(0, EDGE)) },
        { death: spunAround, weight: 0.8, fits: all(isStanding, between(0, EDGE)) },
        { death: staggersBack, weight: 0.8, fits: all(isStanding, between(0, EDGE)) },
        { death: sinksToKnees, weight: 0.6, fits: all(isStanding, between(0, FAR)) },
        { death: holdsWound, weight: 0.8, fits: all(isStanding, between(0, FAR)) },
    ],
    [Harm.Fire]: [
        { death: runsBurning, weight: 1.6 }, { death: circlesBurning, weight: 1 }, { death: rollsBurning, weight: 1.2 },
        { death: standsBurning, weight: 1.1 }, { death: fallsBurning, weight: 0.8 }, { death: crawlsBurning, weight: 0.9 },
        { death: hurledBurning, weight: 1.2, fits: ({ blow }) => !!blow && blow.force > FAR },
    ],
    [Harm.Electricity]: [
        { death: shocked, weight: 1.3 }, { death: turnsToAsh, weight: 1 }, { death: jolted, weight: 1 }, { death: curlsUp, weight: 0.9 },
        { death: staggersBlind, weight: 0.9 }, { death: catchesFire, weight: 0.8 },
    ],
    [Harm.Beam]: [
        { death: cutThrough, weight: 1.4, needsBlood: true }, { death: headFalls, weight: 1, needsBlood: true },
        { death: armFalls, weight: 1, needsBlood: true }, { death: legsCut, weight: 1, needsBlood: true },
        { death: fallsApart, weight: 0.8, needsBlood: true }, { death: burntThrough, weight: 1.2 }, { death: vaporised, weight: 1.1 },
        { death: fallsBurning, weight: 0.4 },
    ],
    [Harm.Radiation]: [
        { death: melts, weight: 1.2 }, { death: meltsKneeling, weight: 1 }, { death: meltsLying, weight: 1 },
        { death: meltsCrawling, weight: 1 }, { death: burstsGreen, weight: 0.9, needsBlood: true }, { death: wilts, weight: 0.9 },
        { death: walksToBones, weight: 1.3, fits: all(isStanding, isSolid) }, { death: kneelsAsBones, weight: 1.2, fits: isSolid },
    ],
    [Harm.Gas]: [
        { death: coughs, weight: 1 }, { death: gasps, weight: 1 }, { death: convulses, weight: 1 }, { death: crumples, weight: 0.5 },
        { death: sinksToKnees, weight: 0.6 }, { death: wilts, weight: 0.4 },
    ],
    [Harm.Teeth]: [
        { death: mauled, weight: 1.4 }, { death: throatTorn, weight: 1.2 }, { death: draggedOff, weight: 1.2 },
        { death: armTorn, weight: 1, needsBlood: true }, { death: knockedBack, weight: 0.6 }, { death: spunAround, weight: 0.6 },
        { death: crawlsAway, weight: 0.6, needsBlood: true }, { death: runsOn, weight: 1.5, fits: isMoving },
    ],
    [Harm.Blades]: [
        { death: shredded, weight: 1.4, needsBlood: true }, { death: mownDown, weight: 1.2, needsBlood: true },
        { death: cutInTwo, weight: 1, needsBlood: true }, { death: losesArm, weight: 0.8, needsBlood: true },
        { death: shaken, weight: 1 }, { death: spunAround, weight: 0.6 }, { death: throatTorn, weight: 0.8 },
    ],
    [Harm.Mind]: [
        { death: headBursts, weight: 1.4, needsBlood: true }, { death: goesMad, weight: 1, needsBlood: true },
        { death: burstsKneeling, weight: 1, needsBlood: true }, { death: goesOut, weight: 1 }, { death: fightsItself, weight: 0.9 },
        { death: gasps, weight: 0.5 },
    ],
    [Harm.Tracks]: [
        { death: flattened, weight: 1.5 }, { death: burstsUnderTracks, weight: 1.2, needsBlood: true }, { death: pulledAlong, weight: 1.2 },
        { death: halfUnder, weight: 1.2, needsBlood: true }, { death: thrownAside, weight: 1, needsBlood: true },
        { death: rolledUnder, weight: 1 },
    ],
    [Harm.Fall]: [
        { death: crashesDown, weight: 1.2 }, { death: skids, weight: 1 }, { death: explodesOnImpact, weight: 0.8, needsBlood: true },
    ],
    [Harm.Sea]: DEAD_AT_ONCE,
    [Harm.Wreck]: [
        { death: thrownOut, weight: 1.2 }, { death: thrownOutBurning, weight: 1.3 }, { death: climbsOutBurning, weight: 1.1 },
        { death: crawlsOut, weight: 0.8 }, { death: stumblesOut, weight: 0.8 },
        { death: comesOutInPieces, weight: 0.8, needsBlood: true },
    ],
};
const FROM_ABOVE: readonly Option[] = [
    { death: tornApart, weight: 3, needsBlood: true, fits: ({ harm, blow }) => harm === Harm.Blast && !!blow && blow.force > NEAR },
    { death: fallsLimp, weight: 1.2 }, { death: fallsFlailing, weight: 1 },
    { death: hangsDead, weight: 1.6, fits: all(hangsOnChute, ({ casualty }) => casualty.height < HIGH) },
    { death: losesGround, weight: 1, fits: (victim) => !hangsOnChute(victim) },
];
const LANDED: readonly Option[] = [{ death: fallsFromBelt, weight: 1 }, { death: crumples, weight: 1 }, { death: hangsDead, weight: 1 }];
const IN_WATER: readonly Option[] = [
    { death: drowns, weight: 1.2 }, { death: pulledUnder, weight: 1 }, { death: driftsDead, weight: 1.2, needsBlood: true },
];
const BEAST_SHOT: readonly Option[] = [
    { death: beastFalls, weight: 1.4 }, { death: beastTumbles, weight: 1 }, { death: beastLimps, weight: 1 }, { death: beastTurns, weight: 0.8 },
];
const BEAST_BLOWN: readonly Option[] = [
    { death: beastTorn, weight: 1.4, needsBlood: true, fits: between(NEAR, MOST) }, { death: beastHurled, weight: 1.6, fits: between(FAR, MOST) },
    { death: beastTumbles, weight: 1, fits: between(0, NEAR) }, { death: beastFalls, weight: 0.6, fits: between(0, UNKNOWN_FORCE) },
];
const BEASTS: Partial<Record<Harm, readonly Option[]>> = {
    [Harm.Blast]: BEAST_BLOWN, [Harm.Blades]: [{ death: beastTorn, weight: 1, needsBlood: true }, ...BEAST_SHOT],
    [Harm.Fire]: [{ death: beastBurns, weight: 1.6 }, { death: beastBurnsHere, weight: 1 }],
    [Harm.Beam]: [{ death: beastBurnsHere, weight: 1 }, { death: beastFalls, weight: 1 }],
    [Harm.Electricity]: [{ death: beastShocked, weight: 1 }],
    [Harm.Radiation]: [{ death: beastMelts, weight: 1 }],
    [Harm.Tracks]: [{ death: beastFlattened, weight: 1 }],
    [Harm.Wreck]: [{ death: beastDrops, weight: 1 }], [Harm.Fall]: [{ death: beastDrops, weight: 1 }],
    [Harm.Unknown]: [{ death: dropsOnSide, weight: 1 }],
};
const MACHINES: Partial<Record<Harm, readonly Option[]>> = {
    [Harm.Blast]: [
        { death: blowsUp, weight: 1, fits: between(UNKNOWN_FORCE, MOST) }, { death: machineHurled, weight: 1.4 }, { death: losesParts, weight: 1 },
    ],
    [Harm.Tracks]: [{ death: scrapped, weight: 1 }],
};
const BREAKDOWNS: readonly Option[] = [
    { death: shutsDown, weight: 1 }, { death: collapses, weight: 1 }, { death: losesParts, weight: 1 }, { death: blowsUp, weight: 0.6 },
];
/** The dead who walk again feel nothing: they hold no wounds and do not run away, but whatever is rotten comes off. */
const ROTTEN_SHOT: readonly Option[] = [
    { death: shedsArm, weight: 1.3, needsBlood: true, fits: isStanding }, { death: shedsHead, weight: 1.3, needsBlood: true, fits: isStanding },
    { death: dragsOn, weight: 1.2, needsBlood: true, fits: isStanding }, { death: knockedBack, weight: 0.9, fits: isStanding }, { death: spunAround, weight: 0.8, fits: isStanding },
    { death: crumples, weight: 0.9, fits: isStanding }, { death: fallsLikeBoard, weight: 1, fits: isStanding }, { death: dropsLikeSack, weight: 0.8, fits: isStanding },
    { death: diesProne, weight: 1, fits: isProne },
];
const ROTTEN: Partial<Record<Harm, readonly Option[]>> = {
    [Harm.Unknown]: ROTTEN_SHOT, [Harm.Bullet]: ROTTEN_SHOT, [Harm.Volley]: [{ death: shaken, weight: 2.4, fits: isStanding }, ...ROTTEN_SHOT],
    [Harm.Sniper]: [{ death: shedsHead, weight: 4, needsBlood: true, fits: isStanding }, ...ROTTEN_SHOT],
    [Harm.Blast]: [
        { death: tornApart, weight: 2.6, needsBlood: true, fits: between(UNKNOWN_FORCE, MOST) }, { death: cutInTwo, weight: 1.8, needsBlood: true, fits: between(0.34, MOST) },
        { death: hurledBurning, weight: 1.6, fits: all(isFiery, between(FAR, MOST)) }, { death: losesLegs, weight: 1.4, needsBlood: true, fits: between(FAR, 0.9) },
        { death: losesArm, weight: 1.2, needsBlood: true, fits: between(0, 0.7) }, { death: losesLeg, weight: 1.2, needsBlood: true, fits: between(0, 0.7) },
        { death: losesHead, weight: 1, needsBlood: true, fits: between(0.2, 0.9) }, { death: hurledAway, weight: 1.2, fits: between(FAR, MOST) },
        { death: pushedOver, weight: 1, fits: between(0, EDGE) },
    ],
    // They burn without a sound and go on until nothing holds them any more.
    [Harm.Fire]: [{ death: standsBurning, weight: 1.4 }, { death: fallsBurning, weight: 1.2 }, { death: crawlsBurning, weight: 1.2 }, { death: circlesBurning, weight: 0.6 }],
    [Harm.Teeth]: ROTTEN_SHOT, [Harm.Mind]: [{ death: headBursts, weight: 2, needsBlood: true }, { death: goesOut, weight: 1 }],
    [Harm.Gas]: [{ death: crumples, weight: 1 }, { death: fallsLikeBoard, weight: 1 }],
};
/** Who lies there for a while only stays whole. */
const RESTLESS: readonly Option[] = [
    { death: crumples, weight: 1 }, { death: fallsLikeBoard, weight: 1 }, { death: dropsLikeSack, weight: 1 }, { death: knockedBack, weight: 0.8, fits: isStanding },
];
/** Nothing throws those who weigh as much as three men. */
const HEAVY: readonly Option[] = [{ death: comesDownHard, weight: 1.4 }, { death: fallsLikeTree, weight: 1 }];
const HEAVY_BURNT: readonly Option[] = [{ death: standsBurning, weight: 1 }, { death: fallsBurning, weight: 1 }];
const BURSTING: readonly Option[] = [{ death: burstsOpen, weight: 1, needsBlood: true }, { death: crumples, weight: 0.001 }];
function findRottenOptions({ harm, look: { risen, heft }, casualty: { isRestless } }: Victim): readonly Option[] | undefined {
    if (!risen) {
        return undefined;
    }
    if (risen === BURSTER) {
        return BURSTING;
    }
    if (heft) {
        // What is worse than shots treats everybody alike.
        return harm === Harm.Fire ? HEAVY_BURNT : ROTTEN[harm] ? HEAVY : HUMANS[harm];
    }
    return isRestless?.() ? RESTLESS : ROTTEN[harm];
}
/** Everything that can happen to somebody in his place. */
export function findOptions(victim: Victim): readonly Option[] {
    const { harm, casualty: { circumstances, chute } } = victim;
    const { machine, human, place, crashed } = circumstances;
    if (place === Place.Air) {
        return human ? FROM_ABOVE : [{ death: beastDrops, weight: 1 }];
    }
    if (machine) {
        return MACHINES[harm] ?? BREAKDOWNS;
    }
    if (place === Place.Water && !crashed) {
        return human ? IN_WATER : [{ death: beastDrops, weight: 1 }];
    }
    if (!human) {
        return BEASTS[harm] ?? BEAST_SHOT;
    }
    const options = findRottenOptions(victim) ?? (chute ? LANDED : HUMANS[harm]), isWhole = !victim.look.risen && victim.casualty.isRestless?.();
    // Whoever was bitten and gets up again needs all of himself.
    return isWhole ? [...options.filter(({ needsBlood }) => !needsBlood), RESTLESS[0]] : options;
}
