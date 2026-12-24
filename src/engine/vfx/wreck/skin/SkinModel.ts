import * as THREE from "three";
import type { LoadedModel, LoadedPack } from "@/engine/view3d/model/ModelLibrary";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import { VOXEL } from "../units";
import { range, type Solid } from "../solid/Solid";
import type { HitMark } from "../../hits/HitState";
import type { SkinMesh } from "./SkinMesh";
/** Fourth byte of a vertex: a piece of something, the kind of its surface, and in the lowest bits how hot it is when the piece is hot. */
const PIECE = 128;
const SURFACE_SHIFT = 5;
const GLOW_SHIFT = 3;
export enum Surface {
    /** As it was built. */
    Clean = 0,
    /** Where it broke. */
    Broken = 1,
    /** Burnt black. */
    Charred = 2,
    /** Where a body was torn. What would be hot is bone. */
    Flesh = 3
}
/** Half way to the middle of a broken face there is a ring of bumps, so high compared to its distance from the middle. */
const BUMP = 0.22;
/** Two sides of a sheet without a thickness look against each other. Such a sum of their normals tells no direction. */
const NO_DIRECTION = 0.05;
/** The part of a model that a solid shows. */
export interface Skin {
    mesh: SkinMesh;
    /** One for each voxel of the solid. */
    triangles: Uint32Array;
    /** Centre of the solid in the space of the mesh, in voxels. */
    origin: { x: number; y: number; z: number };
    /** Broken faces are closed, because it is not hollow. */
    isMassive?: boolean;
    /** `Surface` of each triangle if not all of them are as they were built. */
    surfaces?: Uint8Array;
    /** Traces of the hits on the whole thing that it was a part of. */
    scars?: readonly HitMark[];
}
/** Fourth byte of a vertex. @param glow How hot it is when the piece is hot, 0 to 255 */
export function markPiece(surface: Surface, glow: number): number {
    return PIECE | (surface << SURFACE_SHIFT) | (glow >> GLOW_SHIFT);
}
/** Something that shows a skin. */
export type SkinnedSolid = Solid & { skin: Skin };
/**
 * Makes a model of its own out of pieces of another one: their part of the surface, and the thickness of the walls where they broke.
 * Every piece is a state of it that has its number as a name, all of them share their vertices.
 */
