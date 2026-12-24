import { ChannelType } from "@/engine/sound/ChannelType";
import type { LoopSpec, SingleSpec } from "../levels";
import type { LOOPS, SINGLES } from "./hitRecordings";
/** A hit belongs to its flash and a landing to its dust: who comes later than this is not heard at all. */
const PROMPT = 0.05;
/** Pixels outside of the view. */
const NEAR = 170;
const FAR = 320;
const FARTHEST = 600;
/** Bullets, splinters and single shells. */
function hit(level: number, gap: number, reach = NEAR, spread = 0.06): SingleSpec {
    return { bus: ChannelType.Effect, level, spread, gap, reach, major: false, patience: PROMPT };
}
/** Pieces that come down. Few of a kind are as large as each other, so their pitch varies more. */
function piece(level: number, gap = 0.1): SingleSpec {
    return { bus: ChannelType.Effect, level, spread: 0.1, gap, reach: NEAR, major: false, patience: PROMPT };
}
/** Whole houses, which nothing else may drown. */
function ruin(level: number, gap = 0.3): SingleSpec {
    return { bus: ChannelType.Effect, level, spread: 0.07, gap, reach: FARTHEST, major: true, patience: 0.12 };
}
/** See `SINGLE_SPECS`. The weapons of the game are expected around -15. */
export const HIT_SPECS: Readonly<Record<keyof typeof SINGLES, SingleSpec>> = {
    shotArmor: hit(-26, 0.045),
    shotSheet: hit(-26, 0.045),
    shotStone: hit(-27, 0.05),
    shotEarth: hit(-28, 0.06),
    shotSand: hit(-29, 0.06),
    shotSnow: hit(-29, 0.06),
    shotMud: hit(-28, 0.06),
    shotWater: hit(-26, 0.06),
    shotWood: hit(-27, 0.05),
    shotGlass: hit(-28, 0.1),
    ricochet: hit(-31, 0.5, NEAR, 0.12),
    rattleArmor: hit(-24, 0.6, FAR),
    rattleSheet: hit(-24, 0.6, FAR),
    rattleStone: hit(-25, 0.6, FAR),
    rattleEarth: hit(-26, 0.6, FAR),
    rattleWater: hit(-24, 0.6, FAR),
    fragArmor: hit(-24, 0.1),
    fragStone: hit(-25, 0.1),
    autoArmor: hit(-23, 0.08),
    shellArmor: hit(-19, 0.12, FAR),
    shellGlance: hit(-20, 0.12, FAR),
    shellStone: hit(-20, 0.14, FAR),
    shellWood: hit(-20, 0.14, FAR),
    shellSheet: hit(-20, 0.14, FAR),
    hullBoom: hit(-19, 0.2, FAR),
    hullDeep: hit(-19, 0.3, FAR),
    beamMetal: hit(-26, 0.2),
    beamStone: hit(-27, 0.2),
    arcMetal: hit(-25, 0.15),
    clawMetal: hit(-26, 0.15),
    sawMetal: hit(-27, 0.8),
    soilRain: hit(-26, 0.3, FAR),
    stoneRain: hit(-25, 0.3, FAR),
    sandRain: hit(-29, 0.3, FAR),
    snowRain: hit(-30, 0.3, FAR),
    mudRain: hit(-26, 0.3, FAR),
    waterRain: hit(-25, 0.4, FAR),
    dropTyre: piece(-26),
    dropWheel: piece(-27),
    dropHelmet: piece(-30),
    dropRifle: piece(-31),
    dropBrick: piece(-30, 0.07),
    dropTile: piece(-30, 0.07),
    dropSlab: { ...piece(-22, 0.15), reach: FAR },
    dropGoods: piece(-27, 0.12),
    dropBough: piece(-28, 0.15),
    dropLog: piece(-26, 0.12),
    dropClod: piece(-31, 0.07),
    dropMud: piece(-30, 0.08),
    dropDrum: piece(-25, 0.15),
    dropLinks: piece(-27, 0.12),
    dropCase: piece(-30, 0.12),
    dropSheet: piece(-26, 0.14),
    limbFall: piece(-30, 0.12),
    bodySplash: { ...piece(-24, 0.2), reach: FAR },
    wallsBreak: ruin(-21),
    wallsLand: ruin(-17),
    wallCrack: hit(-26, 0.5),
    hallBreak: ruin(-21),
    hallLand: ruin(-17),
    timberBreak: ruin(-22),
    timberLand: ruin(-18),
    groanSteel: hit(-28, 0.8, FAR),
    groanStone: hit(-29, 0.8, FAR),
    groanWood: hit(-29, 0.8, FAR),
    treeLean: hit(-26, 0.3, FAR, 0),
    treeLand: { ...hit(-21, 0.12, FAR), major: true },
    iceBreak: hit(-23, 0.3, FAR),
    rockFall: ruin(-19),
};
function ground(level: number): LoopSpec {
    return { bus: ChannelType.Effect, level };
}
export const HIT_LOOP_SPECS: Readonly<Record<keyof typeof LOOPS, LoopSpec>> = {
    tracksGravel: ground(-29),
    tracksSand: ground(-31),
    tracksWood: ground(-29),
    wheelsGravel: ground(-32),
    wheelsSand: ground(-34),
    wheelsWood: ground(-32),
};
