import type { Flow } from "../terrain/paint/LandAir";
import { AirKind, TRAIL, TRAIL_SIZE, type AirSource } from "./AirSource";
import { clamp, soft } from "./shapes";
/** Radii of the nozzle up to which a free jet keeps its speed in the middle, from there on it gets slower with the distance (6.2 widths / distance). */
const JET_CORE = 12.4;
/** The speed across it follows a bell that gets wider by this share of its way: its edge lies 12 degrees outwards. */
const JET_BELL = 0.107;
/** Squares of its width up to which it is felt aside. */
const JET_WIDTHS = 4.8;
/** World units per second below which nobody feels it, and up to where it is looked at. */
const JET_FAINT = 70;
const JET_FAR = 3200;
/** Share of the speed of something that passes which the air right behind it keeps, and body lengths in which that gets less. */
const DRAGGED = 0.4;
const DRAG_LENGTH = 9;
/** Seconds until a trail has died down: behind a vehicle or a rocket, and behind wings. */
const TRAIL_SECONDS = 1.1;
const WING_SECONDS = 2.8;
/** Bodies from its middle up to where the air of a trail is felt, and spans for wings. */
const TRAIL_REACH = 2.6;
const WING_REACH = 2.3;
/** On the ground the two whirls run apart, slower and slower, until each is so many spans further out. */
const RUN_APART = 1;
/** Radius of the core of a whirl behind a wing, in spans. */
const VORTEX_CORE = 0.09;
/** Air above the fire of a whole house, 13.7 m/s. In life a burning car (5 MW) has 10 m/s and a house (30 to 50 MW) 16 (McCaffrey: 1.9 * kW^0.2). */
const HOT_RISE = 700;
const HOT_CURVE = 0.25;
/** What it draws in along the ground at its edge, 5 m/s for a house, and radii up to where that is felt. */
const HOT_DRAFT = 260;
export const HEAT_REACH = 5;
/** Radii up to where the air gets faster above it, from where it gets slower, and where the column ends. */
const HOT_RISING = 2;
const HOT_SLOWING = 4;
const HOT_TOP = 14;
/** A column of hot air gets wider by this share of its height. */
const HOT_SPREAD = 0.12;
/** How much of the speed around a whirl points to its middle near the ground, and height up to where that is so. */
const WHIRL_INFLOW = 0.45;
const INFLOW_HEIGHT = 700;
/** From half of its height on it rises less and less and spreads out by this share of its speed, and so much above its top nothing is left of it. */
const WHIRL_OUTFLOW = 0.3;
const WHIRL_END = 1.3;
/** World units up to which a jet is felt. */
export const getJetReach = (speed: number, radius: number): number => Math.min(JET_FAR, (JET_CORE * radius * Math.max(0, speed)) / JET_FAINT);
/** World units from the middle of a jet up to where it is felt, at a place on its way. */
export const getJetWidth = (radius: number, along: number): number => 2.2 * Math.hypot(radius, JET_BELL * along);
/** Adds the gas of an engine. */
export function blowJet(source: AirSource, x: number, y: number, z: number, flow: Flow): boolean {
    const dx = x - source.x, dy = y - source.y, dz = z - source.z, { dirX, dirY, dirZ, radius, reach } = source;
    const along = dx * dirX + dy * dirY + dz * dirZ;
    if (along <= -radius || along >= reach) {
        return false;
    }
    const wide = radius * radius + (JET_BELL * along) ** 2, aside = Math.max(0, dx * dx + dy * dy + dz * dz - along * along) / wide;
    if (aside >= JET_WIDTHS) {
        return false;
    }
    const way = along / (JET_CORE * radius), share = along / reach;
    // The bell ends where it is hardly felt, without a step.
    const speed = source.speed * source.strength * Math.exp(-aside) * (1 - (aside / JET_WIDTHS) ** 2) * (1 - share * share) * clamp(1 + along / radius)
        / Math.sqrt(Math.sqrt(1 + way * way * way * way));
    flow.x += dirX * speed;
    flow.y += dirY * speed;
    flow.z += dirZ * speed;
    return true;
}
const secondsOf = (source: AirSource): number => (source.span ? WING_SECONDS : TRAIL_SECONDS);
/** World units from the middle of a trail up to where it is felt. */
export const getTrailReach = ({ span, radius }: AirSource): number => Math.max(TRAIL_REACH * radius, WING_REACH * span);
/** The way of something that passes: every now and then a new place, all of them get older and vanish. @returns False when nothing is left */
export function advanceTrail(source: AirSource, dt: number, isTold: boolean): boolean {
    const trail = (source.trail ??= new Float32Array(TRAIL * TRAIL_SIZE)), seconds = secondsOf(source);
    for (let i = 0; i < source.count; i++) {
        trail[i * TRAIL_SIZE + 3] += dt;
    }
    // The first place moves along with it, the ones behind it stay.
    if (isTold) {
        if (!source.count || trail[TRAIL_SIZE + 3] > seconds / (TRAIL - 2) || source.count === 1) {
            const shift = Math.min(source.count, TRAIL - 1);
            trail.copyWithin(TRAIL_SIZE, 0, shift * TRAIL_SIZE);
            source.count = shift + 1;
        }
        trail[0] = source.x;
        trail[1] = source.y;
        trail[2] = source.z;
        trail[3] = 0;
        trail[4] = source.floor;
    }
    while (source.count && trail[(source.count - 1) * TRAIL_SIZE + 3] >= seconds) {
        source.count--;
    }
    return source.count > 0;
}
/**
 * Adds what follows something that has passed: the air that it drags along, and behind wings the two whirls that carry them. Those turn
 * down between each other and up outside, so they sink, and when they reach the ground they run apart.
 */
