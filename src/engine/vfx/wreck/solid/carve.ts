import type { VfxRandom } from "../../core/VfxRandom";
import { directions, encodeDirection } from "./directions";
import { getPaintedLight } from "./drawSolid";
import { Surface } from "../skin/SkinModel";
import { CHAR, Shading, type Core } from "./paints";
import { createPart, getCenter, measureSkin, range, type Part, type Solid, type Voxels } from "./Solid";
import { getColumn, getRow } from "./view";
/** How far heat, bent metal and soot reach from a break, in voxels. */
const BREAK_WIDTH = 2.6;
/** The same for walls, where a clean band of concrete shows. */
const WALL_BREAK_WIDTH = 1.2;
/** Voxels of a wall behind its broken edge. */
const WALL_THICKNESS = 3;
/** How far from a crack the filling of massive things shows, as the difference of the distances to both pieces. */
const FILLING_WIDTH = 2.6;
/** Light from which on a broken side has the paint of the wall and not the dark tone of its core. */
const BRIGHT = 0.3;
/** Share of a broken side that has the tone of the others. */
const ROUGH = 0.16;
/** Darkest of the two tones along a break. */
const BREAK_TONES: Record<Core, number> = { metal: CHAR, stone: CHAR + 2, wood: CHAR + 3 };
const MAX_CANDIDATES = 1500;
/** Smaller remains are left out. */
const LEAST_VOXELS = 12;
type Parts = [Part | undefined, Part | undefined];
/** Breaks a solid along a plane with a ragged edge. */
export interface Cut {
    /** Direction across the plane, of length 1. */
    x: number;
    y: number;
    z: number;
    /** Distance of the plane from the centre. */
    distance: number;
    /** Height of the teeth along the edge in voxels, 0 for a clean cut. */
    ragged: number;
    /** Heat of the edge, 0 to 255. */
    glow: number;
}
/** The part in the direction of the cut and the other one. Either is missing if the plane misses the solid. */
export function cutSolid(solid: Solid, cut: Cut, random: VfxRandom): Parts {
    const { places, count, grain } = solid;
    const phase = random.next() * 10;
    const sides = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const x = places[i * 3];
        const y = places[i * 3 + 1];
        const z = places[i * 3 + 2];
        // The teeth run along both directions within the plane.
        const along = (x * (cut.y + cut.z) + y * (cut.x + cut.z) + z * (cut.x + cut.y)) * 0.6 + phase;
        const tooth = (Math.abs(along - Math.round(along / 3) * 3) / 1.5) * cut.ragged + (grain[i] / 255 - 0.5) * cut.ragged;
        sides[i] = x * cut.x + y * cut.y + z * cut.z - cut.distance + tooth;
    }
    if (solid.set.shading === Shading.Picture && cut.z > 0.5) {
        liftOverhangs(places, sides);
    }
    const groups: [number[], number[]] = [[], []];
    const edge = new BrokenEdge(solid, cut.glow);
    sides.forEach((side, i) => {
        edge.burn(i, Math.abs(side));
        groups[side > 0 ? 0 : 1].push(i);
    });
    const [first, second] = edge.collect(groups);
    return [first, second];
}
/** Breaks a solid into about so many pieces of similar size with ragged edges. */
export function shatterSolid(solid: Solid, pieces: number, random: VfxRandom, glow = 90): Part[] {
    const cells = new Cells(solid, pickSeeds(solid, pieces, random));
    const { places, count } = solid;
    const edge = new BrokenEdge(solid, glow);
    for (let i = 0; i < count; i++) {
        cells.find(places[i * 3], places[i * 3 + 1], places[i * 3 + 2]);
        edge.burn(i, cells.gap);
        cells.groups[cells.nearest].push(i);
    }
    return edge.collect(cells.groups).filter((part): part is Part => !!part);
}
/**
 * The same for something massive.
 * @param filling x, y, z of places inside of it. They show where it breaks
 * @param paint First tone of its colour inside
 */
