import { ChannelType } from "@/engine/sound/ChannelType";
import { LOOP_SPECS as MATCH_LOOP_SPECS, SINGLE_SPECS as MATCH_SPECS, type LoopSpec, type SingleSpec, type SoundBook } from "@/engine/vfx/sound/levels";
import { LOOPS as MATCH_LOOPS, SINGLES as MATCH_SINGLES } from "@/engine/vfx/sound/recordings";
import { LOOPS, SINGLES } from "./recordings";
/** Weather, water and falling pieces sound as in a match. */
const { thunderNear, thunderMid, thunderFar, gustSoft, gustStrong, trackSqueal, metalPlate, metalPipe, metalHeavy, gravelSpill } = MATCH_SINGLES;
const SHARED_SINGLES = { thunderNear, thunderMid, thunderFar, gustSoft, gustStrong, trackSqueal, metalPlate, metalPipe, metalHeavy, gravelSpill };
const { rainSoft, rainSteady, rainStorm, rainRoof, windSoft, windStrong, windSnow, sandStorm, river, crickets, fireSmall, fireBig } = MATCH_LOOPS;
const SHARED_LOOPS = { rainSoft, rainSteady, rainStorm, rainRoof, windSoft, windStrong, windSnow, sandStorm, river, crickets, fireSmall, fireBig };
export type SceneSingle = keyof typeof SINGLES | keyof typeof SHARED_SINGLES;
export type SceneLoop = keyof typeof LOOPS | keyof typeof SHARED_LOOPS;
/** Seconds after which a sound no longer belongs to its picture. */
const PATIENCE = 0.25;
/**
 * The mixture. Levels are loudness in dB on the scale of `recordings`, for something right in front of the viewer; `hearing`
 * takes away what distance takes. Music is expected around -16. With the default volumes it loses 7 dB, the ambient channel
 * too, and the effects lose 3: of the 6 dB of their volume their compressor gives back half. So the music stays in front of
 * everything but the nearest blows.
 */
function single(level: number, gap: number, major = false, spread = 0.05): SingleSpec {
    return { bus: ChannelType.Effect, level, spread, gap, reach: 0, major, patience: PATIENCE };
}
function sky(level: number, gap: number): SingleSpec {
    return { bus: ChannelType.Ambient, level, spread: 0.06, gap, reach: 0, major: true };
}
const around = (level: number): LoopSpec => ({ bus: ChannelType.Ambient, level });
const things = (level: number): LoopSpec => ({ bus: ChannelType.Effect, level });
const singleSpecs: Readonly<Record<SceneSingle, SingleSpec>> = {
    howitzerNear: single(-16, 0.15, true),
    tankGunNear: single(-18, 0.1, true),
    tankGunMid: single(-27, 0.5),
    gunFar: single(-26, 0.08, false, 0.1),
    machineGun: single(-29, 0.8),
    rifle: single(-33, 0.9),
    rifleFar: single(-36, 1.3, false, 0.1),
    flakGun: single(-29, 0.3),
    flakBurst: single(-26, 0.2, false, 0.1),
    rocketSalvo: single(-21, 1, true),
    rocket: single(-24, 0.2),
    incoming: single(-25, 0.8),
    ricochet: single(-36, 1.4, false, 0.12),
    blastNear: single(-15, 0.2, true),
    blastMid: single(-24, 0.4),
    blastFar: single(-24, 0.2, false, 0.1),
    burstNear: single(-19, 0.25),
    burstMid: single(-27, 0.6),
    wreckNear: single(-15, 0.5, true),
    rubble: single(-29, 1.6),
    coilCharge: single(-28, 0.5),
    coilStrike: single(-21, 0.3, true),
    beamCharge: single(-30, 0.5),
    beamStrike: single(-22, 0.3, true),
    gunshipFalls: single(-22, 1, true),
    jet: single(-22, 2, true),
    crow: single(-35, 1.5),
    crowsFlee: single(-31, 3),
    thunderNear: sky(-13, 1.5),
    thunderMid: sky(-18, 2),
    thunderFar: sky(-21, 3),
    gustSoft: sky(-31, 4),
    gustStrong: sky(-28, 4),
    trackSqueal: { ...MATCH_SPECS.trackSqueal, gap: 2.5 },
    metalPlate: single(-34, 0.3),
    metalPipe: single(-35, 0.3),
    metalHeavy: single(-30, 0.5),
    gravelSpill: single(-32, 1.6),
};
const loopSpecs: Readonly<Record<SceneLoop, LoopSpec>> = {
    tankDrives: things(-34),
    tankDrivesToo: things(-34),
    tankIdles: things(-40),
    truckDrives: things(-35),
    gunship: things(-32),
    propellers: things(-35),
    airship: things(-36),
    front: around(-33),
    searchlight: around(-41),
    rainSoft: around(-32),
    rainSteady: around(-29),
    rainStorm: around(-26),
    rainRoof: around(-34),
    windSoft: around(-36),
    windStrong: around(-30),
    windSnow: around(-32),
    sandStorm: around(-28),
    river: around(-35),
    crickets: MATCH_LOOP_SPECS.crickets,
    fireSmall: things(-39),
    fireBig: things(-35),
};
export type SceneBook = SoundBook<SceneSingle, SceneLoop>;
export const SCENE_BOOK: SceneBook = {
    singles: { ...SINGLES, ...SHARED_SINGLES }, singleSpecs, loops: { ...LOOPS, ...SHARED_LOOPS }, loopSpecs,
};
