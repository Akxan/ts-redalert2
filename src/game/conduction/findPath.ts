import { type ConductionStep, Liquid } from '../event/ConductionEvent';
import type { GameMap } from '../GameMap';
import type { Tile } from '../map/TileCollection';
import { findLiquid, getLevelNeighbours } from './findLiquid';
/** What is left of a shot after so many steps through a liquid, in percent. After the last one there is nothing left. */
const SHARES: Record<Liquid, readonly number[]> = {
    [Liquid.Water]: [60, 45, 25, 12, 6],
    [Liquid.Wet]: [40, 22, 10],
};
type Step = { -readonly [key in keyof ConductionStep]: ConductionStep[key] };
/**
 * The way of the current from the cell that was hit through all the water and the puddles in reach, step by step outwards.
 * From one liquid to the other it goes on with what is left of it. Empty when the cell is dry.
 */
export function findPath(start: Tile, map: GameMap, wetness: number): ConductionStep[] {
    const path: Step[] = [], known = new Map<Tile, Step | undefined>();
    const flowTo = (tile: Tile, from: number) => {
        const before = known.get(tile), source = path[from], steps = source ? source.steps + 1 : 0;
        // Dry, too far, or reached with fewer steps.
        if (known.has(tile) && before?.steps !== steps) {
            return;
        }
        const liquid = before?.liquid ?? findLiquid(tile, map, wetness), most = liquid !== undefined && SHARES[liquid][steps];
        const share = most ? Math.min(most / 100, source?.share ?? 1) : 0;
        if (before) {
            // Two ways with the same number of steps: the current takes the better one.
            if (share > before.share) {
                Object.assign(before, { from, share });
            }
            return;
        }
        const step = share ? { tile, from, steps, share, liquid } : undefined;
        known.set(tile, step);
        if (step) {
            path.push(step);
        }
    };
    flowTo(start, -1);
    for (let from = 0; from < path.length; from++) {
        getLevelNeighbours(path[from].tile, map.tiles).forEach((tile) => flowTo(tile, from));
    }
    return path;
}
