import type { Timeline } from "../combat/Timeline";
import type { VfxContext, VfxFrame } from "../core/VfxContext";
import type { MotionModule } from "../motion/MotionModule";
import type { HitMark, HitState, TargetState } from "./HitState";
import type { HitSurfaces } from "./HitSurfaces";
import type { HitParticles } from "./HitParticles";
import type { Hangings } from "./Hangings";
import type { MarkLayer } from "./MarkLayer";
import type { MatterPieces } from "./MatterPieces";
import type { ModelMarks } from "./model/ModelMarks";
import type { WoundCoats } from "./model/WoundCoats";
import type { HitTarget } from "./matchTypes";
import type { Blow } from "./MatchBlows";
/** What the hits on units, buildings and soldiers have in common. */
export interface HitTools {
    readonly ctx: VfxContext;
    readonly types: HitParticles;
    readonly hits: HitState;
    readonly surfaces: HitSurfaces;
    readonly motion: MotionModule;
    readonly timeline: Timeline;
    /** Marks on the pictures of the classic view. */
    readonly layer: MarkLayer;
    /** Marks on the models of the 3D view. */
    readonly coats: ModelMarks;
    readonly wounds: WoundCoats;
    /** What breaks out of the models of the 3D view, and what hangs in shreds from them. */
    readonly pieces: MatterPieces;
    readonly hangings: Hangings;
}
/** How one kind of target answers to its hits. */
export interface Reactions {
    strike(blow: Blow, state: TargetState): void;
    /** Leaves marks of hits that nobody has seen. */
    wear(target: HitTarget, count: number): void;
    /** Shows that somebody repairs the places of these marks. */
    mend?(target: HitTarget, marks: readonly HitMark[]): void;
    /** Draws the marks and what they do. Call it once per frame. */
    update(target: HitTarget, state: TargetState, frame: VfxFrame): void;
    /** Whether nothing of it moves by itself after an update, so that it need not be drawn anew in every frame. */
    rests?(target: HitTarget, state: TargetState): boolean;
}