export function blowTrail(source: AirSource, x: number, y: number, z: number, flow: Flow): boolean {
    const { trail, count, span } = source;
    if (!trail || count < 2) {
        return false;
    }
    const seconds = secondsOf(source);
    // The place of the trail that is closest, seen from above.
    let nearest = Infinity, at = 0, part = 0;
    for (let i = 0; i < count - 1; i++) {
        const from = i * TRAIL_SIZE, to = from + TRAIL_SIZE;
        const wayX = trail[to] - trail[from], wayZ = trail[to + 2] - trail[from + 2], length = wayX * wayX + wayZ * wayZ;
        const share = length > 0 ? clamp(((x - trail[from]) * wayX + (z - trail[from + 2]) * wayZ) / length) : 0;
        const dx = x - trail[from] - wayX * share, dz = z - trail[from + 2] - wayZ * share, far = dx * dx + dz * dz;
        if (far < nearest) {
            nearest = far;
            at = from;
            part = share;
        }
    }
    const reach = getTrailReach(source), next = at + TRAIL_SIZE;
    if (nearest >= reach * reach) {
        return false;
    }
    const wayX = trail[at] - trail[next], wayY = trail[at + 1] - trail[next + 1], wayZ = trail[at + 2] - trail[next + 2];
    const way = Math.hypot(wayX, wayY, wayZ), took = Math.max(0.001, trail[next + 3] - trail[at + 3]);
    if (way < 0.5) {
        return false;
    }
    // Written out: a function in here would put every number of the search above on the heap.
    const age = trail[at + 3] + (trail[next + 3] - trail[at + 3]) * part, middleY = trail[at + 1] + (trail[next + 1] - trail[at + 1]) * part, high = y - middleY, fade = 1 - age / seconds, end = 1 - nearest / (reach * reach);
    if (fade <= 0) {
        return false;
    }
    const wide = source.radius * (1 + 1.5 * age), drag = DRAGGED * fade * fade * end * source.power * Math.exp(-(nearest + high * high) / (wide * wide))
        / (1 + ((age * way) / took / (DRAG_LENGTH * source.radius)) ** 0.67) / took;
    flow.x += wayX * drag;
    flow.y += wayY * drag;
    flow.z += wayZ * drag;
    if (span) {
        const level = Math.hypot(wayX, wayZ) || 1, sideX = -wayZ / level, sideZ = wayX / level;
        const middleX = trail[at] + (trail[next] - trail[at]) * part, middleZ = trail[at + 2] + (trail[next + 2] - trail[at + 2]) * part;
        const aside = (x - middleX) * sideX + (z - middleZ) * sideZ, floor = trail[at + 4] + (trail[next + 4] - trail[at + 4]) * part;
        // They sink with the speed that each gives the other.
        const sunk = (source.lift / (2 * Math.PI * span)) * age, room = Math.max(0, middleY - floor - 0.35 * span), drop = Math.min(sunk, room);
        const half = span * (0.5 + RUN_APART * (1 - Math.exp((drop - sunk) / (RUN_APART * span)))), middle = middleY - drop, core = (VORTEX_CORE * span) ** 2 * (1 + 2 * age);
        const force = (source.lift / (2 * Math.PI)) * fade * end * soft(0, 0.12, age) * source.power;
        const above = y - middle, mirrored = y - 2 * floor + middle;
        let along = 0, up = 0;
        for (let side = -1; side <= 1; side += 2) {
            const from = aside - side * half, turn = (side * force) / (from * from + above * above + core), back = (side * force) / (from * from + mirrored * mirrored + core);
            // The ground sends back what goes down, as if the same whirls turned the other way below it.
            up += (turn - back) * from;
            along += back * mirrored - turn * above;
        }
        flow.x += sideX * along;
        flow.y += up;
        flow.z += sideZ * along;
    }
    return true;
}
/**
 * Numbers per source in the list that `writeBounds` fills. Seen from above it lies around a line: where that begins, its way divided by the
 * square of its length, its way, and the square of how far from it anything is felt. Then the lowest and the highest place.
 */
