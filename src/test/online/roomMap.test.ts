import { describe, expect, test } from 'bun:test';
import { OBS_COUNTRY_NAME, RANDOM_COUNTRY_NAME, RANDOM_START_POS } from '@/game/gameopts/constants';
import { PlayerStatus, SlotOccupation, SlotType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { toLines } from '@/gui/screen/mainMenu/room/RoomChat';
import { findFlags, findStarts, type MappedSeat } from '@/gui/screen/mainMenu/room/roomMap';
const seat = (name: string, change: Partial<MappedSeat> = {}): MappedSeat => ({ occupation: SlotOccupation.Occupied, type: SlotType.Player, name, country: 'French', color: '#f01010', startPos: RANDOM_START_POS, status: PlayerStatus.NotReady, ...change });
describe('people of a room on the map of the world', () => {
    test('everybody has a flag in his country, the host comes first', () => {
        const flags = findFlags([seat('guest', { country: 'Russians', color: '' }), undefined, seat('host', { status: PlayerStatus.Host })]);
        expect(flags.map(({ name, nation, colour, isReady }) => ({ name, nation, colour, isReady }))).toEqual([
            { name: 'host', nation: 'fra', colour: '#f01010', isReady: true }, { name: 'guest', nation: 'rus', colour: undefined, isReady: false },
        ]);
    });
    test('there is none for computers, watchers, free places, and for whoever has left his country to the lot', () => {
        expect(findFlags([seat('bot', { type: SlotType.Ai }), seat('guest', { country: RANDOM_COUNTRY_NAME }), seat('watcher', { country: OBS_COUNTRY_NAME }), seat('', { occupation: SlotOccupation.Open })])).toEqual([]);
    });
});
describe('start places on the photo', () => {
    test('show who has taken them, and which one is mine', () => {
        const places = [{ x: 0.1, y: 0.2 }, { x: 0.5, y: 0.5 }, { x: 0.9, y: 0.8 }];
        expect(findStarts(places, [seat('one', { startPos: 2 }), seat('me', { startPos: 0, color: '' })], 1)).toEqual([
            { x: 0.1, y: 0.2, colour: '#8fa3bf', own: true, hint: 'me' }, { x: 0.5, y: 0.5 }, { x: 0.9, y: 0.8, colour: '#f01010', own: false, hint: 'one' },
        ]);
    });
});
test('the chat gives everybody the colour he has now, and notes of the game none', () => {
    const time = new Date(2026, 5, 14, 9, 5), lines = toLines([{ text: 'one has come' }, { from: 'one', text: 'hi', time }, { from: 'gone', text: 'bye', time }], [seat('one', { color: '#2060d0' })]);
    expect(lines.map(({ from, colour, time: at }) => [from, colour, at])).toEqual([[undefined, undefined, undefined], ['one', '#2060d0', '09:05'], ['gone', undefined, '09:05']]);
});
