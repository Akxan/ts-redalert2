import type { Flow } from "../terrain/paint/LandAir";
import { RAYS, type AirSource } from "./AirSource";
import { clamp, soft } from "./shapes";
/**
 * World units per second at which the front of an explosion runs out in the beginning. In life it is as fast as sound at least,
 * 17500, so that it would be over in one frame. Here it is seven times slower, for the eye.
 */
const FRONT_SPEED = 2600;
/** Share of that which is lost on its way. */
const SLOWING = 0.8;
/**
 * Air right behind the front where the fireball ends. In life 130 m/s and more (a pressure of 10 psi). It pushes as long as the front
 * needs to pass, so here seven times longer, and with the square of its speed: 130 / sqrt(7) = 47 m/s give a thing the same push.
 */
const BLAST_WIND = 2400;
/** Radii of the fireball that it reaches, and how it gets weaker on the way. In life 5 psi break walls at two radii and 1 psi breaks windows at six. */
export const BLAST_REACH = 7;
const FADING = 1.6;
/** World units from its beginning to the moment when the push ends, and what each unit of its way adds: a front gets longer the further it runs. */
export const FRONT_LENGTH = 46;
export const FRONT_GROWTH = 0.22;
/** In these lengths: where it is felt first, where it pushes most, and where the pull back is strongest and where it ends. */
const LEAD = 0.35;
const CREST = 0.1;
const PULL = [1, 1.4, 2.4] as const;
/** The air that is sucked back into the hole: slower than the push, but longer. */
const PULL_SPEED = 0.22;
/** Near the ground it throws things up as well. */
const LIFT = 0.15;
/** Radii of the fireball between which it gets hold of things: what is inside is the explosion itself and flies as it was thrown. */
const INSIDE = [0.25, 1] as const;
/** Fireballs from this radius on pull longer, and how much longer that of a nuclear bomb does: its cloud drags the air in as it rises. */
const GREAT = [400, 1400] as const;
const LONGER = 2.2;
/** World units between two looks for a wall and up to where they go on, height above the middle from which on something is in the way, and how sharp the edge of its shadow is. */
const STEP = 96;
const LOOKED_UP = 2600;
const IN_THE_WAY = 40;
const SHADOW_EDGE = 90;
/** Share of the push that a wall takes, and heights of the wall behind it at which the front has closed again. */
const SHADOW = 0.78;
const CLOSED = [1, 8] as const;
/** What the front has to know of the land. */
export interface Skyline {
    /** Height of the ground or of the roof at a place. */
    topY(x: number, z: number): number;
}
/** Places in `AirSource.hot`. */
const enum Front {
    X, Y, Z, Inner, Outer, Way, PerLength, Speed, Pull, PerRadius, IsWalled
}
export function startFront(source: AirSource, radius: number, pull?: number): void {
    source.radius = radius;
    source.reach = radius * BLAST_REACH;
    source.speed = BLAST_WIND;
    source.front = source.before = radius * 0.4;
    source.pull = pull ?? 1 + LONGER * soft(GREAT[0], GREAT[1], radius);
    source.traced = 0;
    source.slopes ??= new Float32Array(RAYS);
    source.walls ??= new Float32Array(RAYS);
    source.slopes.fill(0);
    source.walls.fill(0);
    source.hot[Front.IsWalled] = 0;
    describe(source);
}
/** @returns False when it is over */
export function advanceFront(source: AirSource, dt: number, land?: Skyline): boolean {
    const share = source.front / source.reach;
    source.before = source.front;
    source.front += FRONT_SPEED * (1 - SLOWING * share) * dt;
    source.strength = clamp(1 - source.front / source.reach) ** FADING;
    if (land) {
        trace(source, land);
    }
    describe(source);
    return source.front < source.reach;
}
/** What `blowFront` needs, once per frame. */
function describe(source: AirSource): void {
    const { hot, front, reach } = source;
    hot[Front.X] = source.x;
    hot[Front.Y] = source.y;
    hot[Front.Z] = source.z;
    hot[Front.Inner] = getFrontStart(source) ** 2;
    hot[Front.Outer] = Math.min(reach, getFrontEnd(source)) ** 2;
    hot[Front.Way] = front;
    hot[Front.PerLength] = 1 / lengthOf(front);
    hot[Front.Speed] = source.speed * source.strength;
    hot[Front.Pull] = source.pull;
    hot[Front.PerRadius] = 1 / source.radius;
}
/** Length of the push of a front that has come so far. */
const lengthOf = (front: number): number => FRONT_LENGTH + FRONT_GROWTH * front;
/** The ring on the ground in which it is felt, from its middle. */
export const getFrontStart = (source: AirSource): number =>
    Math.max(0, source.front - lengthOf(source.front) * (1 + (PULL[2] - 1) * source.pull));
