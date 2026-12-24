import type { VfxRandom } from "../../core/VfxRandom";
import { directions } from "../solid/directions";
import { CHAR } from "../solid/paints";
import { Solid } from "../solid/Solid";
/** Voxels from one ring of the frame to the next, and between the bars along it. */
const RING_DISTANCE = 9;
const BARS = 10;
/** Half the thickness of a rib. */
const RIB = 0.85;
/** Voxels between the skin and the frame below it. */
const DEPTH = 1.5;
/** Whatever is this close to the usual distance from the axis belongs to the skin. */
const SKIN = 2.4;
/** Tones of the ribs before light falls on them. */
const RIB_TONE = CHAR + 2;
/** Fire never eats what has this grain. */
const LASTING = 255;
const MAX_REACH = 96;
/**
 * An airship with ribs below its skin. As it is eaten, the fire runs over the skin from one place to both ends and leaves the frame.
 * @param start Where it begins, as a share of half the length: -1 = the tail, 1 = the nose
 */
export function frameHull(solid: Solid, start: number, random: VfxRandom): Solid {
    const { places, facings, paints, grain, glow, set, count, half } = solid;
    const axis = findAxis(solid);
    const distance = (i: number) => Math.hypot(places[i * 3 + 1], places[i * 3 + 2] - axis);
    const radii = findRadii(solid, distance);
    const slice = (i: number) => Math.round(places[i * 3] + half[0]);
    const phase = random.next() * RING_DISTANCE;
    const isRib = (i: number) => {
        const bar = ((Math.atan2(places[i * 3 + 2] - axis, places[i * 3 + 1]) / (Math.PI * 2)) * BARS + BARS) % 1;
        const ring = (places[i * 3] + half[0] + phase) % RING_DISTANCE;
        return Math.min(ring, RING_DISTANCE - ring) < RIB || (Math.min(bar, 1 - bar) * Math.PI * 2 * distance(i)) / BARS < RIB;
    };
    const skin: number[] = [];
    const ribs: number[] = [];
    for (let i = 0; i < count; i++) {
        if (Math.abs(distance(i) - radii[slice(i)]) < SKIN) {
            skin.push(i);
            if (isRib(i)) {
                ribs.push(i);
            }
        }
    }
    const total = count + ribs.length;
    const framed = {
        places: extend(new Float32Array(total * 3), places), facings: extend(new Uint8Array(total), facings), paints: extend(new Uint8Array(total), paints),
        grain: new Uint8Array(total).fill(LASTING), glow: extend(new Uint8Array(total), glow),
    };
    const farthest = half[0] * (1 + Math.abs(start));
    for (const i of skin) {
        const way = Math.abs(places[i * 3] - start * half[0]) / farthest;
        framed.grain[i] = Math.min(LASTING - 1, 12 + way * 196 + (grain[i] / 255) * 46);
    }
    ribs.forEach((from, n) => {
        const to = count + n;
        for (let k = 0; k < 3; k++) {
            framed.places[to * 3 + k] = places[from * 3 + k] - directions[facings[from] * 3 + k] * DEPTH;
        }
        framed.facings[to] = facings[from];
        framed.paints[to] = RIB_TONE;
        framed.glow[to] = 60 + grain[from] * 0.6;
    });
    return new Solid(framed.places, framed.facings, framed.paints, framed.grain, framed.glow, set);
}
/** Height at which the hull is widest, from the centre. */
function findAxis({ places, count, half }: Solid): number {
    let sum = 0;
    let weights = 0;
    for (let i = 0; i < count; i++) {
        if (Math.abs(places[i * 3]) < half[0] * 0.5) {
            // Only the outermost sides count.
            const weight = Math.pow(Math.abs(places[i * 3 + 1]) / half[1], 12);
            sum += places[i * 3 + 2] * weight;
            weights += weight;
        }
    }
    return weights ? sum / weights : 0;
}
/** Most common distance from the axis in each slice across the hull. Fins, engines and cabins are spread over many distances. */
function findRadii({ places, count, half }: Solid, distance: (voxel: number) => number): Float32Array {
    const slices = Math.ceil(half[0] * 2) + 2;
    const counts = new Uint16Array(slices * MAX_REACH);
    for (let i = 0; i < count; i++) {
        const slice = Math.round(places[i * 3] + half[0]);
        const reach = Math.min(MAX_REACH - 3, Math.floor(distance(i)));
        for (let next = Math.max(0, slice - 1); next <= Math.min(slices - 1, slice + 1); next++) {
            counts[next * MAX_REACH + reach]++;
            counts[next * MAX_REACH + reach + 1]++;
        }
    }
    const radii = new Float32Array(slices);
    for (let slice = 0; slice < slices; slice++) {
        const row = counts.subarray(slice * MAX_REACH, (slice + 1) * MAX_REACH);
        radii[slice] = row.indexOf(Math.max(...row)) + 0.5;
    }
    return radii;
}
function extend<T extends Float32Array | Uint8Array>(target: T, source: T): T {
    target.set(source);
    return target;
}
