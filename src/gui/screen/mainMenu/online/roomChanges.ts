import type { RoomState } from '@/network/online/protocol';

export interface RoomChange {
    kind: 'joined' | 'left' | 'away' | 'back' | 'host' | 'map' | 'match' | 'match-over';
    /** The player it is about, or the map. */
    name?: string;
}

/** What the players in a room should hear about, apart from what they see in its seats anyway. */
export function findRoomChanges(before: RoomState, after: RoomState): RoomChange[] {
    const changes: RoomChange[] = [];
    const known = new Map(before.members.map((member) => [member.id, member]));
    after.members.forEach(({ id, name, online }) => {
        const member = known.get(id);
        if (!member) {
            changes.push({ kind: 'joined', name });
        }
        else if (member.online !== online) {
            changes.push({ kind: online ? 'back' : 'away', name });
        }
    });
    const here = new Set(after.members.map(({ id }) => id));
    before.members.filter(({ id }) => !here.has(id)).forEach(({ name }) => changes.push({ kind: 'left', name }));
    if (before.hostId !== after.hostId) {
        changes.push({ kind: 'host', name: after.members[0].name });
    }
    if (before.options.mapDigest !== after.options.mapDigest) {
        changes.push({ kind: 'map', name: after.options.mapTitle });
    }
    if (before.phase !== after.phase) {
        changes.push({ kind: after.phase === 'match' ? 'match' : 'match-over' });
    }
    return changes;
}
