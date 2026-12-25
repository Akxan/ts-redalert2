import type { HordeTrait } from "@/game/horde/HordeTrait";
import { GameSpeed } from "@/game/GameSpeed";
import { WolGameReport, WolGameReportPlayer, WolGameReportResult } from "@/network/WolGameReport";
export interface ScorePlayer {
    readonly name: string;
    readonly country?: {
        readonly name: string;
    };
    readonly color?: string | {
        asHexString(): string;
    };
    readonly score: number;
    readonly isAi?: boolean;
    /** The dead. */
    readonly horde?: Pick<HordeTrait, "tally" | "opts">;
    readonly aiDifficulty?: number;
    readonly isObserver?: boolean;
    readonly defeated?: boolean;
    getUnitsBuilt(): number;
    getUnitsKilled(): number;
    getUnitsLost(): number;
}
/** What the score screen reads from a match that is over. */
export interface ScoreGame {
    readonly id: string;
    readonly gameOpts?: {
        readonly mapName?: string;
        readonly mapTitle?: string;
        readonly gameSpeed?: number;
    };
    readonly rules?: {
        getMultiplayerCountries(): readonly {
            readonly name: string;
            readonly uiName: string;
        }[];
    };
    readonly currentTime: number;
    readonly speed?: {
        readonly value: number;
    };
    readonly alliances: {
        getAllies(player: ScorePlayer): ScorePlayer[];
    };
    readonly stalemateDetectTrait?: {
        isStale(): boolean;
        getCountdownTicks(): number;
    };
    getNonNeutralPlayers(): ScorePlayer[];
}
export interface ScoreRow {
    readonly player: ScorePlayer;
    readonly color: string;
    /** Key of the name of the country. */
    readonly country?: string;
    /** Score, then units and buildings: built, destroyed, lost. */
    readonly values: readonly number[];
    readonly winner: boolean;
    readonly report?: WolGameReportPlayer;
}
export interface ScoreSummary {
    /** Undefined if the match was left early or the player only watched. */
    readonly result: WolGameReportResult | undefined;
    readonly points: number;
    readonly seconds: number;
    readonly rows: readonly ScoreRow[];
    /** The largest value of each column. */
    readonly best: readonly number[];
    /** What there is to tell about the waves of the dead. */
    readonly horde?: ScorePlayer["horde"];
}
/** A paused match crawls at almost zero speed, and leaving it from the menu keeps it that way. */
const PAUSED = 0.01;
function alliedOrSame(game: ScoreGame, a: ScorePlayer, b: ScorePlayer): boolean {
    return a === b || game.alliances.getAllies(a).includes(b);
}
/** Those who are left, provided that they beat somebody and nobody is left against them. */
function findWinners(game: ScoreGame, players: readonly ScorePlayer[]): ScorePlayer[] {
    const standing = players.filter(player => !player.defeated);
    return standing.length < players.length && standing.every(a => standing.every(b => alliedOrSame(game, a, b))) ? standing : [];
}
function decideResult(game: ScoreGame, localPlayer: ScorePlayer | undefined, winners: readonly ScorePlayer[]): WolGameReportResult | undefined {
    const stalemate = game.stalemateDetectTrait;
    if (stalemate?.isStale() && stalemate.getCountdownTicks() === 0) {
        return WolGameReportResult.Draw;
    }
    if (!localPlayer) {
        return undefined;
    }
    const allies = game.alliances.getAllies(localPlayer);
    if (winners.includes(localPlayer) || allies.some(ally => winners.includes(ally))) {
        return WolGameReportResult.Win;
    }
    const isFighting = !localPlayer.defeated || allies.some(ally => !ally.isAi && !ally.defeated);
    return isFighting ? undefined : WolGameReportResult.Loss;
}
/** Playing time in seconds of real time, if the clock always ran at the speed the match ends with. How fast a recording is watched does not change how long the match was. */
function estimateSeconds(game: ScoreGame, isRecording: boolean): number {
    let speed = game.speed?.value ?? 1;
    if (isRecording || speed < PAUSED) {
        speed = game.gameOpts?.gameSpeed !== undefined ? GameSpeed.computeGameSpeed(game.gameOpts.gameSpeed) : 1;
    }
    return game.currentTime / 1000 / speed;
}
/**
 * @param localPlayer Nobody after a recording
 * @param playedSeconds as they were counted during the match, otherwise they are worked out from its speed
 */
export function summarizeScore(game: ScoreGame, localPlayer: ScorePlayer | undefined, report?: WolGameReport, playedSeconds?: number): ScoreSummary {
    const everybody = game.getNonNeutralPlayers()
        .filter(player => !player.isObserver || player.defeated)
        .sort((a, b) => b.score - a.score);
    const winners = findWinners(game, everybody), players = everybody.filter(({ horde }) => !horde);
    const reportOf = (player: ScorePlayer) => report?.players.find(other => other.name.toLowerCase() === player.name.toLowerCase());
    const values = players.map(player => [player.score, player.getUnitsBuilt(), player.getUnitsKilled(), player.getUnitsLost()]);
    const ownReport = localPlayer && reportOf(localPlayer), countries = game.rules?.getMultiplayerCountries();
    return {
        result: ownReport?.resultType ?? decideResult(game, localPlayer, winners),
        points: ownReport?.points ?? 0,
        seconds: Math.floor(playedSeconds ?? estimateSeconds(game, !localPlayer)),
        rows: players.map((player, i) => ({
            player,
            color: (typeof player.color === "string" ? player.color : player.color?.asHexString()) ?? "#fff",
            country: countries?.find(({ name }) => name === player.country?.name)?.uiName,
            values: values[i],
            winner: winners.includes(player),
            report: reportOf(player),
        })),
        horde: everybody.find(({ horde }) => horde)?.horde,
        best: [0, 1, 2, 3].map(column => Math.max(0, ...values.map(row => row[column]))),
    };
}
