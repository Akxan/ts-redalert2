import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { MaterialKind } from "@/engine/view3d/model/ModelPack";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Steps } from "../art/ArtCache";
import { separate, shatterSolid } from "../solid/carve";
import { encodeDirection } from "../solid/directions";
import { range, type Part, type Place, type Voxels } from "../solid/Solid";
import { VOXEL } from "../units";
import { NO_PARTS, UPRIGHT } from "./machineSkin";
import { cutSkin, type SkinMesh } from "./SkinMesh";
import { Surface } from "./SkinModel";
import { createSkinPart, readSkin } from "./skinPart";
/** Longest edge of a triangle, in world units, and about how many of them there may be. */
const EDGE = 34;
const TRIANGLES = 5200;
/** Lengths in voxels: half of what is torn to pieces where a ship breaks, the height of its teeth, and how far they glow. */
const GAP = 2.4;
const RAGGED = 3.4;
const TOOTH = 5;
const HOT = 6;
/** Voxels between the break and the first wall that still stands, as a share of the length of the ship. */
const ROOM = 0.055;
const ROOMS: readonly [number, number] = [5, 9];
/** Heights at which the inside of a hull is measured, and those of them that have a deck. */
const LEVELS = 9;
const DECKS = [3, 6];
const DECK_THICKNESS = 0.6;
/** Plates of a deck side by side, each of them breaks off somewhere else. */
const PLATES = 6;
/** The inside is a little narrower than the hull around it. */
const INSET = 0.96;
/** Something this much looks up is a deck. */
const LEVEL = 0.9;
/** Square voxels for each piece that flies off. */
const CHUNK_AREA = 55;
const CHUNKS: readonly [number, number] = [4, 12];
/** The edge of a hole, compared with its radius. */
const RIM = 1.7;
/** A ship of the 3D view, cut out of its own model. Its origin is in its middle at the height of the water. */
export interface HullArt {
    readonly voxels: Voxels & { skin: { mesh: SkinMesh } };
    readonly whole: Part;
    /** x to the front, y up, z to the right of every corner, in world units. */
    readonly corners: Float32Array;
}
/** What is left of a ship that breaks in two. Either part is missing if there is too little of it. */
export interface BrokenHull {
    bow?: Part;
    stern?: Part;
    /** Torn out of the break. */
    chunks: Part[];
}
export function* skinHull(model: LoadedModel, { scale, isPlain }: { scale: number; isPlain: boolean }): Steps<HullArt> {
    const mesh = yield* cutSkin(model, {
        frame: { axes: UPRIGHT, offset: [0, 0, 0], scale }, state: model.def.states?.damaged ? "damaged" : "", isPlain,
        pick: (part) => !NO_PARTS.test(part), edge: EDGE, most: TRIANGLES,
    });
    if (!mesh) {
        return undefined;
    }
    yield;
    const voxels = readSkin(mesh, "metal") as HullArt["voxels"];
    yield;
    const { points } = mesh, corners = new Float32Array(points.length);
    for (let i = 0; i < points.length; i += 3) {
        corners[i] = points[i] * VOXEL;
        corners[i + 1] = points[i + 2] * VOXEL;
        corners[i + 2] = -points[i + 1] * VOXEL;
    }
    return { voxels, whole: createSkinPart(voxels), corners };
}
/** Breaks a ship across its length. Behind the torn plates are the decks and a wall that held. @param x Voxels from its middle to the bow */
export function breakHull({ voxels, voxels: { places, grain, skin: { mesh } } }: HullArt, x: number, random: VfxRandom): BrokenHull {
    const phase = random.next() * TOOTH, bow: number[] = [], stern: number[] = [], torn: number[] = [], glow = new Uint8Array(mesh.count);
    for (let i = 0; i < mesh.count; i++) {
        const along = (places[i * 3 + 1] + places[i * 3 + 2]) * 0.7 + phase;
        const tooth = (Math.abs(along - Math.round(along / TOOTH) * TOOTH) * 2 / TOOTH - 0.5 + grain[i] / 255 - 0.5) * RAGGED;
        const side = places[i * 3] - x + tooth;
        (side > GAP ? bow : side < -GAP ? stern : torn).push(i);
        glow[i] = 250 * Math.max(0, Math.min(1, 1 - (Math.abs(side) - GAP) / HOT)) * (0.4 + 0.6 * grain[i] / 255);
    }
    const hot = { ...voxels, glow }, length = measureLength(mesh);
    const room = Math.min(ROOMS[1], Math.max(ROOMS[0], length * ROOM));
    const furnish = (picked: number[], side: 1 | -1): Part | undefined => {
        if (!picked.length) {
            return undefined;
        }
        const plates = new Plates();
        const near = findSection(mesh, x + side * GAP), far = findSection(mesh, x + side * (GAP + room));
        if (near && far) {
            addRooms(plates, x + side * GAP, near, x + side * (GAP + room), far, random);
        }
        const all = plates.addTo(hot);
        return createSkinPart(all, [...picked, ...range(plates.count).map((i) => i + mesh.count)]);
    };
    return { bow: furnish(bow, 1), stern: furnish(stern, -1), chunks: shatter(torn.length ? createSkinPart(hot, torn) : undefined, random) };
}
/** Blows a hole into a hull. Undefined if nothing is there or nothing would be left. @param at In the space of the ship, in voxels */
export function tearHull({ solid, center }: Part, at: Place, radius: number, random: VfxRandom): { hull: Part; chunks: Part[] } | undefined {
    const own = solid.clone(), { places, grain, glow, count } = own, surfaces = (own.skin!.surfaces ??= new Uint8Array(count));
    const isTorn = new Uint8Array(count);
    let torn = 0;
    for (let i = 0; i < count; i++) {
        const distance = Math.hypot(places[i * 3] + center.x - at.x, places[i * 3 + 1] + center.y - at.y, places[i * 3 + 2] + center.z - at.z) / radius
            + (grain[i] / 255 - 0.5) * 0.6;
        if (distance < 1) {
            torn += isTorn[i] = 1;
        }
        else if (distance < RIM) {
            surfaces[i] = Surface.Charred;
            glow[i] = Math.max(glow[i], 250 * (1 - (distance - 1) / (RIM - 1)));
        }
    }
    const [hole, rest] = torn ? separate(own, (i) => isTorn[i] === 1) : [];
    if (!rest) {
        return undefined;
    }
    return { hull: move(rest, center), chunks: shatter(hole && move(hole, center), random) };
}
function shatter(part: Part | undefined, random: VfxRandom): Part[] {
    if (!part) {
        return [];
    }
    const count = Math.round(Math.min(CHUNKS[1], Math.max(CHUNKS[0], part.solid.size / CHUNK_AREA)));
    return shatterSolid(part.solid, count, random, 255).map((piece) => move(piece, part.center));
}
function move({ solid, center: { x, y, z } }: Part, by: Place): Part {
    return { solid, center: { x: x + by.x, y: y + by.y, z: z + by.z } };
}
function measureLength({ points }: SkinMesh): number {
    let front = -Infinity, rear = Infinity;
    for (let i = 0; i < points.length; i += 3) {
        front = Math.max(front, points[i]);
        rear = Math.min(rear, points[i]);
    }
    return front - rear;
}
/** The inside of a hull at one place along its length: how wide it is at some heights from the keel to the deck. */
interface Section {
    readonly heights: readonly number[];
    readonly left: readonly number[];
    readonly right: readonly number[];
}
/** Undefined where there is no hull, only a deck or a mast. */
function findSection(mesh: SkinMesh, x: number): Section | undefined {
    const { points, corners, count } = mesh, deck = findDeck(mesh, x);
    const lines: number[][] = [];
    let bottom = Infinity;
    for (let i = 0; i < count; i++) {
        const line: number[] = [];
        for (let k = 0; k < 3; k++) {
            const a = corners[i * 3 + k] * 3, b = corners[i * 3 + (k + 1) % 3] * 3;
            if (points[a] < x !== points[b] < x) {
                const share = (x - points[a]) / (points[b] - points[a]);
                line.push(points[a + 1] + (points[b + 1] - points[a + 1]) * share, points[a + 2] + (points[b + 2] - points[a + 2]) * share);
            }
        }
        if (line.length === 4) {
            lines.push(line);
            bottom = Math.min(bottom, line[1], line[3]);
        }
    }
    if (deck === undefined || deck - bottom < 2) {
        return undefined;
    }
    const heights = Array.from({ length: LEVELS }, (_, i) => bottom + ((deck - bottom) * i) / (LEVELS - 1));
    const left = heights.map(() => -Infinity), right = heights.map(() => Infinity);
    for (const [fromY, fromZ, toY, toZ] of lines) {
        heights.forEach((height, i) => {
            const level = Math.min(deck - 0.1, Math.max(bottom + 0.1, height));
            if (fromZ < level !== toZ < level) {
                const y = fromY + ((toY - fromY) * (level - fromZ)) / (toZ - fromZ);
                left[i] = Math.max(left[i], y);
                right[i] = Math.min(right[i], y);
            }
        });
    }
    // Where the hull is open it is as wide as next to that.
    const fill = (values: number[]) => values.map((value, i) => Number.isFinite(value) ? value : [...values.slice(i), ...values.slice(0, i).reverse()].find(Number.isFinite) ?? 0);
    return { heights, left: fill(left).map((y) => y * INSET), right: fill(right).map((y) => y * INSET) };
}
/** Height of the largest level surface around a place along the length. */
function findDeck({ points, corners, count }: SkinMesh, x: number): number | undefined {
    const areas = new Map<number, number>();
    let best: number | undefined;
    for (let i = 0; i < count; i++) {
        const [a, b, c] = [corners[i * 3] * 3, corners[i * 3 + 1] * 3, corners[i * 3 + 2] * 3];
        if (Math.abs((points[a] + points[b] + points[c]) / 3 - x) > ROOMS[1]) {
            continue;
        }
        const ux = points[b] - points[a], uy = points[b + 1] - points[a + 1], uz = points[b + 2] - points[a + 2];
        const vx = points[c] - points[a], vy = points[c + 1] - points[a + 1], vz = points[c + 2] - points[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (nz > LEVEL * Math.hypot(nx, ny, nz)) {
            const height = Math.round((points[a + 2] + points[b + 2] + points[c + 2]) / 3);
            areas.set(height, (areas.get(height) ?? 0) + nz);
            if (height > 0 && areas.get(height)! > (areas.get(best!) ?? 0)) {
                best = height;
            }
        }
    }
    return best;
}
/** Decks that end somewhere in the open, and behind them a wall with doors. */
function addRooms(plates: Plates, nearX: number, near: Section, farX: number, far: Section, random: VfxRandom): void {
    const side = Math.sign(farX - nearX);
    const wall = (level: number, edge: "left" | "right") => [farX, far[edge][level], far.heights[level]];
    for (let i = 0; i + 1 < LEVELS; i++) {
        plates.quad(wall(i, "left"), wall(i, "right"), wall(i + 1, "right"), wall(i + 1, "left"), Surface.Broken, 0);
    }
    for (const level of DECKS) {
        const ends = Array.from({ length: PLATES + 1 }, () => random.range(-0.05, 0.6));
        const at = (column: number, share: number, drop: number) => {
            const across = column / PLATES, mix = (from: number, to: number) => from + (to - from) * share;
            return [mix(nearX, farX), mix(near.left[level] * (1 - across) + near.right[level] * across, far.left[level] * (1 - across) + far.right[level] * across),
                mix(near.heights[level], far.heights[level]) - drop];
        };
        for (let i = 0; i < PLATES; i++) {
            const glow = random.range(60, 240);
            const [a, b] = [ends[i], ends[i] + random.range(-0.1, 0.12)];
            // Its open end hangs down a little.
            const bend = random.range(0, 0.9);
            plates.quad(at(i, 1, 0), at(i + 1, 1, 0), at(i + 1, b, bend), at(i, a, bend), Surface.Broken, glow);
            plates.quad(at(i, 1, DECK_THICKNESS), at(i + 1, 1, DECK_THICKNESS), at(i + 1, b, bend + DECK_THICKNESS), at(i, a, bend + DECK_THICKNESS), Surface.Charred, glow);
            plates.quad(at(i, a, bend), at(i + 1, b, bend), at(i + 1, b, bend + DECK_THICKNESS), at(i, a, bend + DECK_THICKNESS), Surface.Broken, 255);
        }
        // A door as high as the room behind it allows.
        const floor = far.heights[level], ceiling = far.heights[level + 1], y = (far.left[level] + (far.right[level] - far.left[level]) * random.range(0.25, 0.75));
        const door = (across: number, up: number) => [farX - side * 0.12, y + across, floor + (ceiling - floor) * up];
        plates.quad(door(-0.9, 0.05), door(0.9, 0.05), door(0.9, 0.92), door(-0.9, 0.92), Surface.Charred, 0);
    }
}
/** Plates that are not part of the model: what one sees inside. */
class Plates {
    private points: number[] = [];
    private surfaces: number[] = [];
    private glow: number[] = [];
    get count(): number {
        return this.surfaces.length;
    }
    quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], surface: Surface, glow: number): void {
        this.points.push(...a, ...b, ...c, ...a, ...c, ...d);
        this.surfaces.push(surface, surface);
        this.glow.push(glow, glow);
    }
    /** The triangles of a thing with these after them. */
    addTo({ places, facings, paints, grain, glow, set, skin: { mesh } }: HullArt["voxels"]): Voxels {
        const { points, count } = this, from = mesh.count, corner = mesh.points.length / 3, { axes } = mesh.frame;
        const texel = findPaint(mesh) * 6;
        const more = {
            corners: range(count * 3).map((i) => i + corner), normals: new Int8Array(count * 9), texels: new Float32Array(count * 6), areas: new Float32Array(count),
            places: new Float32Array(count * 3), facings: new Uint8Array(count), grain: new Uint8Array(count),
        };
        for (let i = 0; i < count; i++) {
            const p = points.slice(i * 9, i * 9 + 9), [ux, uy, uz, vx, vy, vz] = [p[3] - p[0], p[4] - p[1], p[5] - p[2], p[6] - p[0], p[7] - p[1], p[8] - p[2]];
            const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], length = Math.hypot(nx, ny, nz) || 1;
            for (let k = 0; k < 3; k++) {
                for (let axis = 0; axis < 3; axis++) {
                    more.normals[i * 9 + k * 3 + axis] = ((axes[axis] * nx + axes[axis + 3] * ny + axes[axis + 6] * nz) / length) * 127;
                }
                more.texels.set(mesh.texels.subarray(texel, texel + 2), i * 6 + k * 2);
                more.places[i * 3 + k] = (p[k] + p[k + 3] + p[k + 6]) / 3;
            }
            more.areas[i] = length / 2;
            more.facings[i] = encodeDirection(nx / length, ny / length, nz / length);
            more.grain[i] = (Math.imul(i + 3, 0x9e3779b1) >>> 0) % 256;
        }
        const same = (value: number) => new Uint8Array(count).fill(value);
        return {
            places: join(places, more.places), facings: join(facings, more.facings), paints: join(paints, same(0)), grain: join(grain, more.grain),
            glow: join(glow, Uint8Array.from(this.glow)), set,
            skin: {
                mesh: {
                    ...mesh, count: from + count, points: join(mesh.points, Float32Array.from(points)), corners: join(mesh.corners, more.corners),
                    beside: join(mesh.beside, new Int32Array(count * 3).fill(-1)), normals: join(mesh.normals, more.normals), texels: join(mesh.texels, more.texels),
                    kinds: join(mesh.kinds, same(MaterialKind.Metal)), materials: join(mesh.materials, same(MaterialKind.Metal)), colors: join(mesh.colors, same(0)),
                    parts: join(mesh.parts, same(0)), areas: join(mesh.areas, more.areas), depths: join(mesh.depths, new Float32Array(count)),
                },
                triangles: range(from + count), origin: { x: 0, y: 0, z: 0 }, surfaces: join(new Uint8Array(from), Uint8Array.from(this.surfaces)),
            },
        };
    }
}
/** The largest plain piece of metal. */
function findPaint({ areas, materials }: SkinMesh): number {
    let best = 0;
    areas.forEach((area, i) => {
        if (materials[i] === MaterialKind.Metal && area > areas[best]) {
            best = i;
        }
    });
    return best;
}
function join<T extends Float32Array | Uint8Array | Int8Array | Uint32Array | Int32Array>(first: ArrayLike<number>, second: T): T {
    const all = new (second.constructor as new (length: number) => T)(first.length + second.length);
    all.set(first);
    all.set(second, first.length);
    return all;
}
