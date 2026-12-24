import { ChannelType } from "@/engine/sound/ChannelType";
import type { LoopSpec, SingleSpec } from "../levels";
import type { LOOPS, SINGLES } from "./airRecordings";
/** Pixels outside of the view up to which a heavy explosion is heard, and one that shakes the whole map. */
const FAR = 700;
const EVERYWHERE = 6000;
/** Seconds that what answers may come late when its recording has to be loaded first. */
const LATE = 0.45;
function answer(level: number, gap: number, reach = 220): SingleSpec {
    return { bus: ChannelType.Effect, level, spread: 0.08, gap, reach, major: false, patience: LATE };
}
function front(level: number, gap: number, reach: number): SingleSpec {
    return { bus: ChannelType.Effect, level, spread: 0.05, gap, reach, major: true };
}
/** Moving air and what answers to it, in the mixture of `levels`. The bang itself is a sound of the game and stays in front. */
export const AIR_SINGLE_SPECS: Readonly<Record<keyof typeof SINGLES, SingleSpec>> = {
    airPush: { ...answer(-25, 0.14, 400), patience: undefined },
    airPull: answer(-30, 0.35, 300),
    blastWave: front(-20, 0.7, FAR),
    nukeWave: front(-14, 3, EVERYWHERE),
    nukePull: front(-20, 3, EVERYWHERE),
    paneRattle: answer(-30, 0.35),
    sheetJolt: answer(-28, 0.45),
    crownBlast: answer(-29, 0.4),
    dustFall: answer(-36, 0.6),
    gritOnSheet: answer(-33, 0.7),
    wireHum: answer(-32, 1.2),
    doorSlam: answer(-28, 2.5),
    paperFlutter: answer(-35, 0.9),
    canRoll: answer(-34, 5),
    echoStreet: answer(-28, 0.6, FAR),
    echoHills: answer(-27, 1.3, EVERYWHERE),
    passRush: front(-24, 0.6, 400),
    exhaustHit: front(-21, 0.5, FAR),
    earthRain: answer(-32, 0.3, 260),
    rotorStops: { ...answer(-25, 0.6, 300), spread: 0.03 },
    ropeSlap: answer(-36, 2.5),
};
const around = (level: number): LoopSpec => ({ bus: ChannelType.Ambient, level });
const things = (level: number): LoopSpec => ({ bus: ChannelType.Effect, level });
export const AIR_LOOP_SPECS: Readonly<Record<keyof typeof LOOPS, LoopSpec>> = {
    rushGrass: things(-30),
    rushWater: things(-29),
    rushSnow: things(-31),
    rushGrit: things(-30),
    rushSand: things(-32),
    rushRoof: things(-29),
    rushTrees: things(-29),
    breezeGrass: around(-31),
    driftSand: around(-29),
    woodRoar: around(-24),
    wreckWhistle: around(-31),
    fireDraft: things(-32),
};
