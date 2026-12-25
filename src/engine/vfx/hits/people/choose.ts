import type { VfxRandom } from "../../core/VfxRandom";
import { HitSource } from "../HitSource";
import { Force, getForceLevel } from "../hitTable";
import { Side, type Act } from "./Act";
import { ACTS } from "./acts";
import { Spot } from "./Jolt";
import { Mode } from "./Mode";
/** What sort of thing has hit somebody: they are told apart by what it does to a body. */
export enum Cause {
    Bullet = 0,
    Blast = 1,
    Bite = 2,
    Saw = 3,
    /** Pushed or grazed by a vehicle, or something fell on him. */
    Contact = 4,
    Flame = 5,
    Current = 6,
    /** Burns a hole where it hits. */
    Beam = 7,
    Sickness = 8,
    Sound = 9
}
const CAUSES: Record<HitSource, Cause> = {
    [HitSource.Rifle]: Cause.Bullet, [HitSource.MachineGun]: Cause.Bullet, [HitSource.Sniper]: Cause.Bullet, [HitSource.Flak]: Cause.Bullet,
    [HitSource.Autocannon]: Cause.Bullet, [HitSource.Shell]: Cause.Blast, [HitSource.Artillery]: Cause.Blast, [HitSource.Rocket]: Cause.Blast,
    [HitSource.Bomb]: Cause.Blast, [HitSource.Torpedo]: Cause.Blast, [HitSource.Flame]: Cause.Flame, [HitSource.Tesla]: Cause.Current,
    [HitSource.Beam]: Cause.Beam, [HitSource.Radiation]: Cause.Sickness, [HitSource.Acid]: Cause.Sickness, [HitSource.Sound]: Cause.Sound, [HitSource.Bite]: Cause.Bite,
    [HitSource.Saw]: Cause.Saw, [HitSource.Contact]: Cause.Contact, [HitSource.Blast]: Cause.Blast,
};
export function getCause(source: HitSource, isSplash: boolean): Cause {
    // Flak that bursts beside him throws him about, a splinter that hits him is like a bullet.
    return source === HitSource.Flak && isSplash ? Cause.Blast : CAUSES[source];
}
/** Share of the bullets that only graze somebody, and how hard the others are: at least, how much of their force counts, and how much luck there is in it. */
const GRAZING = 0.2;
const HARD = 0.29;
const COUNTING = 0.62;
const LUCK = 0.13;
/**
 * How hard somebody takes a bullet. The match needs a dozen of a rifle to kill him, so by the health that it costs nearly every one of them would be a graze.
 * But what hits flesh is felt.
 */
