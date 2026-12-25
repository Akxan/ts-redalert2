import type { LoadedModel } from './ModelLibrary';
import { POSITION_STEP, type ModelDef } from './ModelPack';
import { Pose } from './Pose';
/** Triangles that are looked at together. */
const BLOCK = 24;
/** Something that turns further away than this from the direction of a picture does not get it. */
const FACING = 0.25;
/** Numbers of a vertex while triangles are cut: place, normal, and the place in the picture. */
const FIELDS = 8;
/** Share of the surface that may rise above the roof. */
const THIN = 0.03;
/** Parts that reach far out, and what is on them. Nobody aims there. */
const SLENDER = /barrel|jib|crane|boom|stick|blades|flag|spark|flame|arc|radar/i;
interface Vector {
    x: number;
    y: number;
    z: number;
}
/** A place on a model as it was built, everything at rest, in world units from its origin. */
export interface ModelSpot extends Readonly<Vector> {
    /** Number of the part that it moves with. */
    readonly piece: number;
    /** Unit vector out of the surface. */
    readonly nx: number;
    readonly ny: number;
    readonly nz: number;
    /** What is painted there. Only what a ray has met knows it. */
    readonly paint?: SpotPaint;
}
/** What the picture of a model shows at one place. */
export interface SpotPaint {
    /** Number of the part that was met, also if another one carries it. */
    readonly part: number;
    /** Index in the master palette. */
    readonly color: number;
    /** `MaterialKind` and `Surface` as in the pack, see `KIND_MASK`. */
    readonly kind: number;
}
/** Where a flat picture lies on a model. */
export interface PictureFrame {
    /** Unit vectors to its right and to its upper edge. */
    readonly right: Readonly<Vector>;
    readonly up: Readonly<Vector>;
    /** Half its width and height. */
    readonly halfWidth: number;
    readonly halfHeight: number;
    /** How far in front of the spot and behind it something may be to get a part of it. */
    readonly depth: number;
    /** Cosine of the angle by which it may be turned away from the spot, `FACING` if left out. */
    readonly facing?: number;
    /** Tells by its colour and its area in square world units whether a triangle gets a part of it, all of them do if left out. */
    readonly accepts?: (color: number, area: number) => boolean;
}
/** What a flat picture covers of a model, in triangles. */
export interface Patch {
    readonly count: number;
    /** x, y, z of each corner in world units from the pivot of its part. */
    readonly places: Float32Array;
    /** x, y, z, unit vectors. */
    readonly normals: Float32Array;
    /** In the picture: from left to right and from its upper edge down, 0 to 1. */
    readonly shares: Float32Array;
    readonly pieces: Uint8Array;
    readonly indices: Uint16Array;
}
/** How a ray is followed. */
export interface Casting {
    /** `Pose.matrices`, left out for everything at rest. */
    readonly matrices?: Float32Array;
    /** World units after which it ends. */
    readonly reach?: number;
    /** Tells which parts stop it, all of them if left out. */
    readonly isSolid?: (part: number) => boolean;
    /** Tells by the `kind` of `SpotPaint` which surfaces let it through, such as leaves. None of them if left out. */
    readonly passes?: (kind: number) => boolean;
}
/** Neighbouring triangles of one part. */
interface Block {
    readonly triangles: readonly number[];
    readonly min: [number, number, number];
    readonly max: [number, number, number];
}
/** The outside of a model in one state: finds what a shot hits first, and cuts out what a mark covers. */
export class ModelSurface {
    /** By the number of the part, in steps of the pack from its pivot. */
    private readonly blocks: Block[][];
    /** The way from the origin of the model to the pivot of each part, x, y, z. */
    private readonly origins: Float32Array;
    /** For each part the one that carries what is on it: parts that vanish now and then cannot. */
    private readonly carriers: number[];
    private readonly rest: Float32Array;
    private box?: readonly [Vector, Vector];
    private top?: number;
    /** @param isSimple Only the big shapes, as weak devices show them */
    constructor(private readonly model: LoadedModel, private readonly state: string, isSimple: boolean) {
        const { def } = model, { parts } = def;
        this.rest = new Pose(def).matrices;
        this.origins = new Float32Array(parts.length * 3);
        parts.forEach(({ parent, pivot }, i) => pivot.forEach((way, axis) => (this.origins[i * 3 + axis] = way + (parent < 0 ? 0 : this.origins[parent * 3 + axis]))));
        const vanishing = findVanishing(def), body = Math.max(0, parts.findIndex((_, i) => !vanishing.has(i)));
        const carry = (i: number): number => {
            const { parent } = parts[i], below = parent < 0 ? body : carry(parent);
            return vanishing.has(i) || (parent >= 0 && below !== parent) ? below : i;
        };
        this.carriers = parts.map((_, i) => carry(i));
        // Marks do not follow bolts and handles, which are only drawn close up.
        this.blocks = this.group(model.range(state, isSimple ? 'core' : 'detail'));
    }
    /** Whether a part can hold a mark, because it is always there. */
    isFirm(part: number): boolean {
        return this.carriers[part] === part;
    }
    /** The way from the origin of the model to the pivot of a part, everything at rest. */
    pivotOf(part: number): Vector {
        const { origins } = this;
        return { x: origins[part * 3], y: origins[part * 3 + 1], z: origins[part * 3 + 2] };
    }
    /** Two corners of the box around its bulk, everything at rest. */
    get bulk(): readonly [Readonly<Vector>, Readonly<Vector>] {
        return this.box ??= this.measure();
    }
    /** Height that only masts and other thin things rise above, everything at rest. */
    get roof(): number {
        return this.top ??= this.findRoof();
    }
    /** Where the first point of this name is, everything at rest. */
    locate(name: string): Readonly<Vector> | undefined {
        const { origins, model: { def: { points } } } = this, point = points?.[name];
        if (!point?.at.length) {
            return undefined;
        }
        const { part, parts: [own = part] = [], at: [[x, y, z]] } = point;
        return { x: x + origins[own * 3], y: y + origins[own * 3 + 1], z: z + origins[own * 3 + 2] };
    }
    /**
     * What a ray meets first.
     * @param from Where it begins, in the space of the model
     * @param way Its direction, a unit vector
     */
    cast(from: Readonly<Vector>, way: Readonly<Vector>, { matrices = this.rest, reach = Infinity, isSolid, passes }: Casting = {}): ModelSpot | undefined {
        const { blocks, origins, carriers } = this;
        const ray = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };
        let best: Meeting = { distance: reach / POSITION_STEP, nx: 0, ny: 0, nz: 0, triangle: -1, u: 0, v: 0 }, found: ModelSpot | undefined, partMet = 0;
        for (let part = 0; part < blocks.length; part++) {
            if (!blocks[part].length || (isSolid && !isSolid(part)) || !toPart(matrices, part, from, way, ray)) {
                continue;
            }
            const before = best;
            for (const block of blocks[part]) {
                if (reaches(block, ray, best.distance)) {
                    best = this.meet(block, ray, best, passes);
                }
            }
            if (best !== before) {
                const { distance, nx, ny, nz } = best;
                partMet = part;
                found = {
                    piece: carriers[part], x: (ray.x + ray.dx * distance) * POSITION_STEP + origins[part * 3],
                    y: (ray.y + ray.dy * distance) * POSITION_STEP + origins[part * 3 + 1], z: (ray.z + ray.dz * distance) * POSITION_STEP + origins[part * 3 + 2], nx, ny, nz,
                };
            }
        }
        return found && { ...found, paint: this.readPaint(best, partMet) };
    }
    /** What the picture shows where a ray has met a triangle. */
    private readPaint({ triangle, u, v }: Meeting, part: number): SpotPaint {
        const { index: { array: corners }, attributes: { aPart: { array: parts } } } = this.model.source, a = corners[triangle];
        return { part, color: this.readColor(a, corners[triangle + 1], corners[triangle + 2], u, v), kind: parts[a * 4 + 1] };
    }
    /** @param a Numbers of the three corners, @param u, v shares of the second and the third one */
    private readColor(a: number, b: number, c: number, u: number, v: number): number {
        const { attributes: { aTexel: { array: texels } }, findColor } = this.model.source;
        const x = texels[a * 2] + (texels[b * 2] - texels[a * 2]) * u + (texels[c * 2] - texels[a * 2]) * v;
        const y = texels[a * 2 + 1] + (texels[b * 2 + 1] - texels[a * 2 + 1]) * u + (texels[c * 2 + 1] - texels[a * 2 + 1]) * v;
        // The picture itself is only on the graphics card by now.
        return findColor?.(x, y) ?? 0;
    }
    /**
     * Where a place that was found at rest is now, in the space of the model.
     * @param m `Pose.matrices`
     */
    follow({ piece, x, y, z }: ModelSpot, m: Float32Array, target: Vector): void {
        const { origins } = this, at = piece * 12;
        const px = x - origins[piece * 3], py = y - origins[piece * 3 + 1], pz = z - origins[piece * 3 + 2];
        target.x = m[at] * px + m[at + 1] * py + m[at + 2] * pz + m[at + 3];
        target.y = m[at + 4] * px + m[at + 5] * py + m[at + 6] * pz + m[at + 7];
        target.z = m[at + 8] * px + m[at + 9] * py + m[at + 10] * pz + m[at + 11];
    }
    /** The same for the direction out of the surface there. */
    turn({ piece, nx, ny, nz }: ModelSpot, m: Float32Array, target: Vector): void {
        const at = piece * 12;
        target.x = m[at] * nx + m[at + 1] * ny + m[at + 2] * nz;
        target.y = m[at + 4] * nx + m[at + 5] * ny + m[at + 6] * nz;
        target.z = m[at + 8] * nx + m[at + 9] * ny + m[at + 10] * nz;
    }
    /**
     * The spot with the direction of everything around it that looks towards a shot: bolts and edges do not count for much.
     * @param way Direction of the shot in the space of the model
     * @param m `Pose.matrices`
     */
    smooth(spot: ModelSpot, { x, y, z }: Readonly<Vector>, reach: number, m: Float32Array = this.rest): ModelSpot {
        const sum = { x: spot.nx, y: spot.ny, z: spot.nz }, at = spot.piece * 12;
        const wayX = m[at] * x + m[at + 4] * y + m[at + 8] * z, wayY = m[at + 1] * x + m[at + 5] * y + m[at + 9] * z, wayZ = m[at + 2] * x + m[at + 6] * y + m[at + 10] * z;
        this.visit(spot, reach, (_a, _b, _c, nx, ny, nz, area) => {
            if (nx * wayX + ny * wayY + nz * wayZ < -FACING) {
                const weight = Math.min(area, reach * reach);
                sum.x += nx * weight;
                sum.y += ny * weight;
                sum.z += nz * weight;
            }
        });
        const length = Math.hypot(sum.x, sum.y, sum.z);
        return length > 0 ? { ...spot, nx: sum.x / length, ny: sum.y / length, nz: sum.z / length } : spot;
    }
    /**
     * Cuts out what lies below a picture. Undefined if there is nothing.
     * @param isSolid Tells which parts can get something of it, all of them if left out
     */
    cut(spot: ModelSpot, { right, up, halfWidth, halfHeight, depth, facing = FACING, accepts }: PictureFrame, isSolid?: (part: number) => boolean): Patch | undefined {
        const places: number[] = [], normals: number[] = [], shares: number[] = [], pieces: number[] = [], indices: number[] = [];
        const { origins, model: { source: { attributes: { position: { array: p }, aNormal: { array: sides } } } } } = this;
        const triangle = new Array<number>(FIELDS * 3).fill(0), known = new Map<number, number>();
        /** @returns Its number in the patch */
        const add = (corners: readonly number[], at: number, part: number): number => {
            const length = Math.hypot(corners[at + 3], corners[at + 4], corners[at + 5]) || 1;
            places.push(corners[at] - origins[part * 3], corners[at + 1] - origins[part * 3 + 1], corners[at + 2] - origins[part * 3 + 2]);
            normals.push(corners[at + 3] / length, corners[at + 4] / length, corners[at + 5] / length);
            shares.push(corners[at + 6] / 2 + 0.5, 0.5 - corners[at + 7] / 2);
            return pieces.push(part) - 1;
        };
        this.visit(spot, Math.hypot(halfWidth, halfHeight), (a, b, c, nx, ny, nz, area, part) => {
            if (nx * spot.nx + ny * spot.ny + nz * spot.nz < facing || (isSolid && !isSolid(part)) || (accepts && !accepts(this.readColor(a / 4, b / 4, c / 4, 1 / 3, 1 / 3), area))) {
                return;
            }
            for (let k = 0; k < 3; k++) {
                const vertex = k === 0 ? a : k === 1 ? b : c, at = k * FIELDS;
                let across = 0, along = 0;
                for (let axis = 0; axis < 3; axis++) {
                    const place = p[vertex + axis] * POSITION_STEP + origins[part * 3 + axis], way = place - (axis === 0 ? spot.x : axis === 1 ? spot.y : spot.z);
                    triangle[at + axis] = place;
                    triangle[at + 3 + axis] = sides[vertex + axis];
                    across += way * (axis === 0 ? right.x : axis === 1 ? right.y : right.z);
                    along += way * (axis === 0 ? up.x : axis === 1 ? up.y : up.z);
                }
                triangle[at + 6] = across / halfWidth;
                triangle[at + 7] = along / halfHeight;
            }
            const [u0, v0, u1, v1, u2, v2] = [6, 7, 6 + FIELDS, 7 + FIELDS, 6 + FIELDS * 2, 7 + FIELDS * 2].map((field) => triangle[field]);
            if (isBeside(u0, u1, u2, 0, 1) || isBeside(v0, v1, v2, 0, 1)) {
                return;
            }
            const isWhole = Math.max(Math.abs(u0), Math.abs(u1), Math.abs(u2), Math.abs(v0), Math.abs(v1), Math.abs(v2)) <= 1;
            const polygon = isWhole ? triangle : clip(clip(clip(clip(triangle, 6, 1), 6, -1), 7, 1), 7, -1), count = polygon.length / FIELDS;
            if (count < 3 || !isWithin(polygon, spot, depth)) {
                return;
            }
            const numbers: number[] = [];
            for (let i = 0; i < count; i++) {
                // Triangles that lie inside share their corners as in the model.
                const vertex = !isWhole ? undefined : i === 0 ? a : i === 1 ? b : c;
                const number = (vertex === undefined ? undefined : known.get(vertex)) ?? add(polygon, i * FIELDS, part);
                if (vertex !== undefined) {
                    known.set(vertex, number);
                }
                numbers.push(number);
            }
            for (let i = 2; i < count; i++) {
                indices.push(numbers[0], numbers[i - 1], numbers[i]);
            }
        });
        return pieces.length ? {
            count: pieces.length, places: new Float32Array(places), normals: new Float32Array(normals), shares: new Float32Array(shares),
            pieces: new Uint8Array(pieces), indices: new Uint16Array(indices),
        } : undefined;
    }
    private measure(): readonly [Vector, Vector] {
        const { state, origins, model: { def: { parts }, source: { index, attributes } } } = this, slender: boolean[] = [];
        parts.forEach(({ name, parent }) => slender.push(SLENDER.test(name) || !!slender[parent]));
        const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
        // Without its details: an antenna is none of it.
        const [first, count] = this.model.range(state, 'core');
        for (let i = first; i < first + count; i++) {
            const vertex = index.array[i] * 4, part = attributes.aPart.array[vertex];
            for (let axis = 0; axis < 3 && !slender[part]; axis++) {
                const place = attributes.position.array[vertex + axis] * POSITION_STEP + origins[part * 3 + axis];
                min[axis] = Math.min(min[axis], place);
                max[axis] = Math.max(max[axis], place);
            }
        }
        return [{ x: min[0], y: min[1], z: min[2] }, { x: max[0], y: max[1], z: max[2] }];
    }
    private findRoof(): number {
        const { blocks, origins, model: { source: { attributes, index } } } = this, p = attributes.position.array, tops: (readonly [height: number, area: number])[] = [];
        let left = 0;
        blocks.forEach((own, part) => own.forEach(({ triangles }) => triangles.forEach((i) => {
            const [a, b, c] = [0, 1, 2].map((k) => index.array[i + k] * 4), u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
            const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
            tops.push([Math.max(p[a + 1], p[b + 1], p[c + 1]) * POSITION_STEP + origins[part * 3 + 1], area]);
            left += area * THIN;
        })));
        return tops.sort(([a], [b]) => b - a).find(([, area]) => (left -= area) <= 0)?.[0] ?? 0;
    }
    private group([first, count]: readonly [number, number]): Block[][] {
        const { model: { def, source: { index, attributes } } } = this, blocks: Block[][] = def.parts.map(() => []);
        const position = attributes.position.array, partOf = attributes.aPart.array;
        let open: { triangles: number[]; min: Block['min']; max: Block['max'] } | undefined, openPart = -1;
        for (let i = first; i < first + count; i += 3) {
            const part = partOf[index.array[i] * 4];
            if (!open || part !== openPart || open.triangles.length === BLOCK) {
                open = { triangles: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
                openPart = part;
                blocks[part].push(open);
            }
            open.triangles.push(i);
            for (let k = 0; k < 3; k++) {
                for (let axis = 0; axis < 3; axis++) {
                    const place = position[index.array[i + k] * 4 + axis];
                    open.min[axis] = Math.min(open.min[axis], place);
                    open.max[axis] = Math.max(open.max[axis], place);
                }
            }
        }
        return blocks;
    }
    /** The nearest triangle of a block that a ray meets from outside, or what was found before. */
    private meet({ triangles }: Block, { x, y, z, dx, dy, dz }: Ray, before: Meeting, passes?: Casting['passes']): Meeting {
        const { attributes, index } = this.model.source, p = attributes.position.array, corners = index.array, parts = attributes.aPart.array;
        let best = before;
        for (const i of triangles) {
            const a = corners[i] * 4, b = corners[i + 1] * 4, c = corners[i + 2] * 4;
            const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
            const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
            const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, size = ux * hx + uy * hy + uz * hz;
            if (size < 1e-6) {
                continue;
            }
            const sx = x - p[a], sy = y - p[a + 1], sz = z - p[a + 2], u = sx * hx + sy * hy + sz * hz;
            if (u < 0 || u > size) {
                continue;
            }
            const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = dx * qx + dy * qy + dz * qz;
            const distance = (vx * qx + vy * qy + vz * qz) / size;
            if (v < 0 || u + v > size || distance < 0 || distance >= best.distance || passes?.(parts[a + 1])) {
                continue;
            }
            const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, length = Math.hypot(nx, ny, nz);
            best = { distance, nx: nx / length, ny: ny / length, nz: nz / length, triangle: i, u: u / size, v: v / size };
        }
        return best;
    }
    /**
     * Shows all triangles near a spot, at rest, that can hold a mark.
     * @param show Gets where the numbers of the three corners begin, the normal of the triangle, its area and the number of its part
     */
    private visit(spot: Readonly<Vector>, reach: number, show: (a: number, b: number, c: number, nx: number, ny: number, nz: number, area: number, part: number) => void): void {
        const { blocks, origins, model: { source: { attributes, index: { array: corners } } } } = this, p = attributes.position.array, room = reach / POSITION_STEP;
        for (let part = 0; part < blocks.length; part++) {
            if (!blocks[part].length || !this.isFirm(part)) {
                continue;
            }
            const x = (spot.x - origins[part * 3]) / POSITION_STEP, y = (spot.y - origins[part * 3 + 1]) / POSITION_STEP, z = (spot.z - origins[part * 3 + 2]) / POSITION_STEP;
            for (const { triangles, min, max } of blocks[part]) {
                if (x < min[0] - room || x > max[0] + room || y < min[1] - room || y > max[1] + room || z < min[2] - room || z > max[2] + room) {
                    continue;
                }
                for (const i of triangles) {
                    const a = corners[i] * 4, b = corners[i + 1] * 4, c = corners[i + 2] * 4;
                    if (isBeside(p[a], p[b], p[c], x, room) || isBeside(p[a + 1], p[b + 1], p[c + 1], y, room) || isBeside(p[a + 2], p[b + 2], p[c + 2], z, room)) {
                        continue;
                    }
                    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
                    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
                    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, size = Math.hypot(nx, ny, nz);
                    if (size > 0) {
                        show(a, b, c, nx / size, ny / size, nz / size, size / 2 * POSITION_STEP ** 2, part);
                    }
                }
            }
        }
    }
}
interface Ray extends Vector {
    dx: number;
    dy: number;
    dz: number;
}
interface Meeting {
    readonly distance: number;
    readonly nx: number;
    readonly ny: number;
    readonly nz: number;
    /** Where the numbers of its corners begin, and the shares of the second and the third corner at that place. */
    readonly triangle: number;
    readonly u: number;
    readonly v: number;
}
const surfaces = new WeakMap<LoadedModel, Map<string, ModelSurface>>();
/** @param state As in `Figure.state` */
export function getSurface(model: LoadedModel, state: string, isSimple = false): ModelSurface {
    let known = surfaces.get(model);
    if (!known) {
        surfaces.set(model, (known = new Map()));
    }
    const key = `${model.def.states?.[state] ? state : ''}/${isSimple}`;
    let surface = known.get(key);
    if (!surface) {
        known.set(key, (surface = new ModelSurface(model, state, isSimple)));
    }
    return surface;
}
/** Whether three numbers all lie on one side of a stretch around a middle. */
function isBeside(a: number, b: number, c: number, middle: number, room: number): boolean {
    return Math.min(a, b, c) > middle + room || Math.max(a, b, c) < middle - room;
}
/** Numbers of the parts that are not shown all the time, or jump back again and again as the links of a track do. */
function findVanishing({ anims = {} }: ModelDef): Set<number> {
    return new Set(Object.values(anims).flatMap((anim) =>
        anim.kind === 'tread' || anim.kind === 'frames' || anim.kind === 'belt' ? anim.parts : anim.kind === 'blink' ? [anim.part] : anim.kind === 'spin' && anim.blades ? [anim.blades.part] : []));
}
/** Takes a ray into the space of a part, in the steps of the pack. False if the part is not shown. */
function toPart(m: Float32Array, part: number, from: Readonly<Vector>, way: Readonly<Vector>, ray: Ray): boolean {
    const at = part * 12, x = from.x - m[at + 3], y = from.y - m[at + 7], z = from.z - m[at + 11];
    ray.x = (m[at] * x + m[at + 4] * y + m[at + 8] * z) / POSITION_STEP;
    ray.y = (m[at + 1] * x + m[at + 5] * y + m[at + 9] * z) / POSITION_STEP;
    ray.z = (m[at + 2] * x + m[at + 6] * y + m[at + 10] * z) / POSITION_STEP;
    ray.dx = m[at] * way.x + m[at + 4] * way.y + m[at + 8] * way.z;
    ray.dy = m[at + 1] * way.x + m[at + 5] * way.y + m[at + 9] * way.z;
    ray.dz = m[at + 2] * way.x + m[at + 6] * way.y + m[at + 10] * way.z;
    return ray.dx !== 0 || ray.dy !== 0 || ray.dz !== 0;
}
/** Whether a ray gets into the box around a block before that distance. */
function reaches({ min, max }: Block, { x, y, z, dx, dy, dz }: Ray, distance: number): boolean {
    let from = 0, to = distance;
    for (let axis = 0; axis < 3; axis++) {
        const start = axis === 0 ? x : axis === 1 ? y : z, way = axis === 0 ? dx : axis === 1 ? dy : dz;
        if (Math.abs(way) < 1e-9) {
            if (start < min[axis] || start > max[axis]) {
                return false;
            }
            continue;
        }
        const near = (min[axis] - start) / way, far = (max[axis] - start) / way;
        from = Math.max(from, Math.min(near, far));
        to = Math.min(to, Math.max(near, far));
    }
    return from <= to;
}
/** Cuts off what lies beyond the edge of the picture. @param field Number in a vertex that is at most 1, or at least -1 */
function clip(polygon: readonly number[], field: number, side: 1 | -1): number[] {
    const kept: number[] = [];
    for (let i = 0; i < polygon.length; i += FIELDS) {
        const next = (i + FIELDS) % polygon.length, here = 1 - polygon[i + field] * side, there = 1 - polygon[next + field] * side;
        if (here >= 0) {
            kept.push(...polygon.slice(i, i + FIELDS));
        }
        if (here >= 0 !== there >= 0) {
            const share = here / (here - there);
            for (let n = 0; n < FIELDS; n++) {
                kept.push(polygon[i + n] + (polygon[next + n] - polygon[i + n]) * share);
            }
        }
    }
    return kept;
}
/** Whether any corner of it is near enough to the plane of the picture. */
function isWithin(polygon: readonly number[], { x, y, z, nx, ny, nz }: ModelSpot, depth: number): boolean {
    let nearest = Infinity, first = 0;
    for (let i = 0; i < polygon.length; i += FIELDS) {
        const height = (polygon[i] - x) * nx + (polygon[i + 1] - y) * ny + (polygon[i + 2] - z) * nz;
        first ||= height;
        // It lies in the plane if it has corners on both sides.
        nearest = height * first < 0 ? 0 : Math.min(nearest, Math.abs(height));
        if (nearest <= depth) {
            return true;
        }
    }
    return false;
}
