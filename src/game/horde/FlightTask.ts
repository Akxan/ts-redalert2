import { Coords } from '@/game/Coords';
import { Task } from '@/game/gameobject/task/system/Task';
import type { Tile } from '@/game/map/TileCollection';
import { Vector2 } from '@/game/math/Vector2';
export interface Landing {
    readonly to: Tile;
    /** Place on the cell for people, 0 for vehicles. */
    readonly subCell: number;
}
export interface Flight {
    /** Where to, asked when he takes off: he may have gone on until then. Nothing = he stays where he is. */
    readonly aim: () => Landing | undefined;
    readonly ticks: number;
    /** Highest point of the way, in levels of the land. */
    readonly height: number;
    readonly onStart?: (landing: Landing) => void;
    readonly onLand?: () => void;
}
/** Through the air in an arc from one cell to another: a leap, or somebody was thrown. Until he is down again he counts as standing on his old cell. */
export class FlightTask extends Task {
    private tick = 0;
    private landing?: Landing;
    private from?: { readonly x: number; readonly y: number; readonly height: number };
    constructor(private readonly game: any, private readonly flight: Flight) {
        super();
        this.setCancellable(false);
    }
    onStart(unit: any): void {
        const { x, y } = unit.position.getMapPosition(), landing = this.landing = this.flight.aim();
        if (!landing) {
            return;
        }
        const { to } = landing;
        this.from = { x, y, height: unit.position.worldPosition.y };
        // The cell is taken from now on, as if he were walking there.
        if (to !== unit.tile) {
            unit.moveTrait.reservedPathNodes.push({ tile: to, onBridge: undefined });
            this.game.map.tileOccupation.occupySingleTile(to, unit);
        }
        this.flight.onStart?.(landing);
    }
    onTick(unit: any): boolean {
        const { from, landing, flight: { ticks, height, onLand } } = this, { position } = unit;
        if (!landing) {
            return true;
        }
        const { to, subCell } = landing;
        if (++this.tick < ticks) {
            const share = this.tick / ticks, { x, y } = position.computeSubCellOffset(subCell), goal = { x: to.rx * Coords.LEPTONS_PER_TILE + x, y: to.ry * Coords.LEPTONS_PER_TILE + y };
            const start = position.getTileOffset(), { tile } = unit, level = from!.height + (Coords.tileHeightToWorld(to.z) - from!.height) * share;
            position.setCenterOffset(new Vector2(from!.x + (goal.x - from!.x) * share - tile.rx * Coords.LEPTONS_PER_TILE - start.x, from!.y + (goal.y - from!.y) * share - tile.ry * Coords.LEPTONS_PER_TILE - start.y));
            position.setAbsoluteElevationWorld(level + Coords.tileHeightToWorld(height) * 4 * share * (1 - share));
            return false;
        }
        const { tile: old } = unit;
        position.setCenterOffset(new Vector2(0, 0));
        position.tileElevation = 0;
        position.moveToTileCell(to, subCell);
        unit.onBridge = false;
        to === old || unit.moveTrait.handleTileChange(old, undefined, false, this.game);
        onLand?.();
        return true;
    }
}
