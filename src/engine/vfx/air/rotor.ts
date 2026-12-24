import { METER } from "@/engine/view3d/things/proportions";
import type { Flow } from "../terrain/paint/LandAir";
import type { AirSource } from "./AirSource";
import { clamp, soft } from "./shapes";
/** Kilograms in a cubic metre of air. */
const DENSITY = 1.225;
/** Through the disc of a Black Hawk, 12.7 m/s: for rotors that do not say how much they carry. */
export const USUAL_DISC = 12.7 * METER;
/**
 * Below the blades the stream gets narrower and faster: 0.71 of the radius and twice the speed far down. In the mean of its way
 * it has this width in blades, and this speed in speeds through the disc.
 */
export const COLUMN = 0.84;
const COLUMN_SPEED = 1.41;
/** On the ground it turns and runs out faster than it came down: 25 to 30 m/s are measured below a Black Hawk, 40 to 45 below an Osprey. */
const RUSH_SPEED = 2.2;
/** Inside of the first width it comes down evenly, up to the second one it fades out. Both in columns, so that just as much air flows as below a sharp edge. */
const CORE = 0.8;
const EDGE = 1.1875;
/**
 * The layer that runs over the ground keeps its amount of air, so it gets slower with the distance. In life it stays together for
 * two to four blades, then it leaves the ground as a wall that rolls up and is drawn back in from above: that is what
 * wraps a machine in its own dust. A rest of it runs on for a while.
 */
const WALL = [2.9, 3.8] as const;
const REST = [3.4, 6] as const;
const WALL_SHARE = 0.6;
/** Columns up to which a wash is felt. */
export const WASH_END = REST[1];
/** What `readStream` finds where the layer is fastest. */
const PEAK = 0.904;
/** Height of that layer in blades, and how it grows for each column on its way. Half of it is as fast as at the ground. */
const LAYER = 0.8;
const THICKENING = 0.15;
/** Blades above the disc from where the air is drawn in. */
const SUCTION = 1.6;
/** Below a high hover the air that has left the ground turns back before it is as high as the blades: heights in blades between which it does, and the share that is gone then. */
const RIM = [2, 4.5] as const;
const RIM_LOSS = 0.85;
/** The stream turns with the blades by this share of its speed. */
const SWIRL = 0.18;
/** Blades of height up to which all of it arrives on the ground, where half of it is lost, and from where on nothing arrives. */
const FULL_HEIGHT = 1.5;
const HALF_HEIGHT = 3.5;
const LOST_HEIGHT = 10;
/** Speed of the machine in disc speeds at which it begins to outrun its own wash, 9 to 12 m/s in life, and at which nothing hits the ground any more. */
const OUTRUN = [1.3, 3] as const;
/** World units between two gusts in the layer, gusts per second that pass a place, and how much stronger the air is in them. */
export const WAVE_LENGTH = 190;
export const WAVE_RATE = 3.5;
const WAVE_FORCE = 0.3;
/** Seconds in which the foot of the wash follows the machine, and until it is felt that it got faster. */
const FOOT_SECONDS = 0.22;
const DRIFT_SECONDS = 0.18;
/** It never hangs further behind than this, in seconds and in blades. */
const MOST_FALL = 1.4;
const MOST_LAG = 5;
/**
 * World units per second at which the air has to go through a rotor that holds a machine in hover. A disc of the area A gives
 * the mass density * A * v per second twice the speed v, and that carries the weight: v = sqrt(weight / (2 * density * A)).
 * Black Hawk, 8.5 t on blades of 8.2 m: 12.7 m/s. Hind, 11.5 t on 8.7 m: 14. Osprey, 21.5 t on two rotors of 5.8 m: 20.
 */
export function getDiscSpeed(tons: number, blade: number, rotors = 1): number {
    return METER * Math.sqrt((tons * 9810) / (2 * DENSITY * rotors * Math.PI * blade * blade));
}
/**
 * The same in flight, 1 = as in hover: a rotor that always meets fresh air has to push it down less (Glauert).
 * @param pace Speed of the machine in disc speeds
 */
