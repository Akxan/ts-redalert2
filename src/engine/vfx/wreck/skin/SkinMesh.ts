import { MATERIAL_KINDS } from "@/engine/view3d/material/PaletteTexture";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { MaterialKind, POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import { Pose } from "@/engine/view3d/model/Pose";
import type { Steps } from "../art/ArtCache";
import { VOXEL } from "../units";
import { NumberTable } from "./NumberTable";
/** Corners closer to each other than this are the same one, in world units. */
const WELD = 0.2;
/** Edges are not cut in the middle but somewhere around it, or things would tear along straight lines. */
const UNEVEN = 0.3;
/** Triangles that are read or cut before the next frame may go on. */
const BATCH = 900;
/** Something thinner than this has no wall that could show, in voxels. */
const LEAST_DEPTH = 0.12;
/** Share of a thin thing that its wall may take. */
const DEPTH_SHARE = 0.38;
/** Thickness of walls by material, in voxels: steel plates, concrete, boards. */
const DEPTHS: Record<number, number> = { [MaterialKind.Metal]: 0.7, [MaterialKind.Masonry]: 2.3, [MaterialKind.Wood]: 1 };
/** Where a model is in the space of a solid. */
export interface SkinFrame {
    /** Turns the axes of the model to the front, to the left and up, row by row. */
    axes: readonly number[];
    /** Its origin in voxels. */
    offset: readonly [number, number, number];
    /** How much larger than the model it is shown. */
    scale: number;
}
export interface SkinOptions {
    frame: SkinFrame;
    /** Name of the state of the model. */
    state?: string;
    /** Only its large shapes. */
    isPlain?: boolean;
    /** Which of its parts, by name. All of those that show at rest if left out. */
    pick?: (part: string) => boolean;
    /** Edges longer than this are cut, in world units. */
    edge: number;
    /** About how many triangles there may be in addition to those of the model. */
    most: number;
    /** Moves its parts before it is read. */
    pose?: (pose: Pose) => void;
}
/** The surface of a model in small triangles, so that it can break anywhere. Nothing of it ever changes. */
export interface SkinMesh {
    readonly model: LoadedModel;
    readonly frame: SkinFrame;
    /** Number of triangles. */
    readonly count: number;
    /** x, y, z of every corner in the space of the solid, in voxels. Corners at the same place are one. */
    readonly points: Float32Array;
    /** Three corners of each triangle. */
    readonly corners: Uint32Array;
    /** The triangle beyond each of its edges, -1 at the border of the model. The first edge leads from the first to the second corner. */
    readonly beside: Int32Array;
    /** x, y, z of the normal at each corner in the space of the model, -127 to 127. */
    readonly normals: Int8Array;
    /** Place in the picture of the pack for each corner. */
    readonly texels: Float32Array;
    /** `MaterialKind` as the model has it, and what the triangle is made of. */
    readonly kinds: Uint8Array;
    readonly materials: Uint8Array;
    /** Index in the master palette of the colour in its middle. */
    readonly colors: Uint8Array;
    /** Number of the part of the model. */
    readonly parts: Uint8Array;
    /** In square voxels. */
    readonly areas: Float32Array;
    /** Thickness of the wall behind it in voxels, 0 = none that could be seen. */
    readonly depths: Float32Array;
}
/** Triangles in rows of numbers, there can be very many of them. */
class TriangleList {
    count = 0;
    corners: Uint32Array;
    /** Place in the picture for each corner. */
    texels: Float32Array;
    /** In the space of the model, -127 to 127. */
    normals: Float32Array;
    /** Number of the triangle of the model that each of them is a piece of. */
    origins: Uint32Array;
    constructor(private room: number) {
        this.corners = new Uint32Array(room * 3);
        this.texels = new Float32Array(room * 6);
        this.normals = new Float32Array(room * 9);
        this.origins = new Uint32Array(room);
    }
    /** Room for so many more. */
    reserve(more: number): void {
        if (this.count + more <= this.room) {
            return;
        }
        const { corners, texels, normals, origins } = this;
        this.room = Math.max(this.room * 2, this.count + more);
        (this.corners = new Uint32Array(this.room * 3)).set(corners);
        (this.texels = new Float32Array(this.room * 6)).set(texels);
        (this.normals = new Float32Array(this.room * 9)).set(normals);
        (this.origins = new Uint32Array(this.room)).set(origins);
    }
    /** Adds one of another list. */
    copy({ corners, texels, normals }: TriangleList, i: number, origin: number): void {
        this.reserve(1);
        const to = this.count++;
        for (let n = 0; n < 3; n++) {
            this.corners[to * 3 + n] = corners[i * 3 + n];
        }
        for (let n = 0; n < 6; n++) {
            this.texels[to * 6 + n] = texels[i * 6 + n];
        }
        for (let n = 0; n < 9; n++) {
            this.normals[to * 9 + n] = normals[i * 9 + n];
        }
        this.origins[to] = origin;
    }
}
/** What all pieces of a triangle of the model have in common. */
interface Origins {
    /** `MaterialKind` as the model has it, and what it is made of. */
    kinds: Uint8Array;
    materials: Uint8Array;
    parts: Uint8Array;
    depths: Float32Array;
}
/** Reads the triangles of a model and cuts the large ones until they are small. */
export function* cutSkin(model: LoadedModel, { frame, state = "", isPlain = false, pick, edge, most, pose: move }: SkinOptions): Steps<SkinMesh> {
    const { def, source: { attributes, index, picture } } = model;
    const pose = new Pose(def);
    if (move) {
        move(pose);
        pose.compute();
    }
    const { matrices } = pose;
    const isPicked = def.parts.map(({ name }, i) => (matrices[i * 12] || matrices[i * 12 + 1] || matrices[i * 12 + 2]) && (!pick || pick(name)));
    const [first, length] = model.range(state, isPlain ? 'core' : 'detail');
    const positions = attributes.position.array, partOf = attributes.aPart.array, normalOf = attributes.aNormal.array, texelOf = attributes.aTexel.array;
    const { data, width } = picture.image as unknown as { data: Uint8Array; width: number };
    // Whatever is in the picture in the middle of a triangle.
    const findColor = ({ texels: t }: TriangleList, i: number) =>
        data[(Math.floor((t[i * 6 + 1] + t[i * 6 + 3] + t[i * 6 + 5]) / 3) * width + Math.floor((t[i * 6] + t[i * 6 + 2] + t[i * 6 + 4]) / 3)) * 2];
    const corners = new Corners(frame, length);
    const triangles = new TriangleList(length / 3);
    const kinds = new Uint8Array(length / 3), parts = new Uint8Array(length / 3);
    let area = 0;
    for (let i = first; i < first + length; i += 3) {
        if ((i - first) % (BATCH * 3) === 0 && i > first) {
            yield;
        }
        const part = partOf[index.array[i] * 4];
        if (!isPicked[part]) {
            continue;
        }
        const m = part * 12, at = triangles.count * 3;
        for (let k = 0; k < 3; k++) {
            const vertex = index.array[i + k];
            const x = positions[vertex * 4] * POSITION_STEP, y = positions[vertex * 4 + 1] * POSITION_STEP, z = positions[vertex * 4 + 2] * POSITION_STEP;
            triangles.corners[at + k] = corners.weld(
                matrices[m] * x + matrices[m + 1] * y + matrices[m + 2] * z + matrices[m + 3],
                matrices[m + 4] * x + matrices[m + 5] * y + matrices[m + 6] * z + matrices[m + 7],
                matrices[m + 8] * x + matrices[m + 9] * y + matrices[m + 10] * z + matrices[m + 11]);
            const nx = normalOf[vertex * 4], ny = normalOf[vertex * 4 + 1], nz = normalOf[vertex * 4 + 2];
            for (let axis = 0; axis < 3; axis++) {
                const row = m + axis * 4;
                triangles.normals[(at + k) * 3 + axis] = matrices[row] * nx + matrices[row + 1] * ny + matrices[row + 2] * nz;
            }
            triangles.texels[(at + k) * 2] = texelOf[vertex * 2];
            triangles.texels[(at + k) * 2 + 1] = texelOf[vertex * 2 + 1];
        }
        const a = triangles.corners[at], b = triangles.corners[at + 1], c = triangles.corners[at + 2];
        if (a === b || b === c || c === a) {
            continue;
        }
        kinds[triangles.count] = partOf[index.array[i] * 4 + 1];
        parts[triangles.count] = part;
        triangles.count++;
        area += corners.measure(a, b, c);
    }
    if (!triangles.count) {
        return undefined;
    }
    yield;
    // Whether something is steel or concrete often says nothing but its colour.
    const materials = kinds.map((kind, i) => kind === MaterialKind.ByRamp && i < triangles.count ? MATERIAL_KINDS[findColor(triangles, i)] : kind);
    const depths = corners.findDepths(triangles, materials);
    yield;
    // So many triangles as wanted come out of it if none of them is thin.
    const longest = Math.max(edge / VOXEL, Math.sqrt(area / (0.28 * most)));
    const small = yield* corners.cut(triangles, longest);
    yield;
    const mesh = finish(model, frame, corners, small, { kinds, materials, parts, depths }, findColor);
    yield;
    connect(mesh.corners, mesh.beside);
    return mesh;
}
/** All corners of a model. */
class Corners {
    readonly places: number[] = [];
    /** Corners by the thing they belong to: whatever hangs together. */
    readonly things: number[] = [];
    private known: NumberTable;
    /** Where edges were cut, by their ends. */
    private cuts: NumberTable;
    /** How far from its first end an edge was cut, by the corner there. */
    private shares: number[] = [];
    /** @param vertices So many of them will be welded */
    constructor(private readonly frame: SkinFrame, vertices: number) {
        this.known = new NumberTable(vertices / 4);
        this.cuts = new NumberTable(vertices / 4);
    }
    get count(): number {
        return this.things.length;
    }
    /** Number of a place in the space of the model. */
    weld(x: number, y: number, z: number): number {
        const known = this.known.add(Math.round(x / WELD), Math.round(y / WELD), Math.round(z / WELD), this.count);
        if (known >= 0) {
            return known;
        }
        const { axes, offset, scale } = this.frame;
        const size = scale / VOXEL;
        return this.add((axes[0] * x + axes[1] * y + axes[2] * z) * size + offset[0], (axes[3] * x + axes[4] * y + axes[5] * z) * size + offset[1],
            (axes[6] * x + axes[7] * y + axes[8] * z) * size + offset[2]);
    }
    /** Area of a triangle. */
    measure(a: number, b: number, c: number): number {
        const { places: p } = this;
        const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
        const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        return Math.sqrt(x * x + y * y + z * z) / 2;
    }
    /** How thick the wall behind each triangle can be: things that are thin themselves have less of it. */
    findDepths({ count, corners }: TriangleList, materials: Uint8Array): Float32Array {
        const { things, places } = this;
        const root = (corner: number): number => {
            while (things[corner] !== corner) {
                corner = things[corner] = things[things[corner]];
            }
            return corner;
        };
        for (let i = 0; i < count; i++) {
            things[root(corners[i * 3 + 1])] = root(corners[i * 3]);
            things[root(corners[i * 3 + 2])] = root(corners[i * 3]);
        }
        const lowest = new Float32Array(places.length).fill(Infinity), highest = new Float32Array(places.length).fill(-Infinity);
        for (let corner = 0; corner < things.length; corner++) {
            const thing = root(corner);
            for (let axis = 0; axis < 3; axis++) {
                const place = places[corner * 3 + axis];
                lowest[thing * 3 + axis] = Math.min(lowest[thing * 3 + axis], place);
                highest[thing * 3 + axis] = Math.max(highest[thing * 3 + axis], place);
            }
        }
        const depths = new Float32Array(count);
        for (let i = 0; i < count; i++) {
            const thing = root(corners[i * 3]) * 3;
            const thin = Math.min(highest[thing] - lowest[thing], highest[thing + 1] - lowest[thing + 1], highest[thing + 2] - lowest[thing + 2]);
            const depth = Math.min(DEPTHS[materials[i]] ?? DEPTHS[MaterialKind.Metal], thin * DEPTH_SHARE);
            depths[i] = depth < LEAST_DEPTH ? 0 : depth;
        }
        return depths;
    }
    /** Cuts triangles in halves until no edge is longer than this. Neighbours always cut the edge between them at the same place. */
    *cut(triangles: TriangleList, longest: number): Generator<undefined, TriangleList, undefined> {
        const done = new TriangleList(triangles.count * 2), open = new TriangleList(64);
        for (let origin = 0; origin < triangles.count; origin++) {
            if (origin % BATCH === BATCH - 1) {
                yield;
            }
            if (this.findWidest(triangles, origin, longest) < 0) {
                done.copy(triangles, origin, origin);
                continue;
            }
            open.copy(triangles, origin, origin);
            while (open.count) {
                const last = --open.count, widest = this.findWidest(open, last, longest);
                if (widest < 0) {
                    done.copy(open, last, origin);
                }
                else {
                    this.halve(open, last, widest);
                }
            }
        }
        return done;
    }
    /** Number of the longest edge of a triangle, -1 if none is longer than that. */
    private findWidest({ corners }: TriangleList, i: number, longest: number): number {
        const { places: p } = this;
        let widest = -1;
        let length = longest * longest;
        for (let k = 0; k < 3; k++) {
            const a = corners[i * 3 + k] * 3, b = corners[i * 3 + (k + 1) % 3] * 3;
            const x = p[a] - p[b], y = p[a + 1] - p[b + 1], z = p[a + 2] - p[b + 2], own = x * x + y * y + z * z;
            if (own > length) {
                length = own;
                widest = k;
            }
        }
        return widest;
    }
    /** Puts the two halves of a triangle in its place at the end of a list. */
    private halve(list: TriangleList, i: number, k: number): void {
        list.reserve(2);
        const { corners, texels, normals } = list, next = (k + 1) % 3, last = (k + 2) % 3;
        const a = corners[i * 3 + k], b = corners[i * 3 + next], c = corners[i * 3 + last];
        const middle = this.split(a, b), share = a < b ? this.shares[middle] : 1 - this.shares[middle];
        const mix = (values: Float32Array, size: number) => {
            const from = i * 3 * size, to = from + 3 * size;
            for (let n = 0; n < size; n++) {
                const first = values[from + k * size + n], second = values[from + next * size + n], third = values[from + last * size + n];
                const half = first * (1 - share) + second * share;
                values[from + n] = first;
                values[from + size + n] = half;
                values[from + size * 2 + n] = third;
                values[to + n] = half;
                values[to + size + n] = second;
                values[to + size * 2 + n] = third;
            }
        };
        mix(texels, 2);
        mix(normals, 3);
        corners[i * 3] = a;
        corners[i * 3 + 1] = middle;
        corners[i * 3 + 2] = c;
        corners[i * 3 + 3] = middle;
        corners[i * 3 + 4] = b;
        corners[i * 3 + 5] = c;
        list.count = i + 2;
    }
    /** The corner where an edge is cut. */
    private split(a: number, b: number): number {
        const from = Math.min(a, b), to = Math.max(a, b), known = this.cuts.add(from, to, 0, this.count);
        if (known >= 0) {
            return known;
        }
        const { places: p } = this;
        const luck = (Math.imul(from + 1, 0x9e3779b1) ^ Math.imul(to + 1, 0x85ebca6b)) >>> 0;
        const share = 0.5 + ((Math.imul(luck ^ (luck >>> 15), 0x2c1b3c6d) >>> 0) / 0xffffffff - 0.5) * UNEVEN;
        const corner = this.add(p[from * 3] * (1 - share) + p[to * 3] * share, p[from * 3 + 1] * (1 - share) + p[to * 3 + 1] * share,
            p[from * 3 + 2] * (1 - share) + p[to * 3 + 2] * share);
        this.shares[corner] = share;
        return corner;
    }
    private add(x: number, y: number, z: number): number {
        this.places.push(x, y, z);
        this.things.push(this.things.length);
        return this.things.length - 1;
    }
}
/** The mesh without the neighbours of its triangles. */
function finish(model: LoadedModel, frame: SkinFrame, from: Corners, small: TriangleList, { kinds, materials, parts, depths }: Origins,
    findColor: (list: TriangleList, i: number) => number): SkinMesh {
    const { count, corners, texels, normals, origins } = small;
    const mesh = {
        model, frame, count, points: new Float32Array(from.places), corners: corners.slice(0, count * 3), beside: new Int32Array(count * 3).fill(-1),
        normals: new Int8Array(normals.subarray(0, count * 9)), texels: texels.slice(0, count * 6), kinds: new Uint8Array(count),
        materials: new Uint8Array(count), colors: new Uint8Array(count), parts: new Uint8Array(count), areas: new Float32Array(count),
        depths: new Float32Array(count),
    };
    for (let i = 0; i < count; i++) {
        const origin = origins[i];
        mesh.kinds[i] = kinds[origin];
        mesh.materials[i] = materials[origin];
        mesh.colors[i] = findColor(small, i);
        mesh.parts[i] = parts[origin];
        mesh.areas[i] = from.measure(corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]);
        mesh.depths[i] = depths[origin];
    }
    return mesh;
}
/** Finds the neighbours of every triangle. */
export function connect(corners: Uint32Array, beside: Int32Array): void {
    const edges = new NumberTable(corners.length);
    for (let edge = 0; edge < corners.length; edge++) {
        const triangle = Math.floor(edge / 3);
        const a = corners[edge], b = corners[edge % 3 === 2 ? edge - 2 : edge + 1];
        // Neighbours run along the edge between them in opposite directions.
        const other = edges.get(b, a, 0);
        if (other >= 0 && beside[other] < 0) {
            beside[other] = triangle;
            beside[edge] = Math.floor(other / 3);
        }
        else {
            edges.set(a, b, 0, edge);
        }
    }
}
