import { describe, expect, test } from 'bun:test';
import { COUNT_STEPS, countShare, countSteps, summarizeScore, type ScoreGame, type ScorePlayer } from '@/gui/screen/mainMenu/score/scoreSummary';
import { type WolGameReport, WolGameReportResult } from '@/network/WolGameReport';

function player(name: string, score: number, options: Partial<ScorePlayer> = {}, kills = 0, losses = 0): ScorePlayer {
    return { name, score, color: '#ff0000', getUnitsKilled: () => kills, getUnitsLost: () => losses, ...options };
}

function match(players: ScorePlayer[], options: Partial<ScoreGame> = {}, teams: ScorePlayer[][] = []): ScoreGame {
    return {
        id: 'game',
        currentTime: 600000,
        speed: { value: 2 },
        gameOpts: { mapTitle: 'Map', gameSpeed: 4 },
        alliances: { getAllies: who => teams.find(team => team.includes(who))?.filter(other => other !== who) ?? [] },
        getNonNeutralPlayers: () => players,
        ...options,
    };
}

describe('result', () => {
    test('win: the enemy is beaten', () => {
        const me = player('Me', 10);
        const { result, rows } = summarizeScore(match([me, player('Foe', 20, { isAi: true, defeated: true })]), me);
        expect(result).toBe(WolGameReportResult.Win);
        expect(rows.map(row => [row.player.name, row.winner])).toEqual([['Foe', false], ['Me', true]]);
    });

    test('win: allies share it, also those who fell', () => {
        const me = player('Me', 10);
        const friend = player('Friend', 5);
        const fallen = player('Fallen', 7, { defeated: true, isObserver: true });
        const foe = player('Foe', 1, { defeated: true });
        const game = match([me, friend, fallen, foe], {}, [[me, friend, fallen]]);
        expect(summarizeScore(game, me).result).toBe(WolGameReportResult.Win);
        expect(summarizeScore(game, me).rows.filter(row => row.winner).map(row => row.player.name)).toEqual(['Me', 'Friend']);
        expect(summarizeScore(game, fallen).result).toBeUndefined();
    });

    test('loss: nobody wins as long as enemies are left who fight each other', () => {
        const me = player('Me', 10, { defeated: true });
        const { result, rows } = summarizeScore(match([me, player('A', 3, { isAi: true }), player('B', 4, { isAi: true })]), me);
        expect(result).toBe(WolGameReportResult.Loss);
        expect(rows.some(row => row.winner)).toBe(false);
    });

    test('no victory for leaving a match early or for a sandbox without enemies', () => {
        const me = player('Me', 10);
        expect(summarizeScore(match([me, player('Foe', 3, { isAi: true })]), me).result).toBeUndefined();
        expect(summarizeScore(match([me]), me).result).toBeUndefined();
    });

    test('draw when nobody moves any more', () => {
        const me = player('Me', 10, { defeated: true });
        const stalemateDetectTrait = { isStale: () => true, getCountdownTicks: () => 0 };
        expect(summarizeScore(match([me, player('Foe', 3, { defeated: true })], { stalemateDetectTrait }), me).result).toBe(WolGameReportResult.Draw);
    });

    test('the report of the server has the last word', () => {
        const me = player('Me', 10, { defeated: true });
        const report = { gameId: 'game', duration: 1, players: [{ name: 'ME', resultType: WolGameReportResult.Win, points: 12, rank: 3 }] } as WolGameReport;
        const summary = summarizeScore(match([me, player('Foe', 3)]), me, report);
        expect(summary.result).toBe(WolGameReportResult.Win);
        expect(summary.points).toBe(12);
        expect(summary.rows.map(row => row.report?.rank)).toEqual([3, undefined]);
    });
});

describe('table', () => {
    test('sorts by score and leaves out those who only watched', () => {
        const me = player('Me', 10);
        const { rows } = summarizeScore(match([me, player('Viewer', 0, { isObserver: true }), player('Foe', 90, { defeated: true, isObserver: true })]), me);
        expect(rows.map(row => row.player.name)).toEqual(['Foe', 'Me']);
    });

    test('bars are shares of the best value in their column', () => {
        const me = player('Me', 50, {}, 10, 0);
        const { rows } = summarizeScore(match([me, player('Foe', 100, {}, 5, 0)]), me);
        expect(rows.map(row => row.values)).toEqual([[100, 5, 0], [50, 10, 0]]);
        expect(rows.map(row => row.shares)).toEqual([[1, 0.5, 0], [0.5, 1, 0]]);
    });

    test('colours may be texts, objects or missing', () => {
        const players = [player('A', 3), player('B', 2, { color: { asHexString: () => '#00ff00' } }), player('C', 1, { color: undefined })];
        expect(summarizeScore(match(players), players[0]).rows.map(row => row.color)).toEqual(['#ff0000', '#00ff00', '#fff']);
    });

    test('time follows the speed of the match, not the pause it was left from', () => {
        const me = player('Me', 10);
        expect(summarizeScore(match([me]), me).seconds).toBe(300);
        expect(summarizeScore(match([me], { speed: { value: Number.EPSILON } }), me).seconds).toBe(300);
        expect(summarizeScore(match([me], { speed: undefined }), me).seconds).toBe(600);
        expect(summarizeScore(match([me]), me, undefined, 754.6).seconds).toBe(754);
    });
});

describe('count-up', () => {
    test('begins with nothing, begins at the last place and ends with everything', () => {
        for (const rows of [1, 2, 8]) {
            const end = countSteps(rows);
            for (let row = 0; row < rows; row++) {
                expect(countShare(0, row, rows)).toBe(0);
                expect(countShare(end, row, rows)).toBe(1);
            }
        }
        expect(countShare(2, 7, 8)).toBeGreaterThan(0);
        expect(countShare(2, 0, 8)).toBe(0);
    });

    test('never runs backwards', () => {
        for (let step = 1; step <= COUNT_STEPS; step++) {
            expect(countShare(step, 0, 1)).toBeGreaterThan(countShare(step - 1, 0, 1));
        }
    });
});
