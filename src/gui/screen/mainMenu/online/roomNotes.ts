import { findStartObstacles, type RoomState } from '@/network/online/protocol';
import type { RoomMap } from '@/network/online/RoomMap';

export interface RoomNote {
    /** Without one it is advice what to do about the notes before. */
    tone?: 'good' | 'warn' | 'bad';
    text: string;
}

interface Strings {
    get(key: string, ...args: any[]): string;
}

/**
 * What a player in a room has to know besides the seats: why it does not start yet, and who has which trouble.
 * @param isDirect Without a server: whoever is not online there has not reached everybody yet, and no seat waits for him
 */
export function describeRoom(strings: Strings, room: RoomState, memberId: string, map: Pick<RoomMap, 'state' | 'percent'>, isDirect = false): RoomNote[] {
    const list = (names: string[]) => names.join(strings.get('TS:ListSeparator'));
    const notes = [describeState(strings, room, memberId, list)];
    const advice = new Set<string>();
    const isMapLost = !room.options.mapOfficial && room.members.every(({ hasMap, mapPercent }) => hasMap === false && mapPercent === undefined);
    if (isMapLost) {
        notes.push({ tone: 'bad', text: strings.get('TS:OnlineMapLost') });
    }
    for (const { id, name, online, ready, hasMap, mapPercent, differences } of room.members) {
        const isSelf = id === memberId;
        if (isSelf && id !== room.hostId && room.phase === 'lobby') {
            notes.push({ tone: ready ? 'good' : 'warn', text: strings.get(ready ? 'TS:LanIsReady' : 'TS:LanNotReady') });
        }
        if (!online && !isDirect) {
            notes.push({ tone: 'bad', text: strings.get('TS:OnlineAway', name) });
        }
        if (isSelf && map.state === 'loading' && !isMapLost) {
            notes.push({ tone: 'warn', text: strings.get('TS:OnlineMapReceiving', map.percent) });
        }
        else if (!isSelf && mapPercent !== undefined) {
            notes.push({ tone: 'warn', text: strings.get('TS:OnlineMapProgress', name, mapPercent) });
        }
        else if (isSelf ? map.state === 'missing' : online && hasMap === false && room.options.mapOfficial) {
            notes.push({ tone: 'bad', text: isSelf ? strings.get('TS:OnlineMapMissingSelf') : strings.get('TS:OnlineMapMissing', name) });
            advice.add('TS:OnlineMapAdvice');
        }
        if (differences.length) {
            const parts = list(differences.map((part) => strings.get(`TS:NetPart:${part}`)));
            notes.push({ tone: 'bad', text: isSelf ? strings.get('TS:NetDiffersSelf', parts) : strings.get('TS:NetDiffers', name, parts) });
            advice.add(differences.includes('program') ? 'TS:OnlineReloadAdvice' : 'TS:OnlineFilesAdvice');
        }
    }
    return [...notes, ...[...advice].map((key) => ({ text: strings.get(key) }))];
}

function describeState(strings: Strings, room: RoomState, memberId: string, list: (names: string[]) => string): RoomNote {
    if (room.phase === 'match') {
        return { tone: 'warn', text: strings.get('TS:OnlinePlaying', list(room.members.filter(({ playing }) => playing).map(({ name }) => name))) };
    }
    const [obstacle] = findStartObstacles(room, room.hostId);
    if (obstacle) {
        return { tone: 'warn', text: strings.get(`TS:NetStart:${obstacle}`) };
    }
    return { tone: 'good', text: strings.get(room.hostId === memberId ? 'TS:OnlineCanStart' : 'TS:OnlineHostStarts') };
}