export function shatterMassive(solid: Solid, filling: Float32Array, paint: number, pieces: number, random: VfxRandom, glow = 0): Part[] {
    if (solid.skin) {
        return shatterSolid(solid, pieces, random, glow);
    }
    const cells = new Cells(solid, pickSeeds(solid, pieces, random));
    const { places, facings, paints, grain, count, set } = solid;
    const voxels = { places: Array.from(places), facings: Array.from(facings), paints: Array.from(paints), grain: Array.from(grain), glow: Array.from(solid.glow), set };
    for (let i = 0; i < count; i++) {
        cells.find(places[i * 3], places[i * 3 + 1], places[i * 3 + 2]);
        cells.groups[cells.nearest].push(i);
    }
    for (let i = 0; i < filling.length; i += 3) {
        const x = filling[i];
        const y = filling[i + 1];
        const z = filling[i + 2];
        cells.find(x, y, z);
        if (cells.gap < FILLING_WIDTH) {
            const facing = cells.getSide();
            cells.groups[cells.nearest].push(voxels.facings.length);
            voxels.places.push(x, y, z);
            voxels.facings.push(facing);
            const isRough = random.chance(ROUGH);
            voxels.paints.push(getPaintedLight(facing) > BRIGHT !== isRough ? paint : CHAR + (isRough ? 2 : 3));
            voxels.grain.push(random.int(0, 255));
            voxels.glow.push(glow * random.range(0.6, 1));
        }
    }
    return cells.groups.filter((group) => group.length >= LEAST_VOXELS).map((group) => createPart(voxels, group));
}
/** The voxels for which `pick` is true and all others, without any trace of a break. Either can be missing. */
export function separate(solid: Solid, pick: (voxel: number) => boolean): Parts {
    const { count } = solid;
    // Both groups share one list, the second one is filled from its end.
    const sorted = new Uint32Array(count);
    let chosen = 0;
    for (let i = 0, rest = count; i < count; i++) {
        sorted[pick(i) ? chosen++ : --rest] = i;
    }
    const create = (group: Uint32Array) => isEnough(solid, group) ? createPart(solid, group) : undefined;
    return [create(sorted.subarray(0, chosen)), create(sorted.subarray(chosen))];
}
/** The voxels by the number that `find` gives them, without any trace of a break. Any of the parts can be missing, and one of them can be the solid itself. */
export function sortOut(solid: Solid, count: number, find: (voxel: number) => number): (Part | undefined)[] {
    const groups = Array.from({ length: count }, (): number[] => []);
    for (let i = 0; i < solid.count; i++) {
        groups[find(i)].push(i);
    }
    return groups.map((group) => group.length === solid.count ? { solid, center: { x: 0, y: 0, z: 0 } } : isEnough(solid, group) ? createPart(solid, group) : undefined);
}
function isEnough({ skin }: Solid, group: ArrayLike<number>): boolean {
    return skin ? measureSkin(skin, group) >= LEAST_VOXELS : group.length >= LEAST_VOXELS;
}
/** A hole with a glowing edge on top, where something was blown off. Changes the solid. */
export function openHole(solid: Solid, x: number, y: number, radius: number, least: number): void {
    const { places, paints, glow, count, skin } = solid;
    solid.changes++;
    if (skin) {
        skin.surfaces ??= new Uint8Array(count);
    }
    for (let i = 0; i < count; i++) {
        const distance = Math.hypot(places[i * 3] - x, places[i * 3 + 1] - y);
        if (places[i * 3 + 2] > least && distance < radius) {
            paints[i] = CHAR;
            glow[i] = distance > radius - 1.6 ? 150 : 255 - (distance / radius) * 60;
            if (skin) {
                skin.surfaces![i] = Surface.Charred;
            }
        }
    }
}
/** Places where a burning thing glows from inside: in the deepest patches of soot. */
export function kindle(solid: Solid, share: number, strength = 200): void {
    const { grain, glow, count } = solid;
    solid.changes++;
    const limit = share * 255;
    for (let i = 0; i < count; i++) {
        if (grain[i] < limit) {
            glow[i] = Math.max(glow[i], strength * (1 - grain[i] / limit) + 40);
        }
    }
}
/**
 * What the picture shows above the upper part of a cut has nothing to stand on any more, whatever its place in the building.
 * @param sides Distance of each voxel from the cut, positive for the upper part
 */
