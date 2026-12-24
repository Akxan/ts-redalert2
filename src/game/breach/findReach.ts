import { type Site, WALL } from './findCut';
import type { PlannedCell } from './GroundPlan';
import { type Corners, SIDES } from './ramps';
/** Whether somebody can be on a cell when the ground has this shape. */
export type IsOpen = (site: Pick<Site, 'isLand' | 'isWater'>, index: number, cells: ReadonlyMap<number, PlannedCell>) => boolean;
/** For people, who walk on what has broken as well. */
export const isOpenLand: IsOpen = ({ isLand }, index, cells) => !!cells.get(index)?.loose || isLand(index);
/** For ships, whose way it closes. */
export const isOpenWater: IsOpen = ({ isWater }, index, cells) => !cells.get(index)?.loose && isWater(index);
/**
 * Cells that somebody can get to, up and down slopes but not over walls.
 * @param cells The shape of the ground
 * @param most Cells after which the search stops
 */
export function findReach(site: Pick<Site, 'plan' | 'isLand' | 'isWater'>, start: number, cells: ReadonlyMap<number, PlannedCell> = site.plan.changed, most = Infinity,
    isOpen = isOpenLand): Set<number> {
    const { plan } = site, reached = new Set(start >= 0 && isOpen(site, start, cells) ? [start] : []);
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
            if (isLevel && isOpen(site, next, cells)) {
                reached.add(next);
            }
        }
        if (reached.size >= most) {
            break;
        }
    }
    return reached;
}