export function createSkinModel(solids: readonly SkinnedSolid[]): LoadedModel {
    const { mesh } = solids[0].skin;
    const owners = new Int32Array(mesh.count).fill(-1);
    const list = new VertexList(mesh);
    const states: Record<string, [number, number]> = {};
    solids.forEach((solid, number) => {
        const { skin: { triangles } } = solid, first = list.count;
        for (let i = 0; i < triangles.length; i++) {
            owners[triangles[i]] = number;
        }
        addPiece(list, solid, owners, number);
        states[number] = [first, list.count - first];
    });
    const { model: { name, def: { bounds, kind }, source } } = mesh;
    const def = { kind, range: [0, list.count] as [number, number], states, bounds, parts: [{ name: "piece", parent: -1, pivot: [0, 0, 0] as [number, number, number] }] };
    return {
        name, def, source: list.finish(source), tops: new Float32Array(1), clip: () => undefined, range: (state) => states[state] ?? def.range,
    };
}
/** What it takes to show a model in the space of a solid: the turn of its axes, and where its origin is from the centre of the solid, in world units. */
export function getSkinOrigin({ skin: { mesh: { frame: { offset } }, origin } }: SkinnedSolid): [number, number, number] {
    return [(offset[0] - origin.x) * VOXEL, (offset[1] - origin.y) * VOXEL, (offset[2] - origin.z) * VOXEL];
}
function addPiece(list: VertexList, { skin: { mesh, triangles, isMassive, surfaces }, glow }: SkinnedSolid, owners: Int32Array, number: number): void {
    const { beside } = mesh;
    const edges: number[] = [];
    const glows: number[] = [];
    list.reserve(triangles.length * 3);
    for (let i = 0; i < triangles.length; i++) {
        const triangle = triangles[i];
        list.addTriangle(triangle, surfaces ? surfaces[i] : Surface.Clean, glow[i]);
        for (let k = 0; k < 3; k++) {
            const other = beside[triangle * 3 + k];
            if (other >= 0 && owners[other] !== number) {
                edges.push(triangle * 3 + k);
                glows.push(glow[i]);
            }
        }
    }
    if (isMassive) {
        closeFaces(list, mesh, edges, glows);
    }
    else {
        addRims(list, mesh, edges, glows);
    }
}
/** Shows how thick the walls are along every broken edge. */
function addRims(list: VertexList, mesh: SkinMesh, edges: readonly number[], glows: readonly number[]): void {
    const { corners, depths } = mesh, { inward } = list, faces = findFaces(mesh);
    // The wall lies behind the surface, at a corner in the direction between those of all its sides.
    for (const edge of edges) {
        const triangle = Math.floor(edge / 3) * 3, a = corners[edge] * 3, b = corners[nextOf(edge)] * 3;
        for (let axis = 0; axis < 3; axis++) {
            inward[a + axis] -= faces[triangle + axis];
            inward[b + axis] -= faces[triangle + axis];
        }
    }
    list.reserve(edges.length * 6);
    for (let i = 0; i < edges.length; i++) {
        const depth = depths[Math.floor(edges[i] / 3)];
        if (depth) {
            list.addRim(edges[i], depth, glows[i]);
        }
    }
    for (const edge of edges) {
        inward.fill(0, corners[edge] * 3, corners[edge] * 3 + 3);
        inward.fill(0, corners[nextOf(edge)] * 3, corners[nextOf(edge)] * 3 + 3);
    }
}
/** Closes the places where something massive broke. Their edges run around them in a circle. */
function closeFaces(list: VertexList, mesh: SkinMesh, edges: readonly number[], glows: readonly number[]): void {
    const { corners, points } = mesh;
    const leaving = new Map<number, number[]>();
    edges.forEach((edge, i) => {
        const others = leaving.get(corners[edge]);
        if (others) {
            others.push(i);
        }
        else {
            leaving.set(corners[edge], [i]);
        }
    });
    const isDone = new Uint8Array(edges.length);
    for (let start = 0; start < edges.length; start++) {
        const ring: number[] = [];
        for (let i: number | undefined = start; i !== undefined && !isDone[i]; i = leaving.get(corners[nextOf(edges[i])])?.find((other) => !isDone[other])) {
            isDone[i] = 1;
            ring.push(i);
        }
        if (ring.length > 2) {
            closeFace(list, mesh, ring.map((i) => edges[i]), ring.map((i) => glows[i]));
        }
    }
}
/** @param ring Edges around the face, one after the other */
function closeFace(list: VertexList, { corners, points }: SkinMesh, ring: readonly number[], glows: readonly number[]): void {
    const middle = [0, 0, 0];
    const across = [0, 0, 0];
    for (const edge of ring) {
        pointOf(points, corners[edge]).forEach((place, axis) => middle[axis] += place / ring.length);
    }
    for (const edge of ring) {
        // The face looks away from the piece, against the way its edges run.
        cross(pointOf(points, corners[nextOf(edge)]), pointOf(points, corners[edge]), middle).forEach((side, axis) => across[axis] += side);
    }
    const length = Math.hypot(...across) || 1;
    const bump = (corner: number): number[] => {
        const luck = (Math.imul(corner + 7, 0x9e3779b1) >>> 0) / 0xffffffff;
        const away = pointOf(points, corner).map((place, axis) => place - middle[axis]);
        const height = ((luck * 7) % 1 - 0.5) * 2 * BUMP * Math.hypot(...away) / length;
        return away.map((way, axis) => middle[axis] + way * (0.35 + 0.3 * luck) + across[axis] * height);
    };
    ring.forEach((edge, i) => {
        const triangle = Math.floor(edge / 3), k = edge % 3, next = (k + 1) % 3;
        const a = pointOf(points, corners[edge]), b = pointOf(points, corners[nextOf(edge)]);
        const innerA = bump(corners[edge]), innerB = bump(corners[nextOf(edge)]);
        const add = (places: readonly (readonly number[])[], texels: readonly number[]) => {
            const side = cross(places[0], places[1], places[2]);
            places.forEach((at, n) => list.add(at, triangle, texels[n], side, Surface.Broken, glows[i]));
        };
        add([b, a, innerA], [next, k, k]);
        add([b, innerA, innerB], [next, k, next]);
        add([innerB, innerA, middle], [next, k, k]);
    });
}
/** Vertices of all triangles of a mesh as the shader reads them, in blocks of four bytes that are quick to copy. */
interface PackedMesh {
    /** Six blocks for each triangle, three. */
    places: Uint32Array;
    normals: Uint32Array;
}
const packedMeshes = new WeakMap<SkinMesh, PackedMesh>();
const meshFaces = new WeakMap<SkinMesh, Float32Array>();
/** Unit normals of all triangles of a mesh in its own space. They are worked out once. */
export function findFaces(mesh: SkinMesh): Float32Array {
    let faces = meshFaces.get(mesh);
    if (!faces) {
        const { count, corners, points: p } = mesh;
        meshFaces.set(mesh, (faces = new Float32Array(count * 3)));
        for (let i = 0; i < count; i++) {
            const a = corners[i * 3] * 3, b = corners[i * 3 + 1] * 3, c = corners[i * 3 + 2] * 3;
            const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
            const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
            const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, length = Math.sqrt(x * x + y * y + z * z) || 1;
            faces[i * 3] = x / length;
            faces[i * 3 + 1] = y / length;
            faces[i * 3 + 2] = z / length;
        }
    }
    return faces;
}
/** Vertices as the shader of the models reads them. */
class VertexList {
    count = 0;
    /** x, y, z for each corner of the mesh, for whoever adds something up there. All 0 between the pieces. */
    readonly inward: Float32Array;
    private room = 0;
    private places = new Int16Array(0);
    private marks = new Uint8Array(0);
    private normals = new Int8Array(0);
    private texels = new Float32Array(0);
    /** The same memory in blocks of four bytes. */
    private placeBlocks = new Uint32Array(0);
    private normalBlocks = new Uint32Array(0);
    private readonly packed: PackedMesh;
    constructor(private readonly mesh: SkinMesh) {
        this.inward = new Float32Array(mesh.points.length);
        this.packed = this.pack();
    }
    /** Room for so many more vertices. */
    reserve(more: number): void {
        if (this.count + more <= this.room) {
            return;
        }
        const { places, marks, normals, texels } = this;
        this.room = Math.max(6000, this.room * 2, this.count + more);
        (this.places = new Int16Array(this.room * 4)).set(places);
        (this.marks = new Uint8Array(this.room * 4)).set(marks);
        (this.normals = new Int8Array(this.room * 4)).set(normals);
        (this.texels = new Float32Array(this.room * 2)).set(texels);
        this.placeBlocks = new Uint32Array(this.places.buffer);
        this.normalBlocks = new Uint32Array(this.normals.buffer);
    }
    /** A triangle as it is in the model. There has to be room for it. */
    addTriangle(triangle: number, surface: Surface, glow: number): void {
        const { packed: { places, normals }, mesh: { kinds, texels }, count: at } = this;
        const mark = markPiece(surface, glow), kind = kinds[triangle];
        for (let n = 0; n < 6; n++) {
            this.placeBlocks[at * 2 + n] = places[triangle * 6 + n];
            this.texels[at * 2 + n] = texels[triangle * 6 + n];
        }
        for (let n = 0; n < 3; n++) {
            this.normalBlocks[at + n] = normals[triangle * 3 + n];
            this.marks[(at + n) * 4 + 1] = kind;
            this.marks[(at + n) * 4 + 3] = mark;
        }
        this.count += 3;
    }
    /** The thickness of the wall along a broken edge. Before that `inward` has to be known at its ends. */
    addRim(edge: number, depth: number, glow: number): void {
        const { inward, mesh: { corners, points: p, materials } } = this, k = edge % 3, next = (k + 1) % 3, triangle = (edge - k) / 3;
        const a = corners[edge] * 3, b = corners[triangle * 3 + next] * 3;
        const lengthA = Math.sqrt(inward[a] ** 2 + inward[a + 1] ** 2 + inward[a + 2] ** 2), shareA = lengthA > NO_DIRECTION ? depth / lengthA : 0;
        const lengthB = Math.sqrt(inward[b] ** 2 + inward[b + 1] ** 2 + inward[b + 2] ** 2), shareB = lengthB > NO_DIRECTION ? depth / lengthB : 0;
        if (!shareA && !shareB) {
            return;
        }
        const ux = inward[a] * shareA, uy = inward[a + 1] * shareA, uz = inward[a + 2] * shareA;
        const wx = inward[b] * shareB, wy = inward[b + 1] * shareB, wz = inward[b + 2] * shareB;
        const vx = p[b] - p[a], vy = p[b + 1] - p[a + 1], vz = p[b + 2] - p[a + 2];
        const ix = ux + wx, iy = uy + wy, iz = uz + wz;
        this.face(iy * vz - iz * vy, iz * vx - ix * vz, ix * vy - iy * vx);
        const kind = materials[triangle], mark = markPiece(Surface.Broken, glow);
        this.put(p[a], p[a + 1], p[a + 2], triangle, k, kind, mark);
        this.put(p[a] + ux, p[a + 1] + uy, p[a + 2] + uz, triangle, k, kind, mark);
        this.put(p[b], p[b + 1], p[b + 2], triangle, next, kind, mark);
        this.repeat(1);
        this.repeat(3);
        this.put(p[b] + wx, p[b + 1] + wy, p[b + 2] + wz, triangle, next, kind, mark);
    }
    /**
     * @param at Place in the space of the mesh
     * @param k Corner of the triangle whose colour it has
     * @param outward Direction of its normal in the space of the mesh, of any length
     */
    add(at: readonly number[], triangle: number, k: number, outward: readonly number[], surface: Surface, glow: number): void {
        this.reserve(1);
        this.face(outward[0], outward[1], outward[2]);
        this.put(at[0], at[1], at[2], triangle, k, this.mesh.materials[triangle], markPiece(surface, glow));
    }
    finish(base: LoadedPack): LoadedPack {
        const { count, places, marks, normals, texels } = this;
        const parts = new THREE.BufferAttribute(marks.slice(0, count * 4), 4);
        parts.gpuType = THREE.IntType;
        return {
            pack: base.pack, picture: base.picture, base, index: new THREE.BufferAttribute(range(count), 1),
            attributes: {
                position: new THREE.BufferAttribute(places.slice(0, count * 4), 4), aPart: parts,
                aNormal: new THREE.BufferAttribute(normals.slice(0, count * 4), 4, true), aTexel: new THREE.BufferAttribute(texels.slice(0, count * 2), 2),
            },
        };
    }
    private nx = 0;
    private ny = 0;
    private nz = 0;
    /** Direction of the normals of whatever is put next, in the space of the mesh and of any length. */
    private face(x: number, y: number, z: number): void {
        const { axes } = this.mesh.frame, size = 127 / (Math.sqrt(x * x + y * y + z * z) || 1);
        this.nx = (axes[0] * x + axes[3] * y + axes[6] * z) * size;
        this.ny = (axes[1] * x + axes[4] * y + axes[7] * z) * size;
        this.nz = (axes[2] * x + axes[5] * y + axes[8] * z) * size;
    }
    private put(x: number, y: number, z: number, triangle: number, k: number, kind: number, mark: number): void {
        const { mesh: { frame, texels }, places, marks, normals } = this, at = this.count++ * 4, texel = (triangle * 3 + k) * 2;
        place(frame, x, y, z, places, at);
        marks[at + 1] = kind;
        marks[at + 3] = mark;
        normals[at] = this.nx;
        normals[at + 1] = this.ny;
        normals[at + 2] = this.nz;
        this.texels[at / 2] = texels[texel];
        this.texels[at / 2 + 1] = texels[texel + 1];
    }
    /** Puts the vertex once more that is so far back. */
    private repeat(back: number): void {
        const { placeBlocks, normalBlocks, marks, texels } = this, to = this.count++, from = to - back;
        for (let n = 0; n < 2; n++) {
            placeBlocks[to * 2 + n] = placeBlocks[from * 2 + n];
            texels[to * 2 + n] = texels[from * 2 + n];
        }
        normalBlocks[to] = normalBlocks[from];
        marks[to * 4 + 1] = marks[from * 4 + 1];
        marks[to * 4 + 3] = marks[from * 4 + 3];
    }
    private pack(): PackedMesh {
        const { mesh } = this;
        let packed = packedMeshes.get(mesh);
        if (!packed) {
            const { count, corners, points, normals, frame } = mesh;
            const places = new Int16Array(count * 12), sides = new Int8Array(count * 12);
            for (let i = 0; i < count * 3; i++) {
                const corner = corners[i] * 3;
                place(frame, points[corner], points[corner + 1], points[corner + 2], places, i * 4);
                sides[i * 4] = normals[i * 3];
                sides[i * 4 + 1] = normals[i * 3 + 1];
                sides[i * 4 + 2] = normals[i * 3 + 2];
            }
            packedMeshes.set(mesh, (packed = { places: new Uint32Array(places.buffer), normals: new Uint32Array(sides.buffer) }));
        }
        return packed;
    }
}
/** Writes a place in the space of a mesh as the model has it. */
function place({ axes, offset, scale }: SkinMesh["frame"], x: number, y: number, z: number, places: Int16Array, at: number): void {
    const size = VOXEL / (scale * POSITION_STEP);
    const front = (x - offset[0]) * size, left = (y - offset[1]) * size, up = (z - offset[2]) * size;
    places[at] = Math.round(axes[0] * front + axes[3] * left + axes[6] * up);
    places[at + 1] = Math.round(axes[1] * front + axes[4] * left + axes[7] * up);
    places[at + 2] = Math.round(axes[2] * front + axes[5] * left + axes[8] * up);
}
function nextOf(edge: number): number {
    return edge % 3 === 2 ? edge - 2 : edge + 1;
}
function pointOf(points: Float32Array, corner: number): [number, number, number] {
    return [points[corner * 3], points[corner * 3 + 1], points[corner * 3 + 2]];
}
/** Unit normal of a triangle in the space of the mesh. */
export function findNormal({ corners, points }: SkinMesh, triangle: number): [number, number, number] {
    const [x, y, z] = cross(pointOf(points, corners[triangle * 3]), pointOf(points, corners[triangle * 3 + 1]), pointOf(points, corners[triangle * 3 + 2]));
    const length = Math.hypot(x, y, z) || 1;
    return [x / length, y / length, z / length];
}
/** In square voxels. */
export function findArea({ corners, points }: SkinMesh, triangle: number): number {
    return Math.hypot(...cross(pointOf(points, corners[triangle * 3]), pointOf(points, corners[triangle * 3 + 1]), pointOf(points, corners[triangle * 3 + 2]))) / 2;
}
/** Across the triangle a, b, c, towards whoever sees it anticlockwise. */
function cross(a: readonly number[], b: readonly number[], c: readonly number[]): [number, number, number] {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}