export const BOUNDS = 9;
/** Sources are told anew in the middle of a frame, and nobody goes further than this in one. */
const LEEWAY = 32;
/**
 * Writes down outside of which place nothing of a source is felt. Thousands of things ask in every frame, and most of what lies in the
 * same neighbourhood does not reach them.
 */
export function writeBounds(source: AirSource, windX: number, windZ: number, bounds: Float64Array, index: number): void {
    const { radius, reach } = source;
    let { x, z, y: low, y: high } = source, far = Infinity, wayX = 0, wayZ = 0;
    switch (source.kind) {
        case AirKind.Wash:
            far = reach + LEEWAY;
            wayX = source.lagX;
            wayZ = source.lagZ;
            low = -Infinity;
            high = Infinity;
            break;
        case AirKind.Blast:
            far = reach + LEEWAY;
            low -= far;
            high += far;
            break;
        case AirKind.Jet: {
            const rise = source.dirY * reach;
            far = Math.sqrt(JET_WIDTHS * (radius * radius + (JET_BELL * reach) ** 2)) + radius + LEEWAY;
            wayX = source.dirX * reach;
            wayZ = source.dirZ * reach;
            low += Math.min(0, rise) - far;
            high += Math.max(0, rise) + far;
            break;
        }
        case AirKind.Wake: {
            const { trail, count } = source;
            low = -Infinity;
            high = Infinity;
            if (trail && count) {
                const last = (count - 1) * TRAIL_SIZE;
                x = trail[last];
                z = trail[last + 2];
                wayX = trail[0] - x;
                wayZ = trail[2] - z;
                const length = wayX * wayX + wayZ * wayZ;
                let aside = 0;
                for (let i = TRAIL_SIZE; i < last; i += TRAIL_SIZE) {
                    const dx = trail[i] - x, dz = trail[i + 2] - z, share = length > 0 ? clamp((dx * wayX + dz * wayZ) / length) : 0;
                    aside = Math.max(aside, (dx - wayX * share) ** 2 + (dz - wayZ * share) ** 2);
                }
                far = Math.sqrt(aside) + getTrailReach(source) + LEEWAY;
            }
            break;
        }
        case AirKind.Heat: {
            const top = HOT_TOP * radius, slow = (top / Math.max(80, 0.7 * source.speed)) * 0.7;
            wayX = windX * slow;
            wayZ = windZ * slow;
            // The wind may change until somebody asks.
            far = Math.max(reach, 2.2 * (0.8 * radius + HOT_SPREAD * top)) + 0.05 * Math.sqrt(wayX * wayX + wayZ * wayZ) + LEEWAY;
            low -= radius + LEEWAY;
            high += top + LEEWAY;
            break;
        }
        default:
            low = -Infinity;
            high = Infinity;
    }
    const at = index * BOUNDS, length = wayX * wayX + wayZ * wayZ, share = length > 0 ? 1 / length : 0;
    bounds[at] = x;
    bounds[at + 1] = z;
    bounds[at + 2] = wayX * share;
    bounds[at + 3] = wayZ * share;
    bounds[at + 4] = wayX;
    bounds[at + 5] = wayZ;
    bounds[at + 6] = far * far;
    bounds[at + 7] = low;
    bounds[at + 8] = high;
}
/** World units per second above a fire. @param power 1 = a whole house, the stem of a nuclear cloud has 5 */
export const getHotRise = (power: number): number => HOT_RISE * Math.max(0, power) ** HOT_CURVE;
/** World units a column of hot air is carried away by the wind on its way up, for the map of sources. */
export const getHotTop = (source: AirSource): number => HOT_TOP * source.radius;
/** Adds the column of hot air above a fire, bent by the wind, and what comes in along the ground to take its place. */
export function blowHeat(source: AirSource, x: number, y: number, z: number, windX: number, windZ: number, flow: Flow): boolean {
    const { radius, speed } = source, high = Math.max(0, y - source.y), top = HOT_TOP * radius;
    if (high >= top || y < source.y - radius) {
        return false;
    }
    const slow = (high / Math.max(80, 0.7 * speed)) * 0.7, wayX = x - source.x - windX * slow, wayZ = z - source.z - windZ * slow;
    const far = Math.sqrt(wayX * wayX + wayZ * wayZ), wide = 0.8 * radius + HOT_SPREAD * high, aside = far / wide;
    let isFelt = false;
    if (aside < 2.2) {
        const share = high / radius, rise = soft(0, HOT_RISING, share) * (share > HOT_SLOWING ? Math.cbrt(HOT_SLOWING / share) : 1) * (1 - soft(0.6, 1, high / top));
        flow.y += speed * source.strength * rise * Math.exp(-aside * aside) * (1 - (aside / 2.2) ** 4);
        isFelt = true;
    }
    if (far < source.reach && high < 3 * radius) {
        const near = (1 - far / source.reach) * (1 - high / (3 * radius)) ** 2 * clamp((y - source.y) / radius + 1);
        const draft = (HOT_DRAFT / HOT_RISE) * speed * source.strength * Math.min(far / radius, radius / Math.max(1, far)) * near;
        flow.x -= (wayX / Math.max(1, far)) * draft;
        flow.z -= (wayZ / Math.max(1, far)) * draft;
        isFelt = true;
    }
    return isFelt;
}
/**
 * Adds air that turns around a middle, runs into it near the ground and goes up there. Around the wall it is fastest and gets slower with
 * the distance, as in every whirl of nature (Burgers), against the clock seen from above when `speed` is above 0.
 * @param wall Radius where it is fastest, @param rise World units per second upwards in the middle, @param top World units above the ground where it ends
 */
