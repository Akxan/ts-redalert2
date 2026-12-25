import type { AirField, Flow } from "../air/AirField";
import type { AirSource } from "../air/AirSource";
import { FRONT_GROWTH, FRONT_LENGTH } from "../air/front";
/** Where a front pushes most: behind its beginning, in its lengths. See `air/front.ts`. */
const CREST = 0.1;
/**
 * The air at the strongest moment of a front that passes a place in this frame. Asked at the place itself the answer would hang on
 * when just the frame was, and the snow would show rings. Writes to `flow` and returns it.
 */
export function readCrest(air: AirField, blast: Readonly<AirSource>, x: number, y: number, z: number, flow: Flow): Flow {
    const wayX = x - blast.x, wayZ = z - blast.z, crest = Math.max(0, blast.front - CREST * (FRONT_LENGTH + FRONT_GROWTH * blast.front)), share = crest / Math.max(1, Math.hypot(wayX, wayZ));
    flow.x = flow.y = flow.z = 0;
    air.sourcesAt(blast.x + wayX * share, y, blast.z + wayZ * share, flow);
    return flow;
}
