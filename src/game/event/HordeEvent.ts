import type { KindName } from '../horde/kinds';
import type { Tile } from '../map/TileCollection';
import { EventType } from './EventType';
export enum HordeNews {
    /** The next wave is on its way, there is time left to get ready. */
    Coming = 0,
    /** It comes out of the ground now. */
    Begun = 1,
    Beaten = 2,
    /** One of them comes out of the ground, or a dead soldier gets up. */
    Risen = 3,
    /** The last wave is beaten. */
    Over = 4,
    /** Now it is known from which places the next wave will come. */
    Near = 5,
    /** Only a few of the last wave are left, and these are the places where they are. Comes again and again. */
    Few = 6
}
/** Something about the dead that people should see and hear. */
export class HordeEvent {
    readonly type: EventType = EventType.Horde;
    /**
     * @param wave From 1 on
     * @param places Where they come from
     * @param unit Who has risen
     * @param isBitten It was a soldier a moment ago
     * @param kinds Who is in the wave that comes out of the ground
     */
    constructor(readonly news: HordeNews, readonly wave: number, readonly places: readonly Tile[] = [], readonly unit?: any, readonly isBitten = false, readonly kinds: readonly KindName[] = []) { }
}
