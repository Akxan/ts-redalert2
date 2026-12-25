import { Engine } from '@/engine/Engine';
import type { Strings } from '@/data/Strings';
/**
 * The title of a map in the language of this player. The one that came with the options of a match or in a replay is in
 * the language of whoever chose the map, so it only answers for maps this player does not have.
 */
export function getMapTitle(map: { mapName?: string; mapTitle?: string }, strings: Pick<Strings, 'get'>): string {
    const own = map.mapName ? Engine.getMapList()?.getByName(map.mapName) : undefined;
    return own?.getFullMapTitle(strings as Strings) ?? map.mapTitle ?? map.mapName ?? '';
}
