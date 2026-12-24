import { TerrainType } from '@/engine/type/TerrainType';
import type { Game } from '../Game';
import type { Tile } from '../map/TileCollection';
import { NotifyTileChange } from '../gameobject/trait/interface/NotifyTileChange';
import { TilterTrait } from '../gameobject/trait/TilterTrait';
import { getZoneType, ZoneType } from '../gameobject/unit/ZoneType';
import { type GroundPlan, Loose } from './GroundPlan';
import { type CellChange, readGround } from './groundTypes';
import { findRamp } from './ramps';
import type { RampPictures } from './RampPictures';
const TERRAIN: Partial<Record<Loose, TerrainType>> = {
    [Loose.Rubble]: TerrainType.Rubble,
    [Loose.Gravel]: TerrainType.Gravel,
    [Loose.Cleared]: TerrainType.Dirt,
};
/**
 * Gives tiles of a running match the shape of the plan. All that depends on the ground follows in here: land types, ways,
 * the shroud, and what stands there.
 */
export function moveGround(game: Game, plan: GroundPlan, cells: readonly number[], pictures: RampPictures): CellChange[] {
    const { tiles, tileOccupation, terrain } = game.map;
    const moved: Tile[] = cells.map((index) => tiles.getByMapCoords(index % plan.width, Math.floor(index / plan.width)));
    const before = moved.map(readGround);
    moved.forEach((tile, i) => {
        removeWrecks(game, tile);
        const { corners, loose } = plan.changed.get(cells[i]) ?? { corners: plan.readCorners(cells[i]), loose: Loose.None };
        const { z, rampType } = findRamp(corners);
        if (rampType !== tile.rampType || loose) {
            Object.assign(tile, pictures.get(rampType));
        }
        tile.z = z;
        tile.rampType = rampType;
        if (loose) {
            tile.terrainType = TERRAIN[loose];
            clearTile(game, tile);
            tileOccupation.refreshLandType(tile);
        }
    });
    terrain.invalidateTiles(moved);
    game.mapShroudTrait.moveTiles(moved, before.map(({ z }) => z));
    moved.forEach((tile) => settle(game, tile));
    return moved.map((tile, i) => ({ tile, before: before[i], after: readGround(tile) }));
}
/** The wreck of a building is not a part of the match any more, but it lies there for ever. When its ground moves it goes as a whole. */
function removeWrecks(game: Game, tile: Tile): void {
    for (const wreck of game.map.getObjectsOnTile(tile)) {
        if (wreck.isBuilding() && wreck.isDestroyed) {
            game.map.tileOccupation.unoccupyTileRange(wreck.tile, wreck);
            game.getWorld().removeObject(wreck);
        }
    }
}
/** What cannot stand on loose ground goes: ore, boulders, trees, walls and the marks of old explosions. */
function clearTile(game: Game, tile: Tile): void {
    for (const object of game.map.getObjectsOnTile(tile)) {
        if (object.isTerrain() || (object.rules.wall && !object.isDestroyed)) {
            game.destroyObject(object);
        }
        else if (object.isSmudge() || (object.isOverlay() && !object.rules.crate)) {
            game.unspawnObject(object);
        }
    }
}
/** Whatever is on the tile moves up or down with it. */
function settle(game: Game, tile: Tile): void {
    for (const object of game.map.getObjectsOnTile(tile)) {
        if (object.tile !== tile) {
            continue;
        }
        object.position.tile = tile;
        if (object.isUnit() && object.zone !== ZoneType.Air && !object.onBridge) {
            object.zone = getZoneType(tile.landType);
            object.traits.filter(TilterTrait).forEach((trait: any) => trait[NotifyTileChange.onTileChange](object));
        }
    }
}
