import type { LampSink } from "../../core/LampLight";
import type { ModelPlaces } from "../../core/ModelPlaces";
import type { OpenWater } from "../../core/OpenWater";
import type { VfxContext } from "../../core/VfxContext";
/** What carries a current: 0 and 1 are those of the match, see `Liquid`. */
export const SEEN = 2;
/** A cell that a current runs through. */
export interface Step {
    readonly tile: { readonly rx: number; readonly ry: number };
    readonly steps: number;
    readonly share: number;
    /** `SEEN` = the match knows nothing about it, but one sees something wet there: a crater full of water, blood. */
    readonly liquid: number;
}
/** What goes into the water, see `ConductionEvent`. */
export interface Surge {
    readonly source?: object;
    readonly position: { readonly x: number; readonly y: number; readonly z: number };
    readonly power: number;
    readonly path: readonly Step[];
    readonly hurt: readonly { readonly obj: any; readonly damage: number; readonly step: number }[];
}
/** The tools of the effects, with those that belong to water and to the 3D view. */
export type VoltContext = VfxContext & {
    readonly water: OpenWater;
    readonly models: ModelPlaces;
    readonly lamps?: Set<{ light(sink: LampSink): void }>;
};
