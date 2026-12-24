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
    readonly aiDifficulty?: number;
    readonly isObserver?: boolean;
    readonly defeated?: boolean;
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
    /** Score, units destroyed, units lost. */
    readonly values: readonly number[];
    /** The same three as a share of the best value in the column. */
    readonly shares: readonly number[];
    readonly winner: boolean;
    readonly report?: WolGameReportPlayer;
}
export interface ScoreSummary {
    /** Undefined if the match was left early or the player only watched. */
    readonly result: WolGameReportResult | undefined;
    readonly points: number;
    readonly seconds: number;
    readonly rows: readonly ScoreRow[];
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
function decideResult(game: ScoreGame, localPlayer: ScorePlayer, winners: readonly ScorePlayer[]): WolGameReportResult | undefined {
    const stalemate = game.stalemateDetectTrait;
    if (stalemate?.isStale() && stalemate.getCountdownTicks() === 0) {
        return WolGameReportResult.Draw;
    }
    if (localPlayer.defeated) {
        const fighting = game.alliances.getAllies(localPlayer).some(ally => !ally.isAi && !ally.defeated);
        return fighting ? undefined : WolGameReportResult.Loss;
    }
    return winners.includes(localPlayer) ? WolGameReportResult.Win : undefined;
}
/** Playing time in seconds of real time, if the clock always ran at the speed the match ends with. */
function estimateSeconds(game: ScoreGame): number {
    let speed = game.speed?.value ?? 1;
    if (speed < PAUSED) {
        speed = game.gameOpts?.gameSpeed !== undefined ? GameSpeed.computeGameSpeed(game.gameOpts.gameSpeed) : 1;
    }
    return game.currentTime / 1000 / speed;
}
/** @param playedSeconds as they were counted during the match, otherwise they are worked out from its speed */
export function summarizeScore(game: ScoreGame, localPlayer: ScorePlayer, report?: WolGameReport, playedSeconds?: number): ScoreSummary {
    const players = game.getNonNeutralPlayers()
        .filter(player => !player.isObserver || player.defeated)
        .sort((a, b) => b.score - a.score);
    const winners = findWinners(game, players);
    const reportOf = (player: ScorePlayer) => report?.players.find(other => other.name.toLowerCase() === player.name.toLowerCase());
    const values = players.map(player => [player.score, player.getUnitsKilled(), player.getUnitsLost()]);
    const best = [0, 1, 2].map(column => Math.max(...values.map(row => row[column])));
    const ownReport = reportOf(localPlayer);
    return {
        result: ownReport?.resultType ?? decideResult(game, localPlayer, winners),
        points: ownReport?.points ?? 0,
        seconds: Math.floor(playedSeconds ?? estimateSeconds(game)),
        rows: players.map((player, i) => ({
            player,
            color: (typeof player.color === "string" ? player.color : player.color?.asHexString()) ?? "#fff",
            values: values[i],
            shares: values[i].map((value, column) => best[column] > 0 ? value / best[column] : 0),
            winner: winners.includes(player),
            report: reportOf(player),
        })),
    };
}
/** Count-up: every row takes this many steps, and the rows start one after the other from the last place up. */
export const COUNT_STEPS = 12;
const ROW_DELAY = 3;
export function countSteps(rows: number): number {
    return COUNT_STEPS + Math.max(0, rows - 1) * ROW_DELAY;
}
/** Share of its values that a row shows after a number of steps, 0 to 1. Fast first, then slower. */
export function countShare(step: number, row: number, rows: number): number {
    const t = Math.min(1, Math.max(0, (step - (rows - 1 - row) * ROW_DELAY) / COUNT_STEPS));
    return 1 - (1 - t) * (1 - t);
}
