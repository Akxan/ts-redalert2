import { ChannelType } from "@/engine/sound/ChannelType";
import type { LoopSpec, SingleSpec } from "../levels";
import type { LOOPS, SINGLES } from "./hordeRecordings";
/** Seconds that a voice may come late when its recording has to be loaded first. */
const LATE = 0.4;
/** Pixels outside of the view up to which somebody who only walks there is heard. */
export const NEAR = 220;
function voice(level: number, gap: number, reach = NEAR): SingleSpec {
    return { bus: ChannelType.Effect, level, spread: 0.02, gap, reach, major: false, patience: LATE };
}
function noise(level: number, gap: number, reach = 160): SingleSpec {
    return { bus: ChannelType.Effect, level, spread: 0.07, gap, reach, major: false };
}
function great(level: number, gap: number, reach: number): SingleSpec {
    return { bus: ChannelType.Effect, level, spread: 0.04, gap, reach, major: true, patience: 1 };
}
/** The dead who walk again, in the mixture of `levels`. Guns stay in front of whatever they do, only what comes once in a while is as loud. Where the game has a recording for the same moment, there is room for it. */
export const HORDE_SPECS: Readonly<Record<keyof typeof SINGLES, SingleSpec>> = {
    groanMan: voice(-27, 0.6),
    groanThin: voice(-28, 0.6),
    groanSoldier: voice(-27, 0.6),
    groanRunner: voice(-27, 0.6),
    groanSpitter: voice(-26, 0.8),
    groanBurster: voice(-24, 0.8),
    groanBrute: voice(-22, 1.2, 380),
    groanBoss: voice(-19, 2, 620),
    growlHound: voice(-26, 0.6),
    snarlMan: voice(-22, 0.35),
    snarlThin: voice(-23, 0.35),
    snarlRunner: voice(-22, 0.35),
    bellowBrute: great(-17, 0.8, 500),
    roarBoss: great(-12, 2, 1100),
    callBoss: great(-15, 2, 1100),
    barkHound: voice(-19, 1, 480),
    gaspRise: voice(-26, 0.5),
    chokeInfected: voice(-23, 0.5),
    sighSlump: voice(-26, 0.4),
    biteFlesh: noise(-24, 0.16),
    clawMetal: noise(-25, 0.25),
    spitOut: noise(-21, 0.15, 240),
    spitFly: noise(-29, 0.2),
    acidHit: noise(-22, 0.15, 200),
    acidMetal: noise(-26, 0.4),
    burstBody: great(-15, 0.12, 480),
    vestClank: noise(-23, 0.09, 200),
    vestBreak: noise(-19, 0.12, 260),
    leapRunner: noise(-20, 0.2, 260),
    landRunner: noise(-23, 0.12),
    stepBrute: noise(-20, 0.1, 340),
    smashGround: great(-17, 0.15, 520),
    heaveThrow: great(-18, 0.3, 480),
    heaveLand: great(-17, 0.15, 620),
    graveOpen: noise(-22, 0.35, 260),
};
export const HORDE_LOOP_SPECS: Readonly<Record<keyof typeof LOOPS, LoopSpec>> = {
    crowdFew: { bus: ChannelType.Ambient, level: -31 },
    crowdMany: { bus: ChannelType.Ambient, level: -26 },
    acidPool: { bus: ChannelType.Effect, level: -32 },
    gasHiss: { bus: ChannelType.Effect, level: -33 },
};
