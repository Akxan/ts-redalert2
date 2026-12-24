import { BreachCause } from '@/game/breach/groundTypes';
import { readCorners } from '@/game/breach/ramps';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
const TILE = 256, LEVEL = 104.5;
/** What has happened below somebody or something that stood on breaking ground. */
export interface LostHold {
    /** Height at which it stood. */
    readonly y: number;
    /** World units by which its place has gone down, less than 0 if rubble has come to lie there. */
    readonly sunk: number;
    /** Out of the cliff, over its edge. */
    readonly outX: number;
    readonly outZ: number;
}
/** Undefined for a place that this has not moved. */
export function findHold({ cause, cells, direction }: TerrainBreachEvent, { x, z }: { x: number; z: number }): LostHold | undefined {
    const rx = Math.floor(x / TILE), ry = Math.floor(z / TILE), cell = cause === BreachCause.Rock ? undefined : cells.find(({ tile }) => tile.rx === rx && tile.ry === ry);
    if (!cell) {
        return undefined;
    }
    const fx = x / TILE - rx, fz = z / TILE - ry, heightOf = ([near, back, right, front]: readonly number[]) => ((back * (1 - fx) + right * fx) * (1 - fz) + (near * (1 - fx) + front * fx) * fz) * LEVEL;
    const y = heightOf(readCorners(cell.before)), sunk = y - heightOf(readCorners(cell.after));
    return Math.abs(sunk) < 1 ? undefined : { y, sunk, outX: -direction.x, outZ: -direction.y };
}
