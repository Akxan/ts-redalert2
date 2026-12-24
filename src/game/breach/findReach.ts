import { type Site, WALL } from './findCut';
import type { PlannedCell } from './GroundPlan';
import { type Corners, SIDES } from './ramps';
/**
 * Cells that people can walk to, up and down slopes but not over walls.
 * @param cells The shape of the ground
 * @param most Cells after which the search stops
 */
export function findReach({ plan, isLand }: Pick<Site, 'plan' | 'isLand'>, start: number, cells: ReadonlyMap<number, PlannedCell> = plan.changed, most = Infinity): Set<number> {
    const reached = new Set(start >= 0 && (cells.get(start)?.loose || isLand(start)) ? [start] : []);
    const corners: Corners = [0, 0, 0, 0], others: Corners = [0, 0, 0, 0];
    for (const index of reached) {
        const x = index % plan.width, y = (index - x) / plan.width;
        plan.readCorners(index, cells, corners);
        for (const { dx, dy, own, other } of SIDES) {
            const next = plan.indexOf(x + dx, y + dy);
            if (next < 0 || reached.has(next)) {
                continue;
            }
            plan.readCorners(next, cells, others);
            // Way finding of the game compares the lowest corners of two cells, this one the side where they meet as well.
            const isLevel = Math.abs(corners[own[0]] - others[other[0]]) < WALL && Math.abs(corners[own[1]] - others[other[1]]) < WALL &&
                Math.abs(Math.min(corners[0], corners[1], corners[2], corners[3]) - Math.min(others[0], others[1], others[2], others[3])) < WALL;
            if (isLevel && (cells.get(next)?.loose || isLand(next))) {
                reached.add(next);
            }
        }
        if (reached.size >= most) {
            break;
        }
    }
    return reached;
}