export function feelBullet(force: number, random: VfxRandom): number {
    return random.chance(GRAZING) ? force : Math.min(1, Math.max(force, HARD + COUNTING * force + random.spread(LUCK)));
}
/** Which kind of body it is. */
export enum Build {
    Human = 0,
    /** On four legs. */
    Beast = 1,
    /** In the water all the time. */
    Sea = 2,
    Bird = 3
}
type Shares = readonly (readonly [Spot, number])[];
const { Head, Shoulder, Arm, Chest, Belly, Hip, Leg, Back } = Spot;
/** What is hit how often. */
const FRONT: Shares = [[Head, 9], [Shoulder, 18], [Arm, 14], [Chest, 21], [Belly, 14], [Hip, 8], [Leg, 16]];
const BEHIND: Shares = [[Head, 7], [Shoulder, 18], [Arm, 10], [Back, 40], [Hip, 8], [Leg, 17]];
const AIMED: Shares = [[Head, 45], [Chest, 28], [Shoulder, 15], [Leg, 12]];
const FLAT: Shares = [[Head, 16], [Shoulder, 30], [Arm, 18], [Back, 18], [Leg, 18]];
const AFLOAT: Shares = [[Head, 20], [Shoulder, 34], [Arm, 22], [Chest, 24]];
const TEETH: Shares = [[Leg, 45], [Arm, 32], [Shoulder, 13], [Hip, 10]];
const LOW: Shares = [[Leg, 50], [Hip, 30], [Belly, 20]];
const ABOVE: Shares = [[Head, 40], [Shoulder, 45], [Back, 15]];
const WHOLE: Shares = [[Chest, 40], [Belly, 30], [Leg, 15], [Shoulder, 15]];
/** On the animal the shoulder is one of the forehand, the hip one of the hindquarters. */
const HIDE: Shares = [[Head, 10], [Shoulder, 28], [Belly, 24], [Hip, 24], [Leg, 14]];
/** @param ahead Share of the way of the blow that goes from his back to his front, -1 to 1: 1 = comes from behind */
export function chooseSpot(cause: Cause, source: HitSource, mode: Mode, build: Build, ahead: number, isFromAbove: boolean, random: VfxRandom): Spot {
    if (build !== Build.Human) {
        return pick(HIDE, random);
    }
    switch (cause) {
        case Cause.Bite:
            return pick(TEETH, random);
        case Cause.Saw:
        case Cause.Contact:
            return isFromAbove ? Spot.Head : pick(LOW, random);
        case Cause.Sound:
            return Spot.Head;
        case Cause.Sickness:
            return Spot.Belly;
        case Cause.Current:
            return Spot.Chest;
        case Cause.Blast:
        case Cause.Flame:
            return mode === Mode.Lying ? pick(FLAT, random) : pick(WHOLE, random);
        default:
            break;
    }
    if (mode === Mode.Lying) {
        return pick(FLAT, random);
    }
    if (mode === Mode.Swimming || mode === Mode.Dug) {
        return pick(AFLOAT, random);
    }
    return pick(isFromAbove ? ABOVE : source === HitSource.Sniper ? AIMED : ahead > 0.35 ? BEHIND : FRONT, random);
}
function pick(shares: Shares, random: VfxRandom): Spot {
    let left = random.next() * shares.reduce((sum, [, share]) => sum + share, 0);
    for (const [spot, share] of shares) {
        left -= share;
        if (left <= 0) {
            return spot;
        }
    }
    return shares[0][0];
}
/** Names of acts and how likely each of them is. */
type Choice = Readonly<Record<string, number>>;
/** For a hit that only grazes him, one that he takes on his feet, and one that he does not. */
type Grades = readonly [graze: Choice, solid: Choice, heavy: Choice];
const NOTHING: Choice = {};
const BY_SPOT: Record<Spot, Grades> = {
    [Head]: [{ wince: 2, duck: 1 }, { headSnap: 2, helmetRing: 2, spinRound: 0.4 }, { headSnap: 1, thrownBack: 1.4, spinRound: 1, rollBack: 0.5, helmetRing: 0.5 }],
    [Shoulder]: [{ wince: 1 }, { shoulderTorn: 2, armFlung: 0.6, spinRound: 0.8, dropWeapon: 0.4 }, { spinRound: 2, thrownBack: 0.8, shoulderTorn: 0.7, thrownAside: 0.8, sitDown: 0.5 }],
    [Arm]: [{ wince: 1 }, { armFlung: 2, dropWeapon: 1.5 }, { dropWeapon: 2, spinRound: 1.4, armFlung: 0.8, thrownAside: 0.5 }],
    [Chest]: [{ wince: 1 }, { chestBlow: 2, sitDown: 0.6, shoulderTorn: 0.4 }, { thrownBack: 2, chestBlow: 0.7, sitDown: 1.1, rollBack: 1, thrownAside: 0.5 }],
    [Belly]: [{ wince: 1 }, { bellyFold: 2, kneeDown: 0.5 }, { bellyFold: 1.2, sitDown: 1.2, thrownBack: 0.8, kneeDown: 0.6 }],
    [Hip]: [{ wince: 1 }, { hipTwist: 2, kneeDown: 0.8 }, { hipTwist: 0.8, legsSwept: 0.8, sitDown: 1, spinRound: 0.8 }],
    [Leg]: [{ wince: 1 }, { kneeDown: 2, hipTwist: 0.5 }, { legsSwept: 1.6, kneeDown: 1.2, thrownAside: 0.4 }],
    [Back]: [{ wince: 1 }, { archBack: 2, kneeDown: 0.4 }, { faceDown: 2, archBack: 0.8 }],
};
const RUNNING: Record<Spot, Grades> = {
    [Head]: [{ walkDuck: 1 }, { walkReel: 2, walkDuck: 0.5 }, { walkReel: 1, walkSpin: 1, walkRoll: 0.8 }],
    [Shoulder]: [NOTHING, { walkTwist: 2, walkSpin: 0.7 }, { walkSpin: 2, walkRoll: 0.8, walkTwist: 0.7 }],
    [Arm]: [NOTHING, { walkTwist: 2, walkReel: 0.4 }, { walkSpin: 1.2, walkTwist: 1 }],
    [Chest]: [NOTHING, { walkFold: 1.4, walkReel: 0.8, walkTrip: 0.6 }, { walkRoll: 1.2, walkTrip: 1, walkSpin: 0.8 }],
    [Belly]: [NOTHING, { walkFold: 2, walkTrip: 0.5 }, { walkFold: 1, walkKnee: 1, walkRoll: 0.8 }],
    [Hip]: [NOTHING, { walkKnee: 1.2, walkTrip: 1 }, { walkKnee: 1, walkRoll: 1.2, walkHop: 0.8 }],
    [Leg]: [{ walkTrip: 0.6, walkHop: 0.6 }, { walkHop: 1.6, walkKnee: 1.2, walkTrip: 0.8 }, { walkHop: 1, walkKnee: 1, walkRoll: 1.4 }],
    [Back]: [NOTHING, { walkTrip: 2, walkFold: 0.4 }, { walkRoll: 1.6, walkTrip: 1, walkHurled: 0.6 }],
};
const LYING: Record<Spot, Grades> = {
    [Head]: [{ proneCover: 1 }, { proneJolt: 2, proneCover: 1 }, { proneJolt: 1, proneRear: 1, proneRoll: 1 }],
    [Shoulder]: [NOTHING, { proneTwist: 2, proneRoll: 0.7, proneJolt: 0.5 }, { proneRoll: 2, proneTwist: 0.6, proneOver: 0.8 }],
    [Arm]: [NOTHING, { proneTwist: 1.4, proneJolt: 1 }, { proneRoll: 1.2, proneTwist: 1, proneCurl: 0.7 }],
    [Chest]: [NOTHING, { proneCurl: 1, proneJolt: 1 }, { proneCurl: 1, proneOver: 1, proneSlide: 1 }],
    [Belly]: [NOTHING, { proneCurl: 2 }, { proneCurl: 1.6, proneSlide: 0.7 }],
    [Hip]: [NOTHING, { proneLeg: 1, proneRoll: 0.6 }, { proneLeg: 1, proneCurl: 0.8 }],
    [Leg]: [{ proneLeg: 0.5 }, { proneLeg: 2 }, { proneLeg: 1.4, proneCurl: 0.7, proneRoll: 0.6 }],
    [Back]: [{ proneCover: 1 }, { proneRear: 1.6, proneJolt: 1 }, { proneRear: 1.6, proneCurl: 0.8, proneSlide: 0.4 }],
};
const FLYING: Record<Spot, Grades> = {
    [Head]: [NOTHING, { flySway: 2, flyFold: 0.6 }, { flyTumble: 2, flySway: 0.8 }],
    [Shoulder]: [NOTHING, { flySpin: 1.4, flySway: 1 }, { flySpin: 2, flyRoll: 1 }],
    [Arm]: [NOTHING, { flySpin: 1, flySway: 1 }, { flySpin: 1.4, flyRoll: 1 }],
    [Chest]: [{ flySway: 0.5 }, { flySway: 2, flyDrop: 0.6 }, { flyTumble: 1.6, flyDrop: 1 }],
    [Belly]: [NOTHING, { flyFold: 2 }, { flyFold: 1, flyDrop: 1, flyTumble: 0.7 }],
    [Hip]: [NOTHING, { flySway: 1, flyRoll: 0.6 }, { flyRoll: 1.4, flySpin: 0.8 }],
    [Leg]: [NOTHING, { flySway: 1, flyFold: 0.7 }, { flyRoll: 1, flySway: 0.8 }],
    [Back]: [{ flyDrop: 0.4 }, { flyDrop: 2, flySpin: 0.6 }, { flyDrop: 1.4, flySpin: 1.2 }],
};
const AFLOAT_ACTS: Record<Spot, Grades> = {
    [Head]: [NOTHING, { dunk: 2, floatBack: 0.5 }, { dunk: 1, floatBack: 1.4 }],
    [Shoulder]: [NOTHING, { swimTwist: 2, swimHold: 0.6 }, { swimTwist: 1.4, floatBack: 1 }],
    [Arm]: [NOTHING, { swimHold: 1.4, swimTwist: 1 }, { swimTwist: 1.4, dunk: 0.8 }],
    [Chest]: [NOTHING, { swimHold: 1.4, dunk: 0.8 }, { floatBack: 1.4, dunk: 1 }],
    [Belly]: [NOTHING, { swimHold: 1 }, { floatBack: 1, dunk: 1 }],
    [Hip]: [NOTHING, { swimHold: 1 }, { floatBack: 1, dunk: 1 }],
    [Leg]: [NOTHING, { dunk: 1, swimHold: 0.6 }, { dunk: 1.4 }],
    [Back]: [NOTHING, { dunk: 1, swimHold: 1 }, { dunk: 1.4 }],
};
const DUG_IN: Record<Spot, Grades> = {
    [Head]: [{ bagDuck: 1 }, { bagDuck: 1.4, bagBack: 1 }, { bagBack: 1.4, bagSlump: 1 }],
    [Shoulder]: [NOTHING, { bagTurn: 2, bagDuck: 0.4 }, { bagTurn: 1, bagBack: 1.4 }],
    [Arm]: [NOTHING, { bagTurn: 2 }, { bagTurn: 1.4, bagSlump: 0.6 }],
    [Chest]: [{ bagDuck: 0.6 }, { bagBack: 1.2, bagSlump: 1 }, { bagBack: 2, bagSlump: 0.8 }],
    [Belly]: [NOTHING, { bagSlump: 1 }, { bagSlump: 1 }],
    [Hip]: [NOTHING, { bagSlump: 1 }, { bagBack: 1 }],
    [Leg]: [NOTHING, { bagSlump: 1 }, { bagBack: 1 }],
    [Back]: [NOTHING, { bagSlump: 1.4 }, { bagSlump: 2 }],
};
const FOUR_LEGS: Record<Spot, Grades> = {
    [Head]: [{ beastHop: 1 }, { beastYelp: 2, beastFore: 0.6 }, { beastRoll: 1, beastFore: 1 }],
    [Shoulder]: [{ beastHop: 1 }, { beastFore: 1.6, beastSnap: 1 }, { beastFore: 1, beastRoll: 1.4 }],
    [Arm]: [{ beastHop: 1 }, { beastFore: 1 }, { beastRoll: 1 }],
    [Chest]: [{ beastHop: 1 }, { beastFore: 1 }, { beastRoll: 1 }],
    [Belly]: [{ beastHop: 1, beastCower: 0.6 }, { beastSnap: 1.4, beastHop: 1 }, { beastRoll: 2 }],
    [Hip]: [{ beastHop: 1 }, { beastHind: 2, beastSnap: 0.8 }, { beastHind: 1.2, beastRoll: 1 }],
    [Leg]: [{ beastHop: 1 }, { beastHind: 1, beastFore: 1, beastYelp: 0.6 }, { beastHind: 1, beastFore: 1, beastRoll: 0.8 }],
    [Back]: [{ beastCower: 1 }, { beastSnap: 1, beastCower: 0.7 }, { beastRoll: 1 }],
};
/** What everything but a bullet does. The place that was struck counts less then. */
const BY_CAUSE: Record<Mode, Partial<Record<Cause, Grades>>> = {
    [Mode.Upright]: {
        [Cause.Blast]: [{ duck: 1, wince: 0.4, dazed: 0.5 }, { thrownBack: 1, thrownAside: 1, dazed: 1.2, sitDown: 0.8, legsSwept: 0.4 }, { blownUp: 2, thrownBack: 0.7, thrownAside: 0.6, rollBack: 0.4 }],
        [Cause.Bite]: [{ bitten: 1 }, { bitten: 2, kneeDown: 0.6 }, { bitten: 1.4, legsSwept: 0.7, thrownAside: 0.4 }],
        [Cause.Saw]: [{ bitten: 1 }, { bitten: 1.4, kneeDown: 0.6 }, { bitten: 1, legsSwept: 0.8, spinRound: 0.5 }],
        [Cause.Contact]: [{ hipTwist: 1 }, { jumpAside: 1.4, thrownAside: 1 }, { thrownAside: 2, jumpAside: 1 }],
        [Cause.Flame]: [{ patOut: 1 }, { patOut: 1.4, burnFlail: 1, rollOut: 1 }, { burnFlail: 2, rollOut: 1.6, patOut: 0.4 }],
        [Cause.Current]: [{ jerked: 1, stiffened: 0.6 }, { stiffened: 1.4, jerked: 1.2 }, { stiffened: 1.2, convulse: 1.4, thrownBack: 0.4 }],
        [Cause.Beam]: [{ wince: 1, patOut: 0.6 }, { armFlung: 1, patOut: 1.2, shoulderTorn: 0.7 }, { burnFlail: 1, thrownBack: 0.8, spinRound: 0.6 }],
        [Cause.Sickness]: [{ retch: 1, winded: 0.5 }, { retch: 1.4, bellyFold: 0.6, winded: 0.5 }, { retch: 1, kneeDown: 0.5 }],
        [Cause.Sound]: [{ ears: 1 }, { ears: 2, dazed: 0.6 }, { ears: 0.7, thrownBack: 1, rollBack: 0.7 }],
    },
    [Mode.Walking]: {
        [Cause.Blast]: [{ walkDuck: 1 }, { walkTrip: 1, walkRoll: 1.2, walkHurled: 0.8, walkReel: 0.5 }, { walkHurled: 2, walkRoll: 0.6 }],
        [Cause.Bite]: [{ walkHop: 1 }, { walkHop: 1.2, walkTrip: 1 }, { walkTrip: 1, walkRoll: 1, walkKnee: 1 }],
        [Cause.Saw]: [{ walkHop: 1 }, { walkHop: 1.2, walkKnee: 1 }, { walkRoll: 1, walkKnee: 1 }],
        [Cause.Contact]: [{ walkTrip: 1 }, { walkTrip: 1, walkRoll: 1 }, { walkRoll: 1.4, walkHurled: 0.6 }],
        [Cause.Flame]: [{ walkPat: 1, walkTwist: 0.4 }, { walkPat: 1.4, walkSpin: 0.5, walkRoll: 0.4 }, { walkPat: 1, walkRoll: 0.7, walkSpin: 0.5 }],
        [Cause.Current]: [{ walkJerk: 1, walkTwist: 0.4 }, { walkJerk: 1.4, walkSpin: 0.4, walkTrip: 0.5 }, { walkJerk: 1.4, walkRoll: 0.7, walkSpin: 0.5 }],
        [Cause.Beam]: [{ walkPat: 0.6 }, { walkTwist: 1, walkPat: 1 }, { walkSpin: 1, walkRoll: 0.7, walkPat: 0.7 }],
        [Cause.Sickness]: [{ walkFold: 0.4 }, { walkFold: 1, walkKnee: 0.4 }, { walkFold: 1, walkKnee: 0.6 }],
        [Cause.Sound]: [{ walkReel: 1, walkDuck: 0.7 }, { walkReel: 1.2, walkDuck: 0.7 }, { walkReel: 1, walkRoll: 0.8 }],
    },
    [Mode.Lying]: {
        [Cause.Blast]: [{ proneCover: 1 }, { proneLift: 1.4, proneSlide: 0.8, proneCover: 0.6 }, { proneLift: 1, proneOver: 1.4, proneRoll: 0.6 }],
        [Cause.Bite]: [{ proneLeg: 1, proneTwist: 0.5 }, { proneLeg: 1, proneTwist: 1 }, { proneTwist: 1, proneRoll: 1 }],
        [Cause.Saw]: [{ proneLeg: 1, proneTwist: 0.5 }, { proneCurl: 1, proneLeg: 1 }, { proneCurl: 1, proneRoll: 0.7 }],
        [Cause.Contact]: [{ proneCover: 1, proneJolt: 0.6 }, { proneRoll: 1, proneCover: 0.6 }, { proneRoll: 1.4, proneCurl: 0.5 }],
        [Cause.Flame]: [{ proneSmother: 1, proneTwist: 0.4 }, { proneSmother: 1.4, proneRoll: 0.7 }, { proneSmother: 1.4, proneRoll: 0.7 }],
        [Cause.Current]: [{ proneShake: 1, proneJolt: 0.5 }, { proneShake: 1.4, proneRear: 0.7 }, { proneShake: 1.4, proneOver: 0.6, proneCurl: 0.5 }],
        [Cause.Beam]: [{ proneTwist: 0.6, proneJolt: 0.4 }, { proneTwist: 1, proneSmother: 0.7 }, { proneRoll: 1, proneSmother: 1 }],
        [Cause.Sickness]: [{ proneCurl: 0.6 }, { proneCurl: 1, proneCover: 0.4 }, { proneCurl: 1, proneRear: 0.4 }],
        [Cause.Sound]: [{ proneCover: 1 }, { proneCover: 1, proneShake: 0.6 }, { proneLift: 1, proneCover: 0.6 }],
    },
    [Mode.Dug]: {
        [Cause.Blast]: [{ bagDuck: 1, bagCover: 0.7 }, { bagCover: 1.2, bagBack: 1 }, { bagBack: 1.4, bagSlump: 0.6 }],
        [Cause.Bite]: [{ bagTurn: 1, bagSlump: 0.5 }, { bagTurn: 1, bagBack: 0.7 }, { bagBack: 1, bagTurn: 0.7 }],
        [Cause.Saw]: [{ bagTurn: 1, bagSlump: 0.5 }, { bagSlump: 1, bagTurn: 0.7 }, { bagSlump: 1, bagBack: 0.6 }],
        [Cause.Contact]: [{ bagDuck: 1, bagTurn: 0.5 }, { bagTurn: 1, bagDuck: 0.5 }, { bagBack: 1, bagTurn: 0.6 }],
        [Cause.Flame]: [{ bagCover: 1, bagTurn: 0.5 }, { bagCover: 1.2, bagTurn: 0.7 }, { bagCover: 1, bagBack: 0.6, bagTurn: 0.5 }],
        [Cause.Current]: [{ bagShake: 1, bagDuck: 0.4 }, { bagShake: 1.4, bagBack: 0.6 }, { bagShake: 1.4, bagBack: 0.7, bagSlump: 0.5 }],
        [Cause.Beam]: [{ bagTurn: 0.6 }, { bagTurn: 1, bagCover: 0.6 }, { bagBack: 1, bagSlump: 0.6 }],
        [Cause.Sickness]: [{ bagSlump: 0.6 }, { bagSlump: 1, bagDuck: 0.4 }, { bagSlump: 1, bagDuck: 0.4 }],
        [Cause.Sound]: [{ bagCover: 1, bagDuck: 0.6 }, { bagCover: 1, bagDuck: 0.6 }, { bagBack: 1, bagCover: 1 }],
    },
    [Mode.Swimming]: {
        [Cause.Blast]: [{ dunk: 1 }, { swimThrow: 1, dunk: 1 }, { swimThrow: 2, floatBack: 0.5 }],
        [Cause.Bite]: [{ dunk: 1, swimTwist: 0.5 }, { dunk: 1.4, swimTwist: 0.7, swimHold: 0.6 }, { dunk: 1.4, swimTwist: 0.8 }],
        [Cause.Saw]: [{ dunk: 1, swimTwist: 0.6 }, { dunk: 1, swimTwist: 0.7, swimHold: 0.6 }, { dunk: 1, swimTwist: 0.7, floatBack: 0.5 }],
        [Cause.Contact]: [{ dunk: 1, swimTwist: 0.6 }, { dunk: 1, swimTwist: 0.6 }, { dunk: 1, swimThrow: 0.6 }],
        // Whoever burns in the water goes under.
        [Cause.Flame]: [{ dunk: 1, swimTwist: 0.3 }, { dunk: 1, swimTwist: 0.3 }, { dunk: 1, swimThrow: 0.3 }],
        [Cause.Current]: [{ swimShake: 1, swimTwist: 0.4 }, { swimShake: 1.4, dunk: 0.6 }, { swimShake: 1.4, dunk: 0.7, floatBack: 0.5 }],
        [Cause.Beam]: [{ dunk: 1 }, { dunk: 1, swimTwist: 0.8 }, { dunk: 1, floatBack: 1 }],
        [Cause.Sickness]: [{ swimHold: 0.6 }, { swimHold: 1, dunk: 0.4 }, { swimHold: 1, dunk: 0.5 }],
        [Cause.Sound]: [{ dunk: 1, swimHold: 0.5 }, { dunk: 1, swimHold: 0.5 }, { swimThrow: 1, dunk: 0.6 }],
    },
    [Mode.Flying]: {
        [Cause.Blast]: [{ flySway: 1 }, { flyTumble: 1, flySway: 0.8, flyRoll: 1 }, { flyTumble: 1.4, flyRoll: 1, flySpin: 0.6 }],
        [Cause.Flame]: [{ flyShake: 1, flySway: 0.6 }, { flyShake: 1, flySpin: 0.6 }, { flyShake: 1, flySpin: 0.8 }],
        [Cause.Current]: [{ flyShake: 1, flySway: 0.5 }, { flyShake: 1.4, flyFold: 0.6 }, { flyShake: 1.2, flyDrop: 0.8 }],
        [Cause.Beam]: [{ flySway: 1 }, { flySpin: 1, flyDrop: 0.8 }, { flyDrop: 1.2, flySpin: 1 }],
        [Cause.Sickness]: [{ flyFold: 1 }, { flyFold: 1, flySway: 0.5 }, { flyFold: 1, flyDrop: 0.6 }],
        [Cause.Sound]: [{ flySway: 1 }, { flyTumble: 1, flyRoll: 1 }, { flyTumble: 1.4 }],
    },
};
const FOUR_LEGS_BY_CAUSE: Partial<Record<Cause, Grades>> = {
    [Cause.Blast]: [{ beastCower: 1, beastHop: 1 }, { beastTumble: 1, beastRoll: 1, beastCower: 0.5 }, { beastTumble: 2, beastRoll: 0.5 }],
    [Cause.Flame]: [{ beastRoll: 1, beastSnap: 0.7 }, { beastRoll: 1.4, beastSnap: 0.8 }, { beastRoll: 1.4, beastSnap: 0.7 }],
    [Cause.Current]: [{ beastShake: 1, beastYelp: 0.6 }, { beastShake: 1.4, beastFore: 0.6 }, { beastShake: 1.2, beastRoll: 0.8 }],
    [Cause.Sickness]: [{ beastCower: 0.6 }, { beastCower: 1, beastFore: 0.5 }, { beastFore: 1, beastHind: 1 }],
    [Cause.Sound]: [{ beastCower: 1, beastHop: 0.6 }, { beastCower: 1, beastYelp: 1 }, { beastTumble: 1, beastCower: 0.7 }],
    [Cause.Contact]: [{ beastHop: 1 }, { beastRoll: 1, beastHop: 1 }, { beastRoll: 1.4, beastTumble: 0.6 }],
};
const SEA: Partial<Record<Cause, Choice>> & { other: Choice } = {
    [Cause.Blast]: { seaThrow: 1.4, seaRoll: 0.7 }, [Cause.Current]: { seaShake: 1, seaThrash: 0.5 }, other: { seaThrash: 1.2, seaRoll: 1, seaDive: 1 },
};
const BIRD: Choice = { birdDrop: 1, birdTumble: 1 };
/** What somebody does because a shot has only just missed him: a bullet, something that blew up farther away, and close by. */
type Frights = readonly [bullet: Choice, far: Choice, close: Choice];
const FRIGHTS: Record<Mode, Frights> = {
    [Mode.Upright]: [{ duck: 1.4, wince: 0.5, pressedDown: 0.5, jumpAside: 0.35 }, { duck: 1.4, pressedDown: 0.8, ears: 0.3 }, { pressedDown: 1, dive: 1.2, dazed: 0.6, cower: 0.5, duck: 0.4 }],
    [Mode.Walking]: [{ walkDuck: 1 }, { walkDuck: 1 }, { walkDuck: 1, walkReel: 0.6, walkTrip: 0.5 }],
    [Mode.Lying]: [{ proneCover: 1 }, { proneCover: 1 }, { proneCover: 1, proneLift: 0.5 }],
    [Mode.Dug]: [{ bagDuck: 1 }, { bagDuck: 1, bagCover: 0.6 }, { bagCover: 1, bagDuck: 0.5 }],
    [Mode.Swimming]: [NOTHING, NOTHING, { dunk: 1 }],
    [Mode.Flying]: [NOTHING, NOTHING, { flySway: 1, flyFold: 0.4 }],
};
/** The same for people who have nothing to do with the war. */
const AFRAID: Frights = [{ cower: 1.6, flee: 1.2, duck: 0.6, pressedDown: 0.4 }, { flee: 2, cower: 1.2, pressedDown: 0.5 }, { flee: 1.6, cower: 1.2, dive: 0.8, pressedDown: 0.6 }];
const SHY: Frights = [{ beastHop: 1.4, beastCower: 0.6 }, { beastCower: 1.4, beastHop: 0.6 }, { beastCower: 1.4, beastRoll: 0.3, beastHop: 0.4 }];
/** @param closeness 0 to 1, @param isBlast Otherwise it was a bullet */
export function chooseFright(closeness: number, isBlast: boolean, mode: Mode, build: Build, isCivilian: boolean, ahead: number, right: number, last: readonly string[],
    random: VfxRandom): Chosen | undefined {
    const frights = build === Build.Beast ? mode === Mode.Swimming ? undefined : SHY : build === Build.Human ? isCivilian && mode === Mode.Upright ? AFRAID : FRIGHTS[mode] : undefined;
    return frights && draw(frights[isBlast ? closeness > 0.55 ? 2 : 1 : 0], random.sign(), ahead, right, last, random);
}
/** How somebody gets out of the way: there is time for a step, he has to leap, there is no way out, or he tries it right before the tracks. */
export enum Escape {
    Step = 0,
    Leap = 1,
    None = 2,
    Across = 3
}
const EVASIONS: Partial<Record<Mode, readonly [step: Choice, leap: Choice, none: Choice, across: Choice]>> = {
    [Mode.Upright]: [{ stepAside: 1 }, { jumpAside: 1, dive: 0.4, stepAside: 0.25 }, { sitDown: 1.2, cower: 1, pressedDown: 0.7 }, { jumpAside: 1, dive: 0.8 }],
    [Mode.Walking]: [{ walkDuck: 1 }, { walkHop: 0.6, walkReel: 0.8, walkDuck: 0.6 }, { walkReel: 1, walkDuck: 1 }, { walkReel: 1, walkHop: 0.5 }],
    [Mode.Lying]: [{ proneCover: 1 }, { proneRoll: 1, proneCover: 0.5 }, { proneCover: 1 }, { proneRoll: 1 }],
    [Mode.Dug]: [NOTHING, { bagCover: 1 }, { bagCover: 1 }, { bagCover: 1 }],
};
/** @param ahead, right Way that he has to go, seen by him */
export function chooseEvasion(escape: Escape, mode: Mode, build: Build, ahead: number, right: number, last: readonly string[], random: VfxRandom): Chosen | undefined {
    const choices = build === Build.Beast ? mode === Mode.Swimming ? undefined : BEASTS_AWAY : build === Build.Human ? EVASIONS[mode] : undefined;
    return choices && draw(choices[escape], random.sign(), ahead, right, last, random);
}
const BEASTS_AWAY: readonly [Choice, Choice, Choice, Choice] = [{ beastHop: 1 }, { beastHop: 1, beastCower: 0.4 }, { beastCower: 1 }, { beastHop: 1 }];
function getChoice(cause: Cause, spot: Spot, mode: Mode, build: Build, level: Force): Choice {
    if (build === Build.Sea) {
        return level === Force.Graze && cause === Cause.Bullet ? NOTHING : SEA[cause] ?? SEA.other;
    }
    if (build === Build.Bird) {
        return BIRD;
    }
    if (build === Build.Beast) {
        return (FOUR_LEGS_BY_CAUSE[cause] ?? FOUR_LEGS[spot])[level];
    }
    const special = BY_CAUSE[mode][cause]?.[level];
    if (special) {
        return special;
    }
    switch (mode) {
        case Mode.Upright:
            return BY_SPOT[spot][level];
        case Mode.Walking:
            return RUNNING[spot][level];
        case Mode.Lying:
            return LYING[spot][level];
        case Mode.Dug:
            return DUG_IN[spot][level];
        case Mode.Swimming:
            return AFLOAT_ACTS[spot][level];
        case Mode.Flying:
            return FLYING[spot][level];
    }
}
/** How likely something still is that he has just done (hardly, unless there is nothing else), that he did before that, and that somebody else did a moment ago. */
const AGAIN = 0.004;
const ONCE_MORE = 0.4;
const LIKE_HIM = 0.22;
/** The same for something that was made for a blow from elsewhere: better than nothing at all. */
const ODD = 0.03;
export interface Chosen {
    readonly act: Act;
    readonly isMirrored: boolean;
    /** Radians that he has to turn to the left so that the blow comes from where the act wants it. */
    readonly bias: number;
}
/**
 * What somebody does because of a hit: the cause decides, then the place, then chance.
 * @param side 1 = his right side was struck, -1 = his left one
 * @param ahead, right Way of the blow seen by him, a unit vector: 1 0 = comes from behind
 * @param last What he did last, the latest one first, and after two of them what others have just done
 */
