import { ChannelType } from "@/engine/sound/ChannelType";
import { HIT_LOOP_SPECS, HIT_SPECS } from "./hits/hitLevels";
import { AIR_LOOP_SPECS, AIR_SINGLE_SPECS } from "./air/airLevels";
import { HORDE_LOOP_SPECS, HORDE_SPECS } from "./horde/hordeLevels";
import { LOOPS, SINGLES, type Take } from "./library";
import { ROCK_SPECS } from "./rock/rockLevels";
import type { Bus } from "./SoundDesk";
export type LoopName = keyof typeof LOOPS;
export type SingleName = keyof typeof SINGLES;
/**
 * The mixture. All levels are loudness in dB, measured as in `recordings`, for something in the middle of the view.
 * The guns, explosions and voices of the game are expected around -15 and must stay in front. With the default
 * volumes the ambient channel comes out 8 dB below the one of the effects.
 */
export interface SingleSpec {
    bus: Bus;
    level: number;
    /** Share by which the pitch varies. */
    spread: number;
    /** Seconds until the next one of the kind may start. */
    gap: number;
    /** How far outside of the view it can be heard, in pixels. */
    reach: number;
    /** Rare and important: does not give way to others and is worth waiting for. */
    major: boolean;
    /** Seconds it may come late, the usual ones if missing. */
    patience?: number;
}
function small(level: number, gap: number, spread = 0.08): SingleSpec {
    return { bus: ChannelType.Effect, level, spread, gap, reach: 160, major: false };
}
function big(level: number, gap: number, spread = 0.08): SingleSpec {
    return { bus: ChannelType.Effect, level, spread, gap, reach: 500, major: true };
}
function sky(level: number, gap: number): SingleSpec {
    return { bus: ChannelType.Ambient, level, spread: 0.06, gap, reach: 700, major: true };
}
function bank(level: number, gap: number): SingleSpec {
    return { bus: ChannelType.Ambient, level, spread: 0.1, gap, reach: 120, major: false };
}
function step(level: number): SingleSpec {
    return { bus: ChannelType.Effect, level, spread: 0.07, gap: 0.04, reach: 60, major: false };
}
export const SINGLE_SPECS: Readonly<Record<SingleName, SingleSpec>> = {
    thunderNear: sky(-10, 1.5),
    thunderMid: sky(-16, 2),
    thunderFar: sky(-20, 3),
    gustSoft: sky(-27, 4),
    gustStrong: sky(-21, 4),
    stepEarth: step(-33),
    stepGrass: step(-34),
    stepSand: step(-34),
    stepPaved: step(-32),
    stepRock: step(-32),
    stepMud: step(-31),
    stepPuddle: step(-29),
    stepWater: step(-29),
    stepSnow: step(-31),
    stepSlush: step(-31),
    stepBlood: step(-33),
    stepWood: step(-32),
    stepMetal: step(-32),
    pawSoft: step(-38),
    pawHard: step(-37),
    pawWater: step(-34),
    pawSnow: step(-36),
    pawMud: step(-36),
    mechHard: step(-25),
    mechSoft: step(-26),
    mechWater: step(-25),
    mechSnow: step(-26),
    splashWheel: small(-26, 0.35),
    splashTrack: small(-24, 0.45),
    squelch: small(-31, 0.5),
    trackSqueal: small(-33, 1.4),
    stoneSmall: small(-30, 0.09),
    stoneBig: small(-24, 0.18),
    gravelSpill: small(-28, 0.7),
    metalPlate: small(-28, 0.14),
    metalPipe: small(-29, 0.16),
    metalHeavy: small(-22, 0.35),
    metalSoft: small(-28, 0.14),
    woodPlank: small(-29, 0.12),
    woodBreak: small(-27, 0.25),
    glassShards: small(-31, 0.2),
    glassWindow: small(-28, 0.5),
    flesh: small(-30, 0.18),
    bulletLight: small(-29, 0.09),
    bulletHard: small(-26, 0.11),
    bulletPierce: small(-25, 0.2),
    bodyBlow: small(-27, 0.2),
    bodyTear: small(-28, 0.3),
    helmetRing: small(-26, 0.12, 0.05),
    helmetDrop: small(-30, 0.25, 0.1),
    hatDrop: small(-38, 0.3),
    gearRattle: small(-34, 0.2),
    clothRustle: small(-37, 0.3),
    fallSoft: small(-29, 0.14),
    fallHard: small(-28, 0.14),
    fallWet: small(-28, 0.2),
    breathOut: small(-35, 0.6),
    rifleDrop: small(-31, 0.2),
    patOut: small(-34, 0.6),
    whipCrack: small(-29, 0.12, 0.15),
    bodyArc: small(-29, 0.3),
    kickStone: small(-35, 0.12),
    kickMetal: small(-35, 0.15),
    kickWood: small(-35, 0.15),
    scrapeStone: small(-34, 0.4),
    scrapeMetal: small(-34, 0.4),
    brassOnStone: small(-37, 0.18),
    brassOnSoil: small(-39, 0.22),
    magazineClick: small(-34, 0.22),
    breechClack: small(-29, 0.3),
    drip: small(-39, 0.4),
    plop: small(-33, 0.12),
    splashSmall: small(-30, 0.12),
    splashBig: small(-24, 0.25),
    splashHuge: big(-20, 0.5),
    bubbles: small(-33, 0.8),
    ignite: small(-25, 0.5),
    hiss: small(-31, 0.4),
    ember: small(-38, 0.15),
    treeCrack: small(-24, 0.4),
    treeFall: small(-23, 0.5),
    branch: small(-30, 0.3),
    leaves: small(-33, 0.4),
    acidFizz: small(-32, 0.35),
    acidErupt: big(-23, 0.8, 0.05),
    snowSlide: small(-31, 0.6),
    sandPuff: small(-33, 0.14),
    snowPuff: small(-33, 0.14),
    rumble: big(-24, 0.6),
    rumbleHuge: big(-18, 3),
    gustGale: sky(-19, 4),
    clothFlap: small(-30, 1.6),
    sheetRattle: small(-28, 1.2),
    shutterBang: small(-27, 2.5),
    treeCreak: small(-32, 1.5),
    boughBreak: small(-25, 3),
    leafSwirl: small(-33, 1),
    hailOnArmour: small(-27, 0.25),
    hailOnSheet: small(-28, 0.3),
    hailOnGlass: small(-31, 0.5),
    hailOnStone: small(-31, 0.2),
    hailOnGrass: small(-35, 0.25),
    hailOnWater: small(-31, 0.25),
    iceStep: step(-31),
    iceCrack: small(-27, 0.5),
    iceGroan: small(-34, 5),
    icicleSnap: small(-34, 0.5),
    icicleShatter: small(-31, 0.4),
    stepFrost: step(-31),
    frostCrack: sky(-35, 8),
    tinTick: small(-39, 1.5),
    hotDrop: small(-34, 0.25),
    lapBank: bank(-27, 0.5),
    lapSand: bank(-28, 0.8),
    lapWind: bank(-23, 0.6),
    frogCall: bank(-29, 4),
    ironRise: big(-19, 0.8),
    ironSlam: big(-14, 0.5, 0.04),
    coilShot: big(-15, 1, 0.04),
    coilArc: small(-30, 0.3),
    ironRicochet: small(-22, 0.09, 0.14),
    ironCrack: big(-20, 0.25),
    ironFail: big(-24, 2),
    ironFreeze: small(-25, 0.12),
    statueFall: small(-21, 0.15),
    statueBreak: small(-22, 0.12),
    riftOpen: big(-20, 0.4),
    riftClap: big(-13, 0.3, 0.05),
    riftBurst: big(-15, 0.3, 0.05),
    timeJump: big(-20, 0.12),
    timeLand: big(-21, 0.12),
    timeErase: big(-21, 0.2),
    cubeTick: small(-34, 0.05, 0.16),
    arcSnap: small(-32, 0.12, 0.14),
    skyCrack: big(-13, 0.12, 0.07),
    steamBurst: small(-24, 0.4),
    machineFire: big(-17, 1, 0.04),
    stormThrow: big(-16, 1, 0.04),
    mirageShift: small(-27, 0.15),
    mindTake: big(-22, 0.4),
    mindBreak: small(-25, 0.3),
    sensePulse: small(-29, 1.2),
    grind: small(-26, 0.3, 0.12),
    chuteOpen: small(-23, 0.15, 0.1),
    chuteFall: small(-31, 0.3, 0.1),
    tentacleSlap: big(-22, 0.2, 0.1),
    ...ROCK_SPECS,
    voltPlunge: { ...small(-18, 0.1), reach: 320 },
    voltDip: { ...small(-21, 0.1), reach: 240 },
    voltStroke: { ...big(-15, 0.8), patience: 0.12 },
    voltRun: small(-23, 0.05),
    voltDash: small(-25, 0.02),
    voltHull: small(-24, 0.08),
    voltHum: small(-25, 0.5),
    voltSteam: small(-27, 0.4),
    voltTick: small(-33, 0.15),
    voltDrip: small(-33, 0.4),
    voltSnap: { ...small(-19, 0.08), reach: 240 },
    voltHop: small(-25, 0.02),
    voltSizzle: small(-28, 0.3),
    voltPatter: small(-32, 0.3),
    voltCoil: small(-31, 0.25),
    stepGravel: step(-31),
    stoneCrunch: small(-31, 0.14),
    oreFall: small(-28, 0.25),
    oreCrack: small(-36, 1.5),
    gemClink: small(-34, 0.13),
    ...HIT_SPECS,
    ...AIR_SINGLE_SPECS,
    ...HORDE_SPECS,
};
export interface LoopSpec {
    bus: Bus;
    level: number;
}
const around = (level: number): LoopSpec => ({ bus: ChannelType.Ambient, level });
const things = (level: number): LoopSpec => ({ bus: ChannelType.Effect, level });
export const LOOP_SPECS: Readonly<Record<LoopName, LoopSpec>> = {
    rainSoft: around(-29),
    rainSteady: around(-24),
    rainStorm: around(-19),
    rainPuddles: around(-28),
    rainRoof: around(-27),
    dripping: around(-33),
    windSoft: around(-33),
    windStrong: around(-24),
    windHowl: around(-28),
    windTrees: around(-27),
    windSnow: around(-28),
    sandStorm: around(-23),
    birdsDay: around(-32),
    crickets: around(-35),
    frogs: around(-34),
    river: around(-30),
    shore: around(-28),
    openSea: around(-28),
    fireSmall: things(-35),
    fireBig: things(-32),
    fireTrees: things(-32),
    tracksEarth: things(-30),
    tracksPaved: things(-29),
    tracksSnow: things(-30),
    tracksMud: things(-29),
    tracksWater: things(-28),
    wheelsEarth: things(-33),
    wheelsPaved: things(-34),
    wheelsWet: things(-31),
    wheelsSnow: things(-32),
    wheelsMud: things(-31),
    wheelsWater: things(-29),
    hoverWater: things(-31),
    hoverGround: things(-33),
    hullWater: things(-30),
    windGale: around(-20),
    windWires: around(-31),
    snowDrift: around(-25),
    deepWaves: around(-25),
    hailThin: around(-28),
    hailDense: around(-20),
    hailRoad: around(-25),
    hailRoof: around(-25),
    hailWater: around(-27),
    iceRain: around(-29),
    coldNight: around(-39),
    heatAir: around(-36),
    birdsRain: around(-29),
    whirlRoar: around(-18),
    whirlFar: around(-22),
    whirlDebris: around(-26),
    rollIce: things(-29),
    geigerSlow: things(-37),
    geigerFast: things(-31),
    geigerWild: things(-28),
    radiationHum: around(-27),
    radiationBrew: around(-29),
    coilHum: things(-32),
    coilCharge: things(-29),
    ironDrone: things(-33),
    chronoHum: things(-33),
    riftField: things(-22),
    timeRay: things(-28),
    stormCell: around(-20),
    stormBrew: things(-32),
    weldArc: things(-34),
    mindHold: things(-34),
    gapDrone: things(-35),
    tracksGravel: things(-29),
    wheelsGravel: things(-32),
    oreDig: things(-28),
    orePour: things(-29),
    ...HIT_LOOP_SPECS,
    ...AIR_LOOP_SPECS,
    ...HORDE_LOOP_SPECS,
};
/** The recordings that one part of the game plays, and their place in the mixture. */
export interface SoundBook<Single extends string, Loop extends string> {
    readonly singles: Readonly<Record<Single, readonly Take[]>>;
    readonly singleSpecs: Readonly<Record<Single, SingleSpec>>;
    readonly loops: Readonly<Record<Loop, Take>>;
    readonly loopSpecs: Readonly<Record<Loop, LoopSpec>>;
}
export const MATCH_BOOK: SoundBook<SingleName, LoopName> = { singles: SINGLES, singleSpecs: SINGLE_SPECS, loops: LOOPS, loopSpecs: LOOP_SPECS };
/** Loudness in dB as a factor. */
export function toFactor(decibels: number): number {
    return Math.pow(10, decibels / 20);
}
