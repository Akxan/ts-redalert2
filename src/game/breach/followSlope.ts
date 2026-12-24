import type { Game } from '../Game';
import { AttackTask } from '../gameobject/task/AttackTask';
import type { Tile } from '../map/TileCollection';
import { type Cut, fromFrame, toFrame } from './Cut';
import { type GroundPlan, Loose } from './GroundPlan';
/** Cells in front of the wall where guns were aimed that brought it down. */
const REACH = 3;
/** Guns that fire at the ground and not at something that stands there. */
function findGuns(game: Game): { task: AttackTask; tile: Tile }[] {
    const guns: { task: AttackTask; tile: Tile }[] = [];
    for (const gun of game.getWorld().getAllObjects()) {
        const target = gun.isTechno() ? gun.attackTrait?.currentTarget : undefined, task = target && gun.unitOrderTrait?.getCurrentTask();
        if (task instanceof AttackTask && !target.obj && !target.isBridge()) {
            guns.push({ task, tile: target.tile });
        }
    }
    return guns;
}
/** Guns that were told to fire at a rock stop when it is gone. */
export function restGuns(game: Game, tile: Tile): void {
    findGuns(game).filter((gun) => gun.tile === tile).forEach(({ task }) => task.cancel());
}
/** Guns that were told to fire at the ground of a cut go on with its slope and stop when the way is done, so that one order is enough. */
export function followSlope(game: Game, plan: GroundPlan, cut: Cut): void {
    const { direction, column, edges, progress, limit } = cut, feet = edges.map((_, i) => findFoot(plan, cut, i));
    for (const { task, tile } of findGuns(game)) {
        const { along, across } = toFrame(direction, tile.rx, tile.ry), i = Math.min(edges.length - 1, Math.max(0, across - column));
        const isAimedAtCut = Math.abs(across - column - i) <= 1 && along >= edges[i] - REACH && along <= edges[i] + limit;
        if (!isAimedAtCut) {
            continue;
        }
        if (progress === limit || feet[i] === undefined) {
            task.cancel();
        }
        else if (along < feet[i]) {
            const { x, y } = fromFrame(direction, feet[i], column + i);
            task.requestTargetUpdate(game.createTarget(undefined, game.map.tiles.getByMapCoords(x, y)));
        }
    }
}
/** Place of the lowest cell of the slope in a column. */
function findFoot(plan: GroundPlan, { id, direction, column, edges, ends }: Cut, i: number): number | undefined {
    for (let along = edges[i] - REACH; along < ends[i]; along++) {
        const { x, y } = fromFrame(direction, along, column + i), cell = plan.changed.get(plan.indexOf(x, y));
        if (cell?.cut === id && (cell.loose === Loose.Rubble || cell.loose === Loose.Gravel)) {
            return along;
        }
    }
    return undefined;
}
