import type { BreachCause, CellChange, Direction } from '../breach/groundTypes';
import type { Tile } from '../map/TileCollection';
import { EventType } from './EventType';
/** Ground has moved. The tiles have their new values already. */
export class TerrainBreachEvent {
    public readonly type: EventType;
    /**
     * @param cells All cells with a new height, ramp or surface, ordered by their place
     * @param center Cell in the middle of what broke off
     * @param direction From the lower ground into the higher one
     * @param blow Way of the shot that did it, in cells, or nothing if it came from above
     * @param power Work of that shot, 1000 is what a piece of a cliff stands
     * @param cutId Number of the cut in the ground, 0 for a single rock
     */
    constructor(public readonly cause: BreachCause, public readonly cells: readonly CellChange[], public readonly center: Tile, public readonly direction: Direction,
        public readonly blow: { readonly x: number; readonly y: number } | undefined, public readonly power: number, public readonly cutId: number) {
        this.type = EventType.TerrainBreach;
    }
}
