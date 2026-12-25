import { AttackTask } from '@/game/gameobject/task/AttackTask';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { Box2 } from '@/game/math/Box2';
import { Vector2 } from '@/game/math/Vector2';
import { isDead } from './kinds';
import { distance } from './SpawnPlaces';
/** Everybody and everything with an owner within so many cells, in the same order on every computer. */
export function listAround(game: any, tile: { rx: number; ry: number }, reach: number): any[] {
    const { rx, ry } = tile, area = new Box2(new Vector2(rx - reach, ry - reach), new Vector2(rx + reach, ry + reach));
    return game.map.technosByTile.queryRange(area).filter((object: any) => object.isSpawned && !object.isDestroyed && distance(object.tile, tile) <= reach).sort((a: any, b: any) => a.id - b.id);
}
/** The nearest of them, the older one of two. */
export function pickNearest(objects: readonly any[], tile: { rx: number; ry: number }): any {
    let best: any, least = Infinity;
    for (const object of objects) {
        const way = distance(object.tile, tile);
        if (way < least) {
            best = object;
            least = way;
        }
    }
    return best;
}
/** Somebody on the ground whom the dead can bite, people of the towns included. */
export const isPerson = (object: any): boolean => object.isInfantry() && !isDead(object.name) && !!object.rules.isHuman && object.zone === ZoneType.Ground && object.isSpawned && !object.isDestroyed;
/** Goes for it with teeth and claws. @returns Whether it can be attacked at all */
export function attack(game: any, unit: any, goal: any): boolean {
    const weapon = game.isValidTarget(goal) && unit.attackTrait?.selectWeaponVersus(unit, goal, game, false);
    weapon && unit.unitOrderTrait.addTask(new AttackTask(game, game.createTarget(goal, goal.tile), weapon, {}));
    return !!weapon;
}
