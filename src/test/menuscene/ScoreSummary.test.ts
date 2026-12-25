import { describe, expect, test } from 'bun:test';
import { summarizeScore, type ScoreGame, type ScorePlayer } from '@/gui/screen/mainMenu/score/scoreSummary';
import { type WolGameReport, WolGameReportResult } from '@/network/WolGameReport';

function player(name: string, score: number, options: Partial<ScorePlayer> = {}, kills = 0, losses = 0, built = 0): ScorePlayer {
    return { name, score, color: '#ff0000', getUnitsBuilt: () => built, getUnitsKilled: () => kills, getUnitsLost: () => losses, ...options };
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
        expect(summarizeScore(game, fallen).result).toBe(WolGameReportResult.Win);
    });

    test('nothing is decided for somebody who fell while his ally goes on fighting', () => {
        const fallen = player('Fallen', 7, { defeated: true, isObserver: true });
        const friend = player('Friend', 5);
        expect(summarizeScore(match([fallen, friend, player('Foe', 1)], {}, [[fallen, friend]]), fallen).result).toBeUndefined();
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

    test('a recording has no own player: it only tells who has won', () => {
        const summary = summarizeScore(match([player('A', 10), player('B', 3, { defeated: true })]), undefined);
        expect(summary.result).toBeUndefined();
        expect(summary.points).toBe(0);
        expect(summary.rows.map(row => row.winner)).toEqual([true, false]);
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

    test('knows the best value of every column', () => {
        const me = player('Me', 50, {}, 10, 0, 31);
        const { rows, best } = summarizeScore(match([me, player('Foe', 100, {}, 5, 0, 12)]), me);
        expect(rows.map(row => row.values)).toEqual([[100, 12, 5, 0], [50, 31, 10, 0]]);
        expect(best).toEqual([100, 31, 10, 0]);
        expect(summarizeScore(match([]), undefined).best).toEqual([0, 0, 0, 0]);
    });

    test('knows the names of the countries from the rules', () => {
        const players = [player('A', 3, { country: { name: 'French' } }), player('B', 2, { country: { name: 'Martians' } }), player('C', 1)];
        const rules = { getMultiplayerCountries: () => [{ name: 'French', uiName: 'Name:French' }] };
        expect(summarizeScore(match(players, { rules }), players[0]).rows.map(row => row.country)).toEqual(['Name:French', undefined, undefined]);
        expect(summarizeScore(match(players), players[0]).rows[0].country).toBeUndefined();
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
        // A recording that was watched sixteen times as fast.
        expect(summarizeScore(match([me], { speed: { value: 32 } }), undefined).seconds).toBe(300);
    });
});
