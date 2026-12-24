import { Vector3 } from "three";
import { MASTER_COLORS, TEAM_START, TEAM_TONES } from "@/engine/view3d/model/MasterPalette";
import { teamTones } from "@/engine/view3d/material/PaletteTexture";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import { Pose } from "@/engine/view3d/model/Pose";
import type { Phase } from "@/engine/view3d/phase/Phase";
/** Places on the surface of a model, and what colour it has there. */
interface Samples {
    readonly count: number;
    readonly part: Uint8Array;
    /** Relative to the pivot of the part. */
    readonly place: Float32Array;
    /** Numbers in the master palette. */
    readonly color: Uint8Array;
}
/** Samples for every face of a cube on the hull. More of them find more cubes, and most find the same one. */
const PER_FACE = 3;
const MOST_SAMPLES = 2600;
/** Room for so many cubes along each axis on both sides of the middle. */
const SIDE = 32;
const LAYER = SIDE * SIDE;
const samplesOf = new WeakMap<LoadedModel, Map<string, Samples>>();
const restOf = new WeakMap<LoadedModel, Pose>();
const teamColors = new Map<number, Uint8Array>();
/** The numbers of all cubes that a hull runs through, three for each, and their colours. Overwritten by the next call of `findCubes`. */
export interface FoundCubes {
    count: number;
    readonly cells: Int8Array;
    /** Red, green, blue, 0..255. */
    readonly colors: Uint8Array;
}
export const MOST_CUBES = 900;
const found: FoundCubes = { count: 0, cells: new Int8Array(MOST_CUBES * 3), colors: new Uint8Array(MOST_CUBES * 3) };
const sums = new Float32Array(MOST_CUBES * 4);
const numberOf = new Int16Array(SIDE * LAYER).fill(-1);
const point = new Vector3();
/** Goes through places that are spread evenly over the hull of a figure: where they are in the world right now. @param step Way from one to the next, about */
export function walkHull(figure: Figure, step: number, visit: (place: Vector3) => void): void {
    const { part, place, count } = sample(figure.model, figure.state, step), { matrices: m } = poseOf(figure);
    for (let i = 0; i < count; i++) {
        const at = part[i] * 12, x = place[i * 3], y = place[i * 3 + 1], z = place[i * 3 + 2];
        if (m[at] || m[at + 1] || m[at + 2]) {
            point.set(m[at] * x + m[at + 1] * y + m[at + 2] * z + m[at + 3], m[at + 4] * x + m[at + 5] * y + m[at + 6] * z + m[at + 7], m[at + 8] * x + m[at + 9] * y + m[at + 10] * z + m[at + 11]);
            visit(point.multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place));
        }
    }
}
/** Figures without parts that move share the pose at rest. */
function poseOf(figure: Figure): Pose {
    if (figure.hasOwnPose) {
        return figure.pose;
    }
    const { model } = figure;
    let rest = restOf.get(model);
    if (!rest) {
        restOf.set(model, rest = new Pose(model.def));
    }
    return rest;
}
/** Finds the cubes into which a figure falls, in the pose that it has now. */
export function findCubes(figure: Figure, { cube, core }: Phase, color: number): FoundCubes {
    const { model } = figure, { part, place, color: inks, count } = sample(model, figure.state, cube);
    const { matrices: m } = poseOf(figure), team = tonesOf(color), { cells, colors } = found;
    sums.fill(0);
    found.count = 0;
    for (let i = 0; i < count; i++) {
        const at = part[i] * 12, x = place[i * 3], y = place[i * 3 + 1], z = place[i * 3 + 2];
        if (!(m[at] || m[at + 1] || m[at + 2])) {
            continue;
        }
        const cx = Math.floor((m[at] * x + m[at + 1] * y + m[at + 2] * z + m[at + 3] - core.x) / cube);
        const cy = Math.floor((m[at + 4] * x + m[at + 5] * y + m[at + 6] * z + m[at + 7] - core.y) / cube);
        const cz = Math.floor((m[at + 8] * x + m[at + 9] * y + m[at + 10] * z + m[at + 11] - core.z) / cube);
        const half = SIDE / 2;
        if (cx < -half || cy < -half || cz < -half || cx >= half || cy >= half || cz >= half) {
            continue;
        }
        const key = (cx + half) * LAYER + (cy + half) * SIDE + cz + half;
        let number = numberOf[key];
        if (number < 0) {
            if (found.count === MOST_CUBES) {
                continue;
            }
            number = numberOf[key] = found.count++;
            cells[number * 3] = cx;
            cells[number * 3 + 1] = cy;
            cells[number * 3 + 2] = cz;
        }
        const ink = inks[i], isTeam = ink >= TEAM_START && ink < TEAM_START + TEAM_TONES, value = MASTER_COLORS[ink], to = number * 4, tone = (ink - TEAM_START) * 3;
        sums[to] += isTeam ? team[tone] : value >> 16 & 255;
        sums[to + 1] += isTeam ? team[tone + 1] : value >> 8 & 255;
        sums[to + 2] += isTeam ? team[tone + 2] : value & 255;
        sums[to + 3]++;
    }
    for (let i = 0; i < found.count; i++) {
        const number = sums[i * 4 + 3], cx = cells[i * 3], cy = cells[i * 3 + 1], cz = cells[i * 3 + 2], half = SIDE / 2;
        colors[i * 3] = sums[i * 4] / number;
        colors[i * 3 + 1] = sums[i * 4 + 1] / number;
        colors[i * 3 + 2] = sums[i * 4 + 2] / number;
        numberOf[(cx + half) * LAYER + (cy + half) * SIDE + cz + half] = -1;
    }
    return found;
}
function tonesOf(color: number): Uint8Array {
    let tones = teamColors.get(color);
    if (!tones) {
        teamColors.set(color, tones = Uint8Array.from(teamTones(color).flat()));
    }
    return tones;
}
/** Spreads samples evenly over the hull. That is done once for every model and size of a cube. */
function sample(model: LoadedModel, state: string, cube: number): Samples {
    let states = samplesOf.get(model);
    if (!states) {
        samplesOf.set(model, states = new Map());
    }
    const key = `${state}:${Math.round(cube)}`, known = states.get(key);
    if (known) {
        return known;
    }
    const { source: { attributes, index, picture } } = model, [first, length] = model.range(state, "core");
    const indices = index.array, position = attributes.position.array, parts = attributes.aPart.array, texel = attributes.aTexel.array;
    const { data, width } = picture.mipmaps[0] as unknown as { data: Uint8Array; width: number }, triangles = length / 3;
    const areas = new Float32Array(triangles), corner = (vertex: number, axis: number) => position[vertex * 4 + axis] * POSITION_STEP;
    let total = 0;
    for (let i = 0; i < triangles; i++) {
        const a = indices[first + i * 3], b = indices[first + i * 3 + 1], c = indices[first + i * 3 + 2];
        const ux = corner(b, 0) - corner(a, 0), uy = corner(b, 1) - corner(a, 1), uz = corner(b, 2) - corner(a, 2);
        const vx = corner(c, 0) - corner(a, 0), vy = corner(c, 1) - corner(a, 1), vz = corner(c, 2) - corner(a, 2);
        total += areas[i] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    }
    const wanted = Math.min(MOST_SAMPLES, Math.ceil(total / (cube * cube) * PER_FACE));
    const samples = { count: 0, part: new Uint8Array(wanted), place: new Float32Array(wanted * 3), color: new Uint8Array(wanted) };
    let due = 0.5, turn = 0;
    for (let i = 0; i < triangles; i++) {
        due += areas[i] / total * wanted;
        const a = indices[first + i * 3], b = indices[first + i * 3 + 1], c = indices[first + i * 3 + 2];
        for (; due >= 1 && samples.count < wanted; due--) {
            // A sequence that leaves no holes, folded into the triangle.
            turn++;
            let u = (0.5 + turn * 0.7548776662) % 1, v = (0.5 + turn * 0.5698402910) % 1;
            if (u + v > 1) {
                u = 1 - u;
                v = 1 - v;
            }
            const between = (from: ArrayLike<number>, size: number, axis: number) => from[a * size + axis] + (from[b * size + axis] - from[a * size + axis]) * u + (from[c * size + axis] - from[a * size + axis]) * v;
            const ink = data[(Math.floor(between(texel, 2, 1)) * width + Math.floor(between(texel, 2, 0))) * 2];
            // Holes in the picture belong to no cube.
            if (ink) {
                const to = samples.count++;
                samples.part[to] = parts[a * 4];
                samples.color[to] = ink;
                for (let axis = 0; axis < 3; axis++) {
                    samples.place[to * 3 + axis] = between(position, 4, axis) * POSITION_STEP;
                }
            }
        }
    }
    states.set(key, samples);
    return samples;
}
