import type { LampSink } from "../../core/LampLight";
import type { ModelPlaces } from "../../core/ModelPlaces";
import type { OpenWater } from "../../core/OpenWater";
import type { VfxContext } from "../../core/VfxContext";
/** The tools of the effects, with those that belong to water and to the 3D view. */
export type VoltContext = VfxContext & {
    readonly water: OpenWater;
    readonly models: ModelPlaces;
    readonly lamps?: Set<{ light(sink: LampSink): void }>;
};