export function chooseAct(cause: Cause, spot: Spot, side: number, mode: Mode, build: Build, force: number, ahead: number, right: number, last: readonly string[],
    random: VfxRandom): Chosen | undefined {
    return draw(getChoice(cause, spot, mode, build, getForceLevel(force)), side, ahead, right, last, random);
}
function draw(choice: Choice, side: number, ahead: number, right: number, last: readonly string[], random: VfxRandom): Chosen | undefined {
    let sum = 0;
    for (const name in choice) {
        sum += weigh(name, choice[name], ahead, right, last);
    }
    if (!sum) {
        return undefined;
    }
    let left = random.next() * sum;
    for (const name in choice) {
        const weight = weigh(name, choice[name], ahead, right, last);
        left -= weight;
        if (weight > 0 && left <= 0) {
            const act = ACTS[name];
            // Made for a hit on the left side, or from there. Weapons are in the right hand.
            const isMirrored = act.drops?.[1] !== undefined ? false : act.from === Side.Left ? right < 0 : act.from === Side.Right ? right > 0 : side > 0 || (!side && random.chance(0.5));
            return { act, isMirrored, bias: getBias(act.from, isMirrored, ahead, right, act.turnsRound ? Math.PI : MOST_BIAS) };
        }
    }
    return undefined;
}
function weigh(name: string, weight: number, ahead: number, right: number, last: readonly string[]): number {
    const { from } = ACTS[name], fit = from === undefined ? 1 : from === Side.Front ? 0.25 - ahead : from === Side.Back ? 0.25 + ahead : 0.2 + Math.abs(right);
    const ago = last.indexOf(name);
    return weight * Math.min(1, Math.max(ODD, fit)) * (ago < 0 ? 1 : ago === 0 ? AGAIN : ago === 1 ? ONCE_MORE : LIKE_HIM);
}
/** Hardly anybody is turned further than this by a blow that comes from elsewhere. */
const MOST_BIAS = 1.25;
export function getBias(from: Side | undefined, isMirrored: boolean, ahead: number, right: number, most = MOST_BIAS): number {
    if (from === undefined || (!ahead && !right)) {
        return 0;
    }
    const isFromRight = (from === Side.Right) !== isMirrored;
    const bias = from === Side.Front ? Math.atan2(right, -ahead) : from === Side.Back ? Math.atan2(-right, ahead)
        : isFromRight ? Math.atan2(-ahead, -right) : Math.atan2(ahead, right);
    return Math.max(-most, Math.min(most, bias));
}
