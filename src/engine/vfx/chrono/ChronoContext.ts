import type { LampBatches } from "../core/LampLight";
import type { ModelPlaces } from "../core/ModelPlaces";
import type { VfxContext } from "../core/VfxContext";
/** What the effects of time travel use of the shared tools. */
export interface ChronoContext extends VfxContext {
    readonly models: ModelPlaces;
    readonly lamps: LampBatches;
}
export const TILE = 256;
/** Ticks of the match per second of `VfxFrame.dt`. */
export const TICKS_PER_SECOND = 15;
export function clamp01(value: number): number {
    return value < 0 ? 0 : value > 1 ? 1 : value;
}
export function smooth(from: number, to: number, value: number): number {
    const share = clamp01((value - from) / (to - from));
    return share * share * (3 - 2 * share);
}