export const getFrontEnd = (source: AirSource): number => source.front + lengthOf(source.front) * LEAD;
/** Finds out which walls, houses and cliffs stand in its way, as far as it has come. */
function trace(source: AirSource, land: Skyline): void {
    const slopes = source.slopes!, walls = source.walls!, end = Math.min(source.reach, LOOKED_UP, getFrontEnd(source) + STEP);
    if (source.traced >= end) {
        return;
    }
    // What goes off inside of a house or on its wall breaks out there, and the rest of the house keeps it away from the other side.
    const isInside = land.topY(source.x, source.z) > source.y + IN_THE_WAY;
    for (; source.traced < end; source.traced += STEP) {
        const far = source.traced + STEP;
        if (isInside && far <= source.radius) {
            continue;
        }
        for (let ray = 0; ray < RAYS; ray++) {
            const angle = (ray / RAYS) * Math.PI * 2;
            const rise = land.topY(source.x + Math.cos(angle) * far, source.z + Math.sin(angle) * far) - source.y - IN_THE_WAY;
            if (rise > slopes[ray] * far) {
                slopes[ray] = rise / far;
                walls[ray] = far;
                source.hot[Front.IsWalled] = 1;
            }
        }
    }
}
/** 0 to 1, how much a wall on this ray keeps away from a place behind it. */
function shadowOf(source: AirSource, ray: number, far: number, rise: number): number {
    const slope = source.slopes![ray], wall = source.walls![ray];
    if (slope <= 0 || far <= wall) {
        return 0;
    }
    const below = slope * far + IN_THE_WAY - rise;
    return below <= 0 ? 0 : clamp(below / SHADOW_EDGE) * (1 - 0.8 * soft(CLOSED[0], CLOSED[1], (far - wall) / (slope * wall + IN_THE_WAY)));
}
/** The share of the push that gets around the walls, 0 to 1. */
export function getOpenness(source: AirSource, dx: number, dy: number, dz: number): number {
    if (!source.slopes) {
        return 1;
    }
    const turn = ((Math.atan2(dz, dx) / (Math.PI * 2) + 1) % 1) * RAYS, ray = Math.floor(turn), share = turn - ray, far = Math.sqrt(dx * dx + dz * dz);
    const shadow = shadowOf(source, ray % RAYS, far, dy) * (1 - share) + shadowOf(source, (ray + 1) % RAYS, far, dy) * share;
    return 1 - SHADOW * shadow;
}
/** Air in the front, 1 = its strongest push outwards and below 0 back to the middle. @param behind How far the front has gone past, in lengths of its push */
export function getPush(behind: number, pull = 1): number {
    if (behind <= -LEAD) {
        return 0;
    }
    if (behind < CREST) {
        return soft(-LEAD, CREST, behind);
    }
    if (behind < PULL[0]) {
        const left = (PULL[0] - behind) / (PULL[0] - CREST);
        return left * left * (1.4 - 0.4 * left);
    }
    const back = PULL[0] + (behind - PULL[0]) / pull;
    return back >= PULL[2] ? 0 : -PULL_SPEED * (back < PULL[1] ? soft(PULL[0], PULL[1], back) : 1 - soft(PULL[1], PULL[2], back));
}
/** GLSL: `frontPush(way, front, pull)`, the same as `getPush` for a place at this distance from the middle of a front that has come so far. */
export const FRONT_SHADER = `
float frontPush(float way, float front, float pull) {
    float behind = (front - way) / (${FRONT_LENGTH.toFixed(1)} + ${FRONT_GROWTH} * front);
    if (behind < ${PULL[0].toFixed(1)}) {
        float left = clamp((${PULL[0].toFixed(1)} - behind) / ${(PULL[0] - CREST).toFixed(2)}, 0.0, 1.0);
        return behind < ${CREST} ? smoothstep(-${LEAD}, ${CREST}, behind) : left * left * (1.4 - 0.4 * left);
    }
    float back = ${PULL[0].toFixed(1)} + (behind - ${PULL[0].toFixed(1)}) / max(pull, 0.1);
    return -${PULL_SPEED} * smoothstep(${PULL[0].toFixed(1)}, ${PULL[1]}, back) * (1.0 - smoothstep(${PULL[1]}, ${PULL[2]}, back));
}`;
/** GLSL: `blastAround(p, front, middle, forces)`, the same as `blowFront` but for the walls in its way. Expects `FRONT_SHADER`. */
export const BLAST_SHADER = `
vec3 blastAround(vec3 p, float front, vec4 middle, vec4 forces) {
    vec3 way = p - middle.xyz;
    float far = length(way), push = frontPush(far, front, forces.w);
    float speed = forces.z * push * smoothstep(${INSIDE[0]}, ${INSIDE[1].toFixed(1)}, far / forces.x);
    way /= max(far, 1.0);
    return vec3(way.x, max(0.0, way.y) + (push > 0.0 ? ${LIFT} : 0.0), way.z) * speed;
}`;
/** Adds the air of an explosion. @returns False where its front is not */
export function blowFront(source: AirSource, x: number, y: number, z: number, flow: Flow): boolean {
    const { hot } = source, dx = x - hot[Front.X], dy = y - hot[Front.Y], dz = z - hot[Front.Z], square = dx * dx + dy * dy + dz * dz;
    if (square >= hot[Front.Outer] || square < hot[Front.Inner]) {
        return false;
    }
    const far = Math.sqrt(square), push = getPush((hot[Front.Way] - far) * hot[Front.PerLength], hot[Front.Pull]);
    if (!push) {
        return false;
    }
    const open = hot[Front.IsWalled] ? getOpenness(source, dx, dy, dz) : 1;
    const speed = hot[Front.Speed] * push * open * soft(INSIDE[0], INSIDE[1], far * hot[Front.PerRadius]), way = speed / Math.max(1, far);
    flow.x += dx * way;
    // Nothing goes down into the ground, it is thrown back from there.
    flow.y += Math.max(0, dy) * way + (push > 0 ? LIFT * speed : 0);
    flow.z += dz * way;
    return true;
}
/** 0 to 1, how much of a front passes right there. */
export function getShock(source: AirSource, x: number, y: number, z: number): number {
    const dx = x - source.x, dy = y - source.y, dz = z - source.z;
    const way = Math.abs(source.front - Math.sqrt(dx * dx + dy * dy + dz * dz)) / lengthOf(source.front);
    return way >= 1 ? 0 : (1 - way) * source.strength * getOpenness(source, dx, dy, dz);
}
