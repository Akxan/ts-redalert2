import type { LampBatches } from "../core/LampLight";
import type { ModelPlaces } from "../core/ModelPlaces";
import type { PieceMaker } from "../core/pieces/PieceMaker";
import type { VfxContext } from "../core/VfxContext";
/** What the effects of the iron curtain use of the shared tools. */
export interface IronContext extends VfxContext {
    readonly models: ModelPlaces;
    readonly pieces: PieceMaker;
    readonly lamps: LampBatches;
}
/** Ticks of the match per second of `VfxFrame.dt`. */
export const TICKS_PER_SECOND = 15;
export const TILE = 256;
export function smooth(from: number, to: number, value: number): number {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
}