export function blowWhirl(dx: number, dz: number, high: number, wall: number, reach: number, speed: number, rise: number, top: number, flow: Flow): boolean {
    const far = Math.sqrt(dx * dx + dz * dz);
    if (far >= reach || high >= top * WHIRL_END) {
        return false;
    }
    const way = far / wall, share = far / reach, end = (1 - share * share) * (1 - soft(top, top * WHIRL_END, high)), upper = soft(top / 2, top, high);
    if (far > 0.01) {
        const around = (speed * 1.4 * (1 - Math.exp(-1.256 * way * way)) * end) / (way * far);
        const inwards = Math.abs(around) * soft(0.4, 1.2, way) * (WHIRL_INFLOW * (1 - soft(0, INFLOW_HEIGHT, high)) - WHIRL_OUTFLOW * upper);
        flow.x += dz * around - dx * inwards;
        flow.z += -dx * around - dz * inwards;
    }
    flow.y += rise * (1 - share) * (1 - share) * (1 - upper);
    return true;
}
/** GLSL: `whirlAround(way, high, whirl, forces)`, the same. `whirl`: x, z, reach, strength, `forces`: speed, rise, radius of the wall as a share of the reach, top. */
export const WHIRL_SHADER = `
vec3 whirlAround(vec3 p, float high, vec4 whirl, vec4 forces) {
    vec2 way = p.xz - whirl.xy;
    float far = length(way), share = far / whirl.z;
    if (share >= 1.0 || high >= forces.w * ${WHIRL_END}) {
        return vec3(0.0);
    }
    float walls = max(share / forces.z, 0.001), upper = smoothstep(forces.w * 0.5, forces.w, high);
    float around = forces.x * whirl.w * 1.4 * (1.0 - exp(-1.256 * walls * walls)) * (1.0 - share * share) * (1.0 - smoothstep(forces.w, forces.w * ${WHIRL_END}, high)) / walls;
    float inwards = abs(around) * smoothstep(0.4, 1.2, walls) * (${WHIRL_INFLOW} * (1.0 - smoothstep(0.0, ${INFLOW_HEIGHT}.0, high)) - ${WHIRL_OUTFLOW} * upper);
    vec2 to = way / max(far, 0.01);
    return vec3(to.y * around - to.x * inwards, forces.y * whirl.w * (1.0 - share) * (1.0 - share) * (1.0 - upper), -to.x * around - to.y * inwards);
}`;
