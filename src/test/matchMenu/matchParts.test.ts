import { describe, expect, test } from 'bun:test';
import { AllianceStatus } from '@/game/Alliances';
import { personOf, readCommand, TO_ALL, TO_TEAM, toLines, toPlayer } from '@/gui/screen/game/gameMenu/chatLines';
import { describePlayers, type DiploGame, type DiploPlayer } from '@/gui/screen/game/gameMenu/diploRows';
import { minuteTicks, rulerMinutes } from '@/gui/screen/game/gameMenu/minuteMarks';
import { PlayerState } from '@/network/online/matchMessages';
const strings = { get: (key: string, ...args: unknown[]) => [key, ...args].join(' ') };
describe('what is said in a match', () => {
    test('commands whisper to one person or answer the last one', () => {
        expect(readCommand('hello /w you')).toBeUndefined();
        expect(readCommand('/w Tanya come here')).toEqual({ whisper: 'Tanya', text: 'come here' });
        expect(readCommand('/MSG 北极熊 你好')).toEqual({ whisper: '北极熊', text: '你好' });
        expect(readCommand('/page Tanya')).toEqual({ whisper: 'Tanya', text: '' });
        expect(readCommand('/r on my way', 'Boris')).toEqual({ whisper: 'Boris', text: 'on my way' });
        expect(readCommand('/reply on my way')).toEqual({ whisper: undefined, text: 'on my way' });
        expect(readCommand('/restart')).toBeUndefined();
    });
    test('lines know their colour, their kind, and to whom an own whisper went', () => {
        const time = new Date(2026, 5, 14, 9, 5), lines = toLines([
            { from: 'Me', to: TO_ALL, text: 'a', time },
            { from: 'Boris', to: TO_TEAM, text: 'b', time },
            { from: 'Me', to: toPlayer('Boris'), text: 'c', time },
            { from: 'Boris', to: toPlayer('Me'), text: 'd', time },
            { from: 'Host', to: TO_ALL, text: 'e', time, operator: true },
            { text: 'f' },
        ], 'Me', new Map([['Me', '#00f'], ['Boris', '#f00']]), strings);
        expect(lines.map(({ from, colour, kind }) => [from, colour, kind])).toEqual([
            ['Me', '#00f', 'all'], ['Boris', '#f00', 'team'], ['TS:MatchWhisperTo Boris', '#00f', 'whisper'], ['Boris', '#f00', 'whisper'], ['Host', undefined, 'operator'], [undefined, undefined, 'all'],
        ]);
        expect(lines[0].time).toBe('09:05');
        expect(lines[5].time).toBeUndefined();
        expect([personOf('Boris', ['Boris'], strings), personOf('TS:MatchWhisperTo Boris', ['Boris'], strings), personOf('Me', ['Boris'], strings)]).toEqual(['Boris', 'Boris', undefined]);
    });
});
describe('the time on the ruler of a match', () => {
    test('has always something ahead, and never too many marks', () => {
        for (let seconds = 0; seconds < 6 * 3600; seconds += 97) {
            const minutes = rulerMinutes(seconds);
            expect(seconds / 60).toBeLessThan(minutes);
            expect(minuteTicks(minutes, 1000).length).toBeLessThanOrEqual(48);
        }
        expect([rulerMinutes(0), rulerMinutes(754), rulerMinutes(3500)]).toEqual([10, 20, 90]);
        expect(minuteTicks(10, 100).filter(({ label }) => label)).toEqual([{ x: 0, label: '00:00' }, { x: 50, label: '05:00' }]);
    });
});
describe('the players of a match', () => {
    const player = (name: string, change: Partial<DiploPlayer> = {}): DiploPlayer => ({
        name, color: { asHexString: () => '#123456' }, country: { name: 'Americans' }, isAi: false, defeated: false, getUnitsKilled: () => 3, isCombatant() { return !this.defeated && !this.isObserver; }, ...change,
    });
    const me = player('Me'), friend = player('Friend'), asker = player('Asker'), asked = player('Asked'), bot = player('AI', { isAi: true, aiDifficulty: 99 }), beaten = player('Beaten', { defeated: true }), guest = player('Guest', { isObserver: true, country: undefined });
    const pairs = [[me, friend, AllianceStatus.Formed], [asker, me, AllianceStatus.Requested], [me, asked, AllianceStatus.Requested]] as const;
    let canForm = true, allyChangeAllowed = true;
    const game = {
        gameOpts: {}, rules: { mpDialogSettings: { alliesAllowed: true, get allyChangeAllowed() { return allyChangeAllowed; } }, getMultiplayerCountries: () => [{ name: 'Americans', uiName: 'Name:Americans' }] },
        alliances: { filterByPlayer: () => pairs.map(([first, second, status]) => ({ status, players: { first, second } })), canRequestAlliance: (other: DiploPlayer) => other.isCombatant() && !other.isAi, canFormAlliance: () => canForm },
        getNonNeutralPlayers: () => [friend, asker, me, asked, bot, beaten, guest],
    } as unknown as DiploGame;
    const source = { game, localPlayer: me, isSinglePlayer: false, mutedPlayers: new Set(['Asker']) };
    test('the own row comes first, everybody has the right lamps', () => {
        const rows = describePlayers(source);
        expect(rows.map(({ player: { name } }) => name)).toEqual(['Me', 'Friend', 'Asker', 'Asked', 'AI', 'Beaten', 'Guest']);
        expect(rows.map(({ alliance }) => alliance && [alliance.state, alliance.why])).toEqual([undefined, ['formed', undefined], ['offered', undefined], ['asked', undefined], ['none', 'TS:MatchAllyAi'], ['none', 'TS:MatchAllyOut'], undefined]);
        expect(rows.map(({ isHeard }) => isHeard)).toEqual([undefined, true, false, true, undefined, true, true]);
        expect(rows.map(({ kills }) => kills)).toEqual([3, 3, 3, 3, 3, 3, undefined]);
        expect(rows[4].name).toEqual({ key: 'GUI:AIDummy' });
        expect([rows[0].country, rows[6].country]).toEqual([{ name: 'Americans', key: 'Name:Americans' }, undefined]);
    });
    test('an alliance can be left when no other one can be made, and nothing changes where the rules forbid it', () => {
        canForm = false;
        expect(describePlayers(source).slice(1, 4).map(({ alliance }) => alliance!.why)).toEqual([undefined, 'TS:MatchAllyLast', undefined]);
        canForm = true;
        allyChangeAllowed = false;
        expect(describePlayers(source)[1].alliance!.why).toBe('TS:MatchAllyFixed');
        allyChangeAllowed = true;
        expect(describePlayers({ ...source, isSinglePlayer: true })[1]).toMatchObject({ alliance: { state: 'formed', why: 'TS:MatchAllyAlone' }, isHeard: undefined });
    });
    test('a recording and somebody who only watches show no alliances of their own', () => {
        expect(describePlayers({ ...source, localPlayer: undefined }).every(({ alliance, isOwn }) => !alliance && !isOwn)).toBe(true);
        expect(describePlayers({ ...source, localPlayer: guest }).every(({ alliance }) => !alliance)).toBe(true);
    });
    test('the lines of a match over the network belong to their players', () => {
        const matchSession = { descriptor: { gameOpts: { humanPlayers: [{ name: 'Me' }, { name: 'Friend' }, { name: 'Asker' }] } }, players: [{ state: PlayerState.Playing, delayMillis: 40 }, { state: PlayerState.Away, delayMillis: 90 }, { state: PlayerState.Playing, delayMillis: 0 }] };
        const lines = describePlayers({ ...source, matchSession: matchSession as never }).map(({ line }) => line && [line.status, line.ping]);
        expect(lines.slice(0, 4)).toEqual([['Connected', 40], ['Disconnected', 90], ['Connected', undefined], undefined]);
    });
});
