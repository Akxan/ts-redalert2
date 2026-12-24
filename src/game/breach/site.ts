import { TerrainType } from '@/engine/type/TerrainType';
import type { Game } from '../Game';
import { ZoneType } from '../gameobject/unit/ZoneType';
import type { Tile } from '../map/TileCollection';
import { LandType } from '../type/LandType';
import { SpeedType } from '../type/SpeedType';
import type { Site } from './findCut';
import type { GroundPlan } from './GroundPlan';
/** Cells to each side of these things that never move. */
const START_MARGIN = 4;
const BRIDGE_MARGIN = 2;
const MARGIN = 1;
/** Levels that rubble can raise the ground. The map cuts off what is too high at its upper border. */
const MAX_HEAP = 4;
/** What a match says about the ground: where it may move, where people walk and where somebody is. */
export function createSite(game: Game, plan: GroundPlan): Site {
    const { map } = game, { terrain } = map;
    const kept = findKept(game, plan);
    const tileOf = (index: number): Tile => map.tiles.getByMapCoords(index % plan.width, Math.floor(index / plan.width));
    return {
        plan,
        isFixed: (index) => kept[index] === 1,
        isHeld: (index) => kept[index] === 1 || map.getObjectsOnTile(tileOf(index)).some(holdsGround),
        isLand: (index) => terrain.getPassableSpeed(tileOf(index), SpeedType.Track, false, false, [], true) > 0,
        isWater: (index) => tileOf(index).landType === LandType.Water,
        isOccupied: (index, isShip) => map.getObjectsOnTile(tileOf(index)).some((object: any) => object.isUnit()
            ? object.zone !== ZoneType.Air && !object.onBridge && isShip === (object.rules.speedType === SpeedType.Float)
            : object.isBuilding() && !object.isDestroyed && object.owner.isCombatant() && isShip === object.rules.waterBound),
    };
}
/** A standing building keeps the ground under it. Ships cannot lie on land. */
function holdsGround(object: any): boolean {
    return object.isBuilding()
        ? !object.isDestroyed && !object.rules.wall && !object.rules.invisibleInGame
        : object.isUnit() && object.zone !== ZoneType.Air && object.rules.speedType === SpeedType.Float;
}
/** Cells that never move in this match: at the border of the map, start places, bridges, tunnels and ore drills. */
function findKept({ map }: Game, plan: GroundPlan): Uint8Array {
    const kept = new Uint8Array(plan.width * plan.height);
    const keep = ({ rx, ry }: Pick<Tile, 'rx' | 'ry'>, margin: number) => {
        for (let y = ry - margin; y <= ry + margin; y++) {
            for (let x = rx - margin; x <= rx + margin; x++) {
                const index = plan.indexOf(x, y);
                if (index >= 0) {
                    kept[index] = 1;
                }
            }
        }
    };
    map.tiles.forEach((tile: Tile) => {
        const { dx, dy, z } = tile;
        if (![0, z + MAX_HEAP].every((level) => map.mapBounds.isWithinBounds({ dx, dy, z: level }))) {
            keep(tile, 0);
        }
        if (tile.onBridgeLandType !== undefined) {
            keep(tile, BRIDGE_MARGIN);
        }
        if (tile.terrainType === TerrainType.Tunnel || map.getObjectsOnTile(tile).some((object: any) => object.isTerrain() && object.rules.spawnsTiberium)) {
            keep(tile, MARGIN);
        }
    });
    map.tiles.getAllBridgeSetTiles().forEach((tile: Tile) => keep(tile, BRIDGE_MARGIN));
    map.startingLocations.forEach(({ x, y }: { x: number; y: number }) => keep({ rx: x, ry: y }, START_MARGIN));
    return kept;
}
