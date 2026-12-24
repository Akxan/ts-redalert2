import { VfxRandom } from "../../core/VfxRandom";
import { encodeDirection } from "../solid/directions";
import { choosePaints, Shading, type PaintSet } from "../solid/paints";
import { createGrain, createPart, range, type Part, type Place } from "../solid/Solid";
import type { Steps } from "./ArtCache";
import type { ImageFile } from "./ArtSource";
import { carveViews, type Carving } from "./carveViews";
import type { Leg, MachineArt } from "./machineArt";
import { VoxelList } from "./VoxelList";
import type { VoxelGrid } from "./VoxelGrid";
/** Most legs that move for themselves, and how small a leg can be: in voxels and compared to the largest one. */
const MAX_LEGS = 8;
const LEG_VOXELS = 20;
const LEG_SHARE = 0.45;
/** Whatever is thicker than twice this belongs to the body, as a share of its size and in voxels at least. */
const THICKNESS = 0.11;
const MIN_THICKNESS = 2;
/** Voxels of the legs that may stay at the body, so that they do not hang together any more. */
const MAX_STUMP = 5;
/** Rounds in which voxels that no picture shows get the colour of their neighbours. */
const SPREADS = 3;
/**
 * A robot that the game draws as pictures from all around: its body and the thin legs that carry it.
 * It is turned as in one of the pictures, so it always stands in the direction 0.
 * @param frames Numbers of the pictures in which it stands, once around
 * @param shown Which of them the match shows
 */
export function* cutRobot(name: string, file: ImageFile, frames: readonly number[], shown: number, getColor: (index: number) => number): Steps<MachineArt> {
    const carving = yield* carveViews(file, frames, shown);
    if (!carving) {
        return undefined;
    }
    const pixels = frames.flatMap((frame) => Array.from(file.getImage(frame).imageData));
    const paints = choosePaints(pixels, getColor, Shading.Carved, "metal");
    yield;
    const { body = [], legs = [] } = (yield* findLimbs(carving)) ?? {};
    if (!body.length) {
        return undefined;
    }
    const hull = createRobotPart(name, carving, body, paints);
    yield;
    const { center, solid: { half } } = hull;
    return {
        hull, legs: legs.map((leg) => createLeg(name, carving, leg, body, paints)), rotors: [], paints, axles: [], hasTracks: false,
        min: [center.x - half[0], center.y - half[1], center.z - half[2]], max: [center.x + half[0], center.y + half[1], center.z + half[2]],
    };
}
/** Whatever is too thin to be a part of the body is a leg. */
function* findLimbs({ grid, filled }: Carving): Steps<{ body: number[]; legs: number[][] }> {
    const { cells, radius } = grid;
    const thickness = Math.max(MIN_THICKNESS, Math.round(radius * THICKNESS));
    const inner = grid.getBall(thickness * thickness);
    const isThick = new Set(filled.filter((cell) => inner.every((step) => cells[cell + step])));
    const [core = filled] = grid.findGroups([...isThick], (cell) => isThick.has(cell));
    const body = new Set(core);
    let legs: number[][] = [];
    let edge: Iterable<number> = core;
    for (let grown = 1; grown <= thickness + MAX_STUMP; grown++) {
        yield;
        edge = grow(grid, body, edge);
        const groups = grown > thickness ? grid.findGroups(filled, (cell) => !!cells[cell] && !body.has(cell)) : [];
        const [largest = []] = groups;
        const large = groups.filter(({ length }) => length >= Math.max(LEG_VOXELS, largest.length * LEG_SHARE)).slice(0, MAX_LEGS);
        if (large.length > legs.length) {
            legs = large.map((group) => group.slice());
            // The others are feet and splinters of these legs.
            groups.slice(large.length).forEach((group) => findNearest(grid, legs, group).push(...group));
        }
    }
    const isLeg = new Set(legs.flat());
    return { body: filled.filter((cell) => !isLeg.has(cell)), legs };
}
/** The one of the groups that comes closest to the first cell of another one. */
function findNearest(grid: VoxelGrid, groups: readonly number[][], [other]: readonly number[]): number[] {
    const { x, y, z } = grid.locate(other);
    const measure = (cell: number) => {
        const place = grid.locate(cell);
        return Math.hypot(place.x - x, place.y - y, place.z - z);
    };
    const distances = groups.map((group) => Math.min(...group.map(measure)));
    return groups[distances.indexOf(Math.min(...distances))];
}
/** Adds the neighbours of its edge to a part. Returns the new edge. */
function grow({ cells, sides }: VoxelGrid, part: Set<number>, edge: Iterable<number>): Set<number> {
    const added = new Set<number>();
    for (const cell of edge) {
        for (const step of sides) {
            if (cells[cell + step] && !part.has(cell + step)) {
                added.add(cell + step);
            }
        }
    }
    added.forEach((cell) => part.add(cell));
    return added;
}
function createLeg(name: string, carving: Carving, cells: readonly number[], body: readonly number[], paints: PaintSet): Leg {
    const { grid } = carving;
    const part = createRobotPart(name, carving, cells, paints);
    const isBody = new Set(body);
    const touching = cells.filter((cell) => grid.around.some((step) => isBody.has(cell + step)));
    const { x, y, z } = getMiddle(grid, touching.length ? touching : cells);
    return { part, joint: { x: x - part.center.x, y: y - part.center.y, z: z - part.center.z } };
}
/** Points away from the filled cells around it. */
function getNormal(grid: VoxelGrid, cell: number): Place {
    const { x, y, z } = grid.locate(cell);
    const normal = { x: 0, y: 0, z: 0 };
    for (const step of grid.near) {
        if (!grid.cells[cell + step]) {
            const place = grid.locate(cell + step);
            normal.x += place.x - x;
            normal.y += place.y - y;
            normal.z += place.z - z;
        }
    }
    return normal;
}
function getMiddle(grid: VoxelGrid, cells: readonly number[]): Place {
    const sum = { x: 0, y: 0, z: 0 };
    for (const cell of cells) {
        const { x, y, z } = grid.locate(cell);
        sum.x += x / cells.length;
        sum.y += y / cells.length;
        sum.z += z / cells.length;
    }
    return sum;
}
/** The cells at the surface, each of them faces away from its neighbours. */
function createRobotPart(name: string, { grid, getColor }: Carving, cells: readonly number[], set: PaintSet): Part {
    const surface = cells.filter((cell) => grid.sides.some((step) => !grid.cells[cell + step]));
    const normals = surface.map((cell) => getNormal(grid, cell));
    const cellColors = new Map(surface.map((cell, i) => [cell, getColor(cell, normals[i].x, normals[i].y, normals[i].z)]));
    for (let n = 0; n < SPREADS; n++) {
        for (const [cell, color] of cellColors) {
            const beside = color ? undefined : grid.around.find((step) => cellColors.get(cell + step));
            if (beside) {
                cellColors.set(cell, cellColors.get(cell + beside)!);
            }
        }
    }
    const list = new VoxelList(surface.length);
    surface.forEach((cell, i) => {
        const { x, y, z } = grid.locate(cell);
        list.add(x, y, z, encodeDirection(normals[i].x, normals[i].y, normals[i].z || 0.01), cellColors.get(cell)!);
    });
    const { places, facings, colors, glow, count } = list;
    const grain = createGrain(places.subarray(0, count * 3), VfxRandom.fromName(name));
    return createPart({ places, facings, paints: colors.map((color) => set.tones[color]), grain, glow, set }, range(count));
}