export function getInflow(pace: number): number {
    const half = (pace * pace) / 2;
    return Math.sqrt(Math.sqrt(1 + half * half) - half);
}
/** Share of the wash that arrives on the ground from this height. @param radius Of the blades, both in world units */
export function getGroundShare(height: number, radius: number): number {
    const high = Math.max(0, height) / Math.max(1, radius);
    return high >= LOST_HEIGHT ? 0 : (1 - (high / LOST_HEIGHT) ** 4) / (1 + (Math.max(0, high - FULL_HEIGHT) / HALF_HEIGHT) ** 2);
}
/** World units on the ground up to which a rotor is felt. */
export const getWashEnd = (radius: number): number => radius * COLUMN * WASH_END;
/** Share of the stream that has come down within a distance and has not gone up again, and how much of it comes down right there (below 0: up). */
let flux = 0;
let sink = 0;
function readStream(at: number): void {
    if (at < CORE) {
        flux = at * at;
        sink = 1;
    }
    else if (at < EDGE) {
        flux = CORE * CORE + (2 / (EDGE - CORE)) * ((EDGE * (at * at - CORE * CORE)) / 2 - (at * at * at - CORE * CORE * CORE) / 3);
        sink = (EDGE - at) / (EDGE - CORE);
    }
    else {
        const wall = clamp((at - WALL[0]) / (WALL[1] - WALL[0])), rest = clamp((at - REST[0]) / (REST[1] - REST[0]));
        flux = Math.max(0, 1 - WALL_SHARE * wall * wall * (3 - 2 * wall) - (1 - WALL_SHARE) * rest * rest * (3 - 2 * rest));
        sink = (-3 * ((WALL_SHARE * wall * (1 - wall)) / (WALL[1] - WALL[0]) + ((1 - WALL_SHARE) * rest * (1 - rest)) / (REST[1] - REST[0]))) / at;
    }
}
/** Speed of the air along the ground, 1 = where it is fastest. @param share Of the way up to where it ends */
export function getOutflow(share: number): number {
    const at = clamp(share) * WASH_END;
    if (at < 0.001) {
        return 0;
    }
    readStream(at);
    return flux / at / PEAK;
}
/**
 * GLSL: `outflowAt(share)`, the same as `getOutflow`, and `streamAt(at)`, the same as `readStream`: the share of the stream that runs out
 * at this distance in columns, and how much of it comes down there (below 0: goes up).
 */
export const OUTFLOW_SHADER = `
vec2 streamAt(float at) {
    if (at < ${CORE}) {
        return vec2(at * at, 1.0);
    }
    if (at < ${EDGE}) {
        return vec2(${(CORE * CORE).toFixed(4)} + ${(2 / (EDGE - CORE)).toFixed(4)} * (${EDGE} * (at * at - ${(CORE * CORE).toFixed(4)}) * 0.5 - (at * at * at - ${(CORE ** 3).toFixed(4)}) / 3.0), (${EDGE} - at) / ${(EDGE - CORE).toFixed(4)});
    }
    vec2 way = clamp((vec2(at) - vec2(${WALL[0].toFixed(1)}, ${REST[0].toFixed(1)})) / vec2(${(WALL[1] - WALL[0]).toFixed(2)}, ${(REST[1] - REST[0]).toFixed(2)}), 0.0, 1.0);
    vec2 share = vec2(${WALL_SHARE.toFixed(2)}, ${(1 - WALL_SHARE).toFixed(2)});
    return vec2(max(0.0, 1.0 - dot(share, way * way * (3.0 - 2.0 * way))), -3.0 * dot(share / vec2(${(WALL[1] - WALL[0]).toFixed(2)}, ${(REST[1] - REST[0]).toFixed(2)}), way * (1.0 - way)) / at);
}
float outflowAt(float share) {
    float at = clamp(share, 0.0, 1.0) * ${WASH_END.toFixed(1)};
    return streamAt(at).x / max(at, 0.001) * ${(1 / PEAK).toFixed(4)};
}`;
/** GLSL: `washAround(p, foot, top, forces, time)`, the same as `blowWash` but for its gusts. Expects `OUTFLOW_SHADER`. */
export const WASH_SHADER = `
vec3 washAround(vec3 p, vec2 foot, vec4 top, vec4 forces) {
    float above = (p.y - top.y) / (${SUCTION} * forces.x);
    if (above >= 1.0) {
        return vec3(0.0);
    }
    float high = max(0.0, p.y - top.w), fallen = top.y > top.w ? clamp((top.y - p.y) / (top.y - top.w), 0.0, 1.0) : 1.0;
    vec2 way = p.xz - mix(top.xz, foot, fallen);
    float far = length(way), at = far / (${COLUMN} * forces.x);
    if (at >= ${WASH_END.toFixed(1)}) {
        return vec3(0.0);
    }
    vec2 stream = streamAt(max(0.02, at));
    float low = clamp(high / (forces.x * (${LAYER} + ${THICKENING} * at)), 0.0, 1.0), lid = clamp(above, 0.0, 1.0), open = 1.0 - lid * lid * (3.0 - 2.0 * lid);
    float down = forces.y * mix(1.0, forces.y > 0.0 ? forces.z * ${(COLUMN_SPEED / RUSH_SPEED).toFixed(4)} / forces.y : 0.0, fallen);
    float rise = stream.y < 0.0 ? 1.0 - ${RIM_LOSS} * smoothstep(${RIM[0].toFixed(1)}, ${RIM[1].toFixed(1)}, high / forces.x) : 1.0;
    float out2 = stream.x / max(0.02, at) * (forces.z * ${(1 / PEAK).toFixed(4)} * (1.0 - low * low * (3.0 - 2.0 * low)) * open - down * ${((COLUMN * 6) / 2 / SUCTION).toFixed(4)} * lid * (1.0 - lid));
    float around = ${SWIRL} * (abs(out2) + down * max(0.0, stream.y) * at * (1.0 - lid));
    vec2 to = way / max(far, 0.01);
    return vec3(to.x * out2 - to.y * around, -down * stream.y * low * (2.0 - low * low * (2.0 - low)) * open * rise, to.y * out2 + to.x * around);
}`;
/** Moves a rotor on: how fast its air is, and where it arrives. `dirX` and `dirZ` are its speed. @param windX World units per second */
export function advanceWash(source: AirSource, dt: number, windX: number, windZ: number): void {
    const { radius, speed, strength } = source, height = Math.max(0, source.y - source.floor);
    const near = 1 - Math.exp(-dt / DRIFT_SECONDS);
    source.driftX += (source.dirX - source.driftX) * near;
    source.driftZ += (source.dirZ - source.driftZ) * near;
    const pace = Math.hypot(source.driftX, source.driftZ) / Math.max(1, speed);
    source.column = COLUMN_SPEED * speed * strength * getInflow(pace);
    source.rush = (RUSH_SPEED / COLUMN_SPEED) * source.column * getGroundShare(height, radius) * (1 - soft(OUTRUN[0], OUTRUN[1], pace));
    // The air has to fall first: what arrives now has left the blades where they were a moment ago.
    const fall = Math.min(MOST_FALL, height / Math.max(60, source.column)), follow = 1 - Math.exp(-dt / FOOT_SECONDS);
    const lagX = (windX - source.driftX) * fall, lagZ = (windZ - source.driftZ) * fall;
    const held = Math.min(1, (MOST_LAG * radius) / (Math.hypot(lagX, lagZ) || 1));
    source.lagX += (lagX * held - source.lagX) * follow;
    source.lagZ += (lagZ * held - source.lagZ) * follow;
    source.reach = getWashEnd(radius);
}
/**
 * Adds the air of a rotor: down through the blades, out over the ground, up again where it leaves the ground, and back in above
 * the blades. As much air goes round everywhere, only that the layer on the ground is thicker than that of the small
 * model, since the people and things in it are as large as in life.
 */
