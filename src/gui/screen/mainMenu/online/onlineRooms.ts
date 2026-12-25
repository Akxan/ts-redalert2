import type { RoomSummary } from '@/network/online/protocol';
export function isRoomOpen(room: RoomSummary): boolean {
    return room.phase === 'lobby' && room.players < room.seats;
}
/** Why nobody can come in now, as a key of the texts. */
export function findClosure(room: RoomSummary): string | undefined {
    return isRoomOpen(room) ? undefined : room.phase === 'match' ? 'TS:NetError:room-playing' : 'TS:NetError:room-full';
}
export type RoomFilter = 'all' | 'open' | 'unlocked';
/** The rooms a player looks for, those he can join first. */
export function listRooms(rooms: readonly RoomSummary[], filter: RoomFilter, search: string): RoomSummary[] {
    const words = search.trim().toLowerCase();
    return rooms
        .filter((room) => filter === 'all' || (filter === 'open' ? isRoomOpen(room) : !room.locked))
        .filter(({ title, hostName, mapTitle, id }) => [title, hostName, mapTitle, id].some((text) => text.toLowerCase().includes(words)))
        .sort((one, other) => Number(isRoomOpen(other)) - Number(isRoomOpen(one)));
}
/** Where somebody plays who does not want to choose: the room without a password that answers soonest, of two alike the fuller one. */
export function findQuickRoom(rooms: readonly RoomSummary[]): RoomSummary | undefined {
    return rooms
        .filter((room) => isRoomOpen(room) && !room.locked)
        .sort((one, other) => (one.delayMillis ?? Infinity) - (other.delayMillis ?? Infinity) || other.players - one.players)[0];
}