function liftOverhangs(places: Float32Array, sides: Float32Array): void {
    const lowest = new Map<number, number>();
    const columnOf = (i: number) => getColumn(places[i * 3], places[i * 3 + 1]);
    const rowOf = (i: number) => getRow(places[i * 3], places[i * 3 + 1], places[i * 3 + 2]);
    sides.forEach((side, i) => {
        if (side > 0) {
            const column = columnOf(i);
            lowest.set(column, Math.min(rowOf(i), lowest.get(column) ?? Infinity));
        }
    });
    sides.forEach((side, i) => {
        if (side <= 0 && rowOf(i) > (lowest.get(columnOf(i)) ?? Infinity)) {
            sides[i] = Infinity;
        }
    });
}
/** Pieces of a solid that breaks: every place belongs to the nearest seed. */
class Cells {
    /** Voxels of each piece. */
    readonly groups: number[][];
    /** Pieces that the last place is nearest to, and how much nearer the first one is. */
    nearest = 0;
    gap = 0;
    private second = 0;
    private middles: Float32Array;
    constructor({ places }: Solid, seeds: readonly number[]) {
        this.middles = Float32Array.from(seeds.flatMap((seed) => [places[seed * 3], places[seed * 3 + 1], places[seed * 3 + 2]]));
        this.groups = seeds.map(() => []);
    }
    find(x: number, y: number, z: number): void {
        const { middles } = this;
        // The squares of both distances.
        let nearest = Infinity;
        let second = Infinity;
        let first = this.nearest;
        let next = this.second;
        for (let i = 0; i < middles.length; i += 3) {
            const dx = x - middles[i];
            const dy = y - middles[i + 1];
            const dz = (z - middles[i + 2]) * 1.2;
            const distance = dx * dx + dy * dy + dz * dz;
            if (distance < nearest) {
                second = nearest;
                next = first;
                nearest = distance;
                first = i / 3;
            }
            else if (distance < second) {
                second = distance;
                next = i / 3;
            }
        }
        this.nearest = first;
        this.second = next;
        this.gap = Math.sqrt(second) - Math.sqrt(nearest);
    }
    /** Direction of the crack that is next to the last place. */
    getSide(): number {
        const { middles } = this;
        const from = this.nearest * 3;
        const to = this.second * 3;
        return encodeDirection(middles[to] - middles[from], middles[to + 1] - middles[from + 1], middles[to + 2] - middles[from + 2]);
    }
}
/** What a solid shows where it broke. */
class BrokenEdge {
    private paints: Uint8Array;
    private heat: Uint8Array;
    /** 1 for voxels right at the break. */
    private rim: Uint8Array;
    private isWall: boolean;
    private width: number;
    constructor(private solid: Solid, private glow: number) {
        this.paints = solid.paints.slice();
        this.heat = solid.glow.slice();
        this.rim = new Uint8Array(solid.count);
        this.isWall = solid.set.shading === Shading.Picture;
        this.width = this.isWall ? WALL_BREAK_WIDTH : BREAK_WIDTH;
    }
    burn(voxel: number, distance: number): void {
        if (distance < this.width) {
            this.paints[voxel] = this.getTone(voxel);
            this.heat[voxel] = Math.max(this.heat[voxel], this.glow * (1 - (distance / this.width) * 0.75));
            this.rim[voxel] = 1;
        }
    }
    /** A part for each group, undefined where too little is left. */
    collect(groups: number[][]): (Part | undefined)[] {
        const { solid, solid: { places, facings, grain, set, skin }, paints, heat } = this;
        return groups.map((group) => {
            if (!isEnough(solid, group)) {
                return undefined;
            }
            const voxels = { places, facings, grain, paints, glow: heat, set, skin };
            return this.isWall ? this.thicken(voxels, group) : createPart(voxels, group);
        });
    }
    /** Walls are shells, so their broken edges need some depth to look heavy. */
    private thicken({ places, facings, grain, paints, glow, set }: Voxels, group: readonly number[]): Part {
        const { rim } = this;
        const edge = group.filter((voxel) => rim[voxel]);
        const count = group.length + edge.length * WALL_THICKNESS;
        const voxels = {
            places: new Float32Array(count * 3), facings: new Uint8Array(count), grain: new Uint8Array(count), paints: new Uint8Array(count),
            glow: new Uint8Array(count), set,
        };
        let next = 0;
        const add = (voxel: number, x: number, y: number, z: number, facing: number) => {
            voxels.places[next * 3] = x;
            voxels.places[next * 3 + 1] = y;
            voxels.places[next * 3 + 2] = z;
            voxels.facings[next] = facing;
            voxels.grain[next] = grain[voxel];
            voxels.paints[next] = paints[voxel];
            voxels.glow[next] = glow[voxel];
            next++;
        };
        for (const voxel of group) {
            add(voxel, places[voxel * 3], places[voxel * 3 + 1], places[voxel * 3 + 2], facings[voxel]);
        }
        const { x: middleX, y: middleY, z: middleZ } = getCenter(places, group);
        for (const voxel of edge) {
            const x = places[voxel * 3];
            const y = places[voxel * 3 + 1];
            const z = places[voxel * 3 + 2];
            const nx = directions[facings[voxel] * 3];
            const ny = directions[facings[voxel] * 3 + 1];
            const nz = directions[facings[voxel] * 3 + 2];
            // The broken side faces away from the middle of the piece, along the wall.
            const across = (x - middleX) * nx + (y - middleY) * ny + (z - middleZ) * nz;
            const facing = encodeDirection(x - middleX - nx * across, y - middleY - ny * across, z - middleZ - nz * across);
            for (let layer = 1; layer <= WALL_THICKNESS; layer++) {
                add(voxel, x - nx * layer, y - ny * layer, z - nz * layer, facing);
            }
        }
        return createPart(voxels, range(count));
    }
    private getTone(voxel: number): number {
        const { grain, set } = this.solid;
        return BREAK_TONES[set.core] + ((grain[voxel] >> 5) % 2);
    }
}
/** Voxels far away from each other, so that the pieces get similar sizes. In large solids only some of them are asked. */
function pickSeeds({ places, count }: Solid, wanted: number, random: VfxRandom): number[] {
    const step = Math.ceil(count / MAX_CANDIDATES);
    const start = random.int(0, step - 1);
    const distances = new Float32Array(count).fill(Infinity);
    const seeds: number[] = [];
    let next = random.int(0, count - 1);
    while (seeds.length < Math.min(wanted, count)) {
        seeds.push(next);
        const x = places[next * 3];
        const y = places[next * 3 + 1];
        const z = places[next * 3 + 2];
        let farthest = -1;
        for (let i = start; i < count; i += step) {
            const dx = places[i * 3] - x;
            const dy = places[i * 3 + 1] - y;
            const dz = places[i * 3 + 2] - z;
            const distance = Math.min(distances[i], dx * dx + dy * dy + dz * dz);
            distances[i] = distance;
            // A little disorder, or the pieces of a box would always be the same.
            const score = distance * (0.6 + 0.4 * random.next());
            if (score > farthest) {
                farthest = score;
                next = i;
            }
        }
    }
    return seeds;
}
