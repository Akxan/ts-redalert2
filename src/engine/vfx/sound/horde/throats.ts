import { BOSS, BRUTE, BURSTER, DOG, RUNNER, SPITTER, type KindName } from "@/game/horde/kinds";
import type { SingleName } from "../levels";
/** What comes out of the throat of one of the dead. */
export interface Throat {
    readonly groan: SingleName;
    /** While he bites. Those without one have a sound of the game for it. */
    readonly snarl?: SingleName;
    /** World units above his feet. */
    readonly height: number;
    /** How much sooner than a usual one he is heard when somebody of a crowd is chosen. */
    readonly weight: number;
    /** Seconds between two steps that shake the land. */
    readonly stride?: number;
}
const MAN: Throat = { groan: "groanMan", snarl: "snarlMan", height: 88, weight: 1 }, THIN: Throat = { ...MAN, groan: "groanThin", snarl: "snarlThin" };
const SOLDIER: Throat = { ...MAN, groan: "groanSoldier" };
const THROATS: Readonly<Record<string, Throat>> = {
    ZCIVA: MAN, ZCIVB: THIN, ZCIVC: MAN, ZCIVD: THIN, ZSOLA: SOLDIER, ZSOLB: SOLDIER,
    [RUNNER]: { ...MAN, groan: "groanRunner", snarl: "snarlRunner", weight: 1.5 },
    [DOG]: { groan: "growlHound", height: 40, weight: 1.5 },
    [SPITTER]: { ...MAN, groan: "groanSpitter", weight: 2 },
    [BURSTER]: { ...MAN, groan: "groanBurster", weight: 4 },
    [BRUTE]: { groan: "groanBrute", height: 125, weight: 5, stride: 0.68 },
    [BOSS]: { groan: "groanBoss", height: 170, weight: 9, stride: 0.95 },
};
export const getThroat = (name: string | undefined): Throat | undefined => name === undefined ? undefined : THROATS[name];
/** What a wave with this kind in it will need. */
export const NEEDED: Readonly<Record<KindName, readonly SingleName[]>> = {
    ZWALK: ["groanMan", "groanThin", "snarlMan", "snarlThin", "biteFlesh", "graveOpen", "gaspRise", "sighSlump", "chokeInfected"],
    ZSOLDIER: ["groanSoldier", "vestClank", "vestBreak"],
    ZDOG: ["growlHound", "barkHound"],
    ZRUN: ["groanRunner", "snarlRunner", "leapRunner", "landRunner"],
    ZSPIT: ["groanSpitter", "spitOut", "spitFly", "acidHit", "acidMetal"],
    ZBURST: ["groanBurster", "burstBody"],
    ZBRUTE: ["groanBrute", "bellowBrute", "stepBrute", "smashGround", "heaveThrow", "heaveLand"],
    ZBOSS: ["groanBoss", "roarBoss", "callBoss", "stepBrute", "smashGround"],
};
