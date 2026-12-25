import type { ZombieOpts } from '../horde/zombieOpts';
import type { WeatherMode } from '../weather/WeatherMode';
export function isHumanPlayerInfo(info: any): boolean {
    return "name" in info;
}
export enum AiDifficulty {
    Brutal = 0,
    Medium = 1,
    Easy = 2,
    MediumSea = 3,
    Normal = 4,
    Custom = 5,
    /** Levels of `CommanderBot`. The older ones stay as they are for recordings. */
    Beginner = 6,
    Regular = 7,
    Hard = 8
}
export interface HumanPlayerInfo {
    name: string;
    countryId: number;
    colorId: number;
    startPos: number;
    teamId: number;
}
export interface AiPlayerInfo {
    difficulty: AiDifficulty;
    customBotId?: string;
    countryId: number;
    colorId: number;
    startPos: number;
    teamId: number;
}
export interface GameOpts {
    gameMode: number;
    gameSpeed: number;
    credits: number;
    unitCount: number;
    shortGame: boolean;
    superWeapons: boolean;
    buildOffAlly: boolean;
    mcvRepacks: boolean;
    cratesAppear: boolean;
    hostTeams?: boolean;
    destroyableBridges: boolean;
    multiEngineer: boolean;
    instantCapture?: boolean;
    delayedOils?: boolean;
    noDogEngiKills: boolean;
    /** v0.85 option: apply the official balance rules mixin. */
    balanceChanges?: boolean;
    /** Trees catch fire and burn down. The original game cannot do that, so matches recorded without this option play without it. */
    burningTrees?: boolean;
    /** Only in recordings of matches in which neither rain nor wind had to do with burning trees. */
    calmFires?: boolean;
    /** Only in recordings of matches in which power plants gave full power however damaged they were, and time held no building back. */
    steadyPower?: boolean;
    /** Only in recordings of matches in which bridges took the damage of the original game and did not tear down what is beside a gap. */
    firmBridges?: boolean;
    /** Explosions break cliffs and rocks down for good. Not in the original game either, the same goes for its matches. */
    breakableTerrain?: boolean;
    /** Electric shots and lightning run on through water and wet ground. Not in the original game either, the same goes for its matches. */
    conduction?: boolean;
    /** The weather of the match, the same for everybody. Without it every display makes its own, and no puddle carries electric current. */
    weather?: WeatherMode;
    /** All players together against the dead, who come in waves. */
    zombies?: ZombieOpts;
    mapName: string;
    mapTitle: string;
    mapDigest: string;
    mapSizeBytes: number;
    maxSlots: number;
    mapOfficial: boolean;
    humanPlayers: HumanPlayerInfo[];
    aiPlayers: (AiPlayerInfo | undefined)[];
    unknown?: string;
}
