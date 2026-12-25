import type { Game } from '../Game';
import { DeathType } from '../gameobject/common/DeathType';
import { InfDeathType } from '../gameobject/infantry/InfDeathType';
import { StanceType } from '../gameobject/infantry/StanceType';
import { ZoneType } from '../gameobject/unit/ZoneType';
import { Warhead } from '../Warhead';
import type { CellChange } from './groundTypes';
import { readCorners } from './ramps';
/** Levels that the ground can sink under people without killing them. */
const SAFE_FALL = 1;
/** Percent of their full strength that vehicles lose: always, for every level that the ground moves, and at most. */
const VEHICLE_DAMAGE = { least: 10, perLevel: 15, most: 50 };
/** A building that rubble rolls against. */
const BUILDING_DAMAGE = 10;
/** A cliff comes down on whoever stands on its edge or below. Everybody is on the new ground already. */
export function hitByRocks(game: Game, cells: readonly CellChange[], attacker?: any): void {
    const rocks = new Warhead(game.rules.getWarhead(game.rules.combatDamage.c4Warhead));
    const harm = (object: any, percent: number) => {
        const damage = Math.floor(object.rules.strength * percent / 100);
        if (damage > 0 && !object.invulnerableTrait.isActive()) {
            rocks.inflictDamage(damage, object, attacker, game as any);
        }
    };
    const buildings = new Set<any>();
    for (const { tile, before, after } of cells) {
        const old = readCorners(before), moves = readCorners(after).map((level, corner) => level - old[corner]);
        const rise = Math.max(...moves), fall = -Math.min(...moves);
        if (rise <= 0 && fall <= 0) {
            continue;
        }
        for (const object of game.map.getObjectsOnTile(tile)) {
            if (object.isDestroyed || !object.isUnit() || object.zone === ZoneType.Air || object.onBridge || object.stance === StanceType.Paradrop) {
                continue;
            }
            if (!object.isInfantry()) {
                harm(object, Math.min(VEHICLE_DAMAGE.most, VEHICLE_DAMAGE.least + VEHICLE_DAMAGE.perLevel * Math.max(rise, fall)));
            }
            else if ((rise > 0 || fall > SAFE_FALL) && !object.invulnerableTrait.isActive()) {
                object.infDeathType = InfDeathType.None;
                object.deathType = DeathType.Crush;
                game.destroyObject(object, attacker);
            }
        }
        if (rise > 0) {
            game.map.tiles.getAllNeighbourTiles(tile).flatMap((neighbour: any) => game.map.getObjectsOnTile(neighbour))
                .filter((object: any) => object.isBuilding() && !object.isDestroyed && !object.rules.wall && object.healthTrait)
                .forEach((building: any) => buildings.add(building));
        }
    }
    buildings.forEach((building) => harm(building, BUILDING_DAMAGE));
}