export function blowWash(source: AirSource, x: number, y: number, z: number, time: number, flow: Flow): boolean {
    const { radius, y: top, floor, column } = source, above = (y - top) / (SUCTION * radius);
    if (above >= 1) {
        return false;
    }
    const high = Math.max(0, y - floor), fallen = top > floor ? clamp((top - y) / (top - floor)) : 1;
    const wayX = x - source.x - source.lagX * fallen, wayZ = z - source.z - source.lagZ * fallen;
    const wide = COLUMN * radius, far = Math.sqrt(wayX * wayX + wayZ * wayZ), at = far / wide;
    if (at >= WASH_END) {
        return false;
    }
    readStream(Math.max(0.02, at));
    const layer = radius * (LAYER + THICKENING * at), low = clamp(high / layer), lid = clamp(above), open = 1 - lid * lid * (3 - 2 * lid);
    // The further down the more of the way through still air is felt.
    const kept = column > 0 ? (source.rush * COLUMN_SPEED) / (RUSH_SPEED * column) : 0, share = 1 + (kept - 1) * fallen;
    flow.y -= column * share * sink * low * (2 - low * low * (2 - low)) * open * (sink < 0 ? 1 - RIM_LOSS * soft(RIM[0], RIM[1], high / radius) : 1);
    // Along the ground, in gusts that run outwards.
    const wave = 1 + WAVE_FORCE * Math.sin(Math.PI * 2 * (far / WAVE_LENGTH - time * WAVE_RATE));
    const out = (flux / Math.max(0.02, at)) * ((source.rush / PEAK) * (1 - low * low * (3 - 2 * low)) * open * wave
        - ((column * share * COLUMN) / 2) * ((6 * lid * (1 - lid)) / SUCTION));
    const around = SWIRL * (Math.abs(out) + column * share * Math.max(0, sink) * at * (1 - lid));
    if (far > 0.01) {
        flow.x += (wayX * out - wayZ * around) / far;
        flow.z += (wayZ * out + wayX * around) / far;
    }
    return true;
}
