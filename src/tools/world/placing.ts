import { ObjectType } from '@/engine/type/ObjectType';
import { Infantry } from '@/game/gameobject/Infantry';
import { getZoneType, ZoneType } from '@/game/gameobject/unit/ZoneType';
import { RadialTileFinder } from '@/game/map/tileFinder/RadialTileFinder';
/** Tiles around the wanted one in which something still finds its place. */
const UNIT_REACH = 10, BUILDING_REACH = 18;
/**
 * Puts a unit on the map, on the bridge if there is one.
 * @param index How many of the same group are there already: they stand on the tiles around it, soldiers each on another spot of theirs
 * @returns undefined if there is no room around the tile
 */
export function placeUnit(game: any, owner: any, name: string, type: ObjectType, tile: any, index = 0): any | undefined {
    const unit = game.createUnitForPlayer(game.rules.getObject(name, type), owner), place = findUnitTile(game, unit, tile, index > 0);
    if (!place) {
        unit.dispose?.();
        return undefined;
    }
    if (unit.isInfantry?.()) {
        unit.position.subCell = Infantry.SUB_CELLS[index % Infantry.SUB_CELLS.length];
    }
    if (unit.zone !== ZoneType.Air) {
        const bridge = game.map.tileOccupation.getBridgeOnTile(place);
        unit.onBridge = !!bridge;
        unit.zone = getZoneType(bridge ? place.onBridgeLandType : place.landType);
        unit.position.tileElevation = bridge?.tileElevation ?? 0;
    }
    game.spawnObject(unit, place);
    return unit;
}
/** @returns Whether a unit of this kind can stand on the ground or the bridge there, no matter who stands there already */
export function isPassable({ map, rules }: any, name: string, type: ObjectType, tile: any): boolean {
    const { speedType } = rules.getObject(name, type);
    return type === ObjectType.Aircraft || speedType === undefined || map.terrain.getPassableSpeed(tile, speedType, type === ObjectType.Infantry, !!map.tileOccupation.getBridgeOnTile(tile)) > 0;
}
/**
 * Puts a finished building on the map, with everything that belongs to it.
 * @param isNext The tile itself belongs to one that has just been placed
 * @returns Empty if there is no room around the tile
 */
export function placeBuilding(game: any, owner: any, name: string, tile: any, isNext = false): any[] {
    const worker = game.getConstructionWorker(owner);
    const fits = (place: any): boolean => {
        try {
            return worker.canPlaceAt(name, place, { ignoreAdjacent: true });
        }
        catch {
            return false;
        }
    };
    const place = !isNext && fits(tile) ? tile
        : new RadialTileFinder(game.map.tiles, game.map.mapBounds, tile, game.art.getObject(name, ObjectType.Building).foundation, isNext ? 1 : 0, BUILDING_REACH, fits).getNextTile();
    return place ? worker.placeAt(name, place, false) : [];
}
function findUnitTile(game: any, unit: any, tile: any, isNext: boolean): any | undefined {
    const { map } = game, { zone, rules: { speedType } } = unit, isFlying = zone === ZoneType.Air;
    const fits = (place: any): boolean => {
        if (!map.mapBounds.isWithinBounds(place)) {
            return false;
        }
        const bridge = isFlying ? undefined : map.tileOccupation.getBridgeOnTile(place);
        if (map.tileOccupation.getObjectsOnTile(place).some((other: any) => other.isTechno?.() && other.zone === zone && !!other.onBridge === !!bridge)) {
            return false;
        }
        return speedType === undefined || isFlying ||
            map.terrain.getPassableSpeed(place, speedType, unit.isInfantry?.() ?? false, !!bridge) > 0 && !map.terrain.findObstacles({ tile: place, onBridge: bridge }, unit).length;
    };
    return !isNext && fits(tile) ? tile : new RadialTileFinder(map.tiles, map.mapBounds, tile, unit.getFoundation?.() ?? { width: 1, height: 1 }, isNext ? 1 : 0, UNIT_REACH, fits).getNextTile();
}
