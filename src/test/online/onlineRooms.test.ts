import { describe, expect, test } from 'bun:test';
import { findClosure, findQuickRoom, listRooms } from '@/gui/screen/mainMenu/online/onlineRooms';
import type { RoomSummary } from '@/network/online/protocol';
const room = (id: string, change: Partial<RoomSummary> = {}): RoomSummary => ({ id, title: `Room ${id}`, hostName: `Host ${id}`, mapTitle: 'Tikal (2-4)', players: 1, seats: 4, phase: 'lobby', locked: false, ...change });
const ids = (rooms: RoomSummary[]): string[] => rooms.map(({ id }) => id);
describe('the list of rooms', () => {
    const full = room('full', { players: 4 }), busy = room('busy', { phase: 'match' }), open = room('open'), locked = room('locked', { locked: true });
    test('shows first those one can join, and otherwise keeps the order of the server', () => {
        expect(ids(listRooms([full, open, busy, locked], 'all', ''))).toEqual(['open', 'locked', 'full', 'busy']);
    });
    test('tells why nobody can come in', () => {
        expect([open, locked, full, busy].map(findClosure)).toEqual([undefined, undefined, 'TS:NetError:room-full', 'TS:NetError:room-playing']);
    });
    test('takes only what the player looks for', () => {
        expect(ids(listRooms([full, open, busy, locked], 'open', ''))).toEqual(['open', 'locked']);
        expect(ids(listRooms([full, open, busy, locked], 'unlocked', ''))).toEqual(['open', 'full', 'busy']);
        expect(ids(listRooms([room('a', { title: '周末对战' }), room('b', { hostName: 'Tanya' }), room('c', { mapTitle: 'Hail Mary (2-8)' })], 'all', ' TANYA '))).toEqual(['b']);
        expect(ids(listRooms([room('abc12'), room('b')], 'all', 'bc1'))).toEqual(['abc12']);
    });
});
describe('a quick game', () => {
    test('leads into the open room with the shortest line, of two alike into the fuller one', () => {
        expect(findQuickRoom([room('far', { delayMillis: 200 }), room('near', { delayMillis: 20 }), room('unknown')])!.id).toBe('near');
        expect(findQuickRoom([room('one', { delayMillis: 20 }), room('three', { delayMillis: 20, players: 3 })])!.id).toBe('three');
    });
    test('never into a room that asks for a password, is full or plays', () => {
        expect(findQuickRoom([room('a', { locked: true }), room('b', { players: 4 }), room('c', { phase: 'match' })])).toBeUndefined();
    });
});
