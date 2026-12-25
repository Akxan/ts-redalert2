import { viewFrame } from "../core/ViewFrame";
import { snowLand } from "./SnowLand";
/** Loose snow that runs over the ground: the way to the cell from which it comes, and how much of a groove it fills in a second. */
export interface TrackDrift {
    x: number;
    z: number;
    rate: number;
}
/** World units per second of wind that carries it, how much more brings the most, and seconds until that has filled one cell of a track. */
const CARRYING = 430;
const RANGE = 700;
const FILLING_SECONDS = 2.6;
const drift: TrackDrift = { x: 0, z: 0, rate: 0 };
/** Only for the 3D view. The same object with every call. */
export function readTrackDrift(wind: { readonly x: number; readonly z: number }): TrackDrift {
    const speed = Math.hypot(wind.x, wind.z), force = viewFrame.isSolid ? Math.min(1.4, Math.max(0, speed - CARRYING) / RANGE) * snowLand.powder : 0;
    drift.rate = force > 0.03 ? force / FILLING_SECONDS : 0;
    // Hardly along one of the axes: from the neighbour there, else from the one at the corner.
    drift.x = Math.abs(wind.x) > 0.38 * speed ? -Math.sign(wind.x) : 0;
    drift.z = Math.abs(wind.z) > 0.38 * speed ? -Math.sign(wind.z) : 0;
    return drift;
}
