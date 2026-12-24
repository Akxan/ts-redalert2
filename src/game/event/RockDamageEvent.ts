import type { Direction } from '../breach/groundTypes';
import type { Tile } from '../map/TileCollection';
import { EventType } from './EventType';
/** Rock has got more cracks: a wall, a rocky cell or a boulder, but it still stands. */
export class RockDamageEvent {
    public readonly type: EventType;
    /**
     * @param tile Upper edge of the wall, or the cell of the rock
     * @param direction From the lower ground to the edge of the wall, nothing for a single rock
     * @param stage 1 to 3, after a quarter, half and three quarters of what it stands
     * @param object The boulder, if there is one
     */
    constructor(public readonly tile: Tile, public readonly direction: Direction | undefined, public readonly stage: number, public readonly object?: any) {
        this.type = EventType.RockDamage;
    }
}
