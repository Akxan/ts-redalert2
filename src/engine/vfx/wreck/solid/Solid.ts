import { createNoise } from "../../core/IndexedCanvas";
import { VfxRandom } from "../../core/VfxRandom";
import type { VoxelCloud } from "../cut/VoxelCloud";
import { encodeDirection } from "./directions";
import type { Skin } from "../skin/SkinModel";
import type { PaintSet } from "./paints";
/** A solid is felt out along its axes and its diagonals, both ways, for the points it can lie on. */
const PROBES = 7;
/** A thin part resists turning at least like a rod of this thickness. */
const MIN_THICKNESS = 2;
/** Size of the patches of soot, in voxels. */
const PATCH = 0.19;
export interface Place {
    x: number;
    y: number;
    z: number;
}
/**
 * What a piece of something looks like from all sides: a shell of coloured voxels around its centre of mass. One voxel is one pixel.
 * In the 3D view it has the skin of a model instead, then every triangle of that counts as a voxel.
 */
export class Solid {
    readonly count: number;
    /** Largest distance from the centre. */
    readonly radius: number;
    /** x, y, z of the points that touch the ground first. */
    readonly support: Float32Array;
    /** Resistance against turning around each axis, per unit of mass. */
    readonly inertia: readonly [number, number, number];
    /** Half its size along each axis. */
    readonly half: readonly [number, number, number];
    /**
     * @param places x, y, z of each voxel from the centre: to the front, to the left, up
     * @param facings Number of the direction it faces
     * @param paints First tone of its colour
     * @param grain Soot covers the voxels with the lowest values first
     * @param glow 255 = the hottest place when the solid is hot
     */
    constructor(readonly places: Float32Array, readonly facings: Uint8Array, readonly paints: Uint8Array, readonly grain: Uint8Array,
        readonly glow: Uint8Array, readonly set: PaintSet, readonly skin?: Skin) {
        this.count = facings.length;
        this.size = skin ? measureSkin(skin) : this.count;
        const { radius, inertia, half, support } = measure(skin ? getCorners(skin) : places);
        this.radius = radius;
        this.inertia = inertia;
        this.half = half;
        this.support = support;
    }
    /** How large its surface is: about so many pixels. */
    readonly size: number;
    /** Counts up when its colours have changed. */
    changes = 0;
    /** The same shape with colours of its own that can be changed. */
    clone(): Solid {
        const copy: Solid = Object.create(Solid.prototype);
        const { paints, glow, skin } = this;
        return Object.assign(copy, this, { paints: paints.slice(), glow: glow.slice(), skin: skin && { ...skin, surfaces: skin.surfaces?.slice() } });
    }
}
/** A solid and where its centre was in the space of the thing it was taken from. */
export interface Part {
    solid: Solid;
    center: Place;
}
/** A copy that keeps the traces of the hits on the whole thing. */
export function scar(solid: Solid, scars: Skin["scars"]): Solid {
    const own = solid.clone();
    if (own.skin) {
        own.skin.scars = scars;
    }
    return own;
}
export interface Voxels {
    places: ArrayLike<number>;
    facings: ArrayLike<number>;
    paints: ArrayLike<number>;
    grain: ArrayLike<number>;
    glow: ArrayLike<number>;
    set: PaintSet;
    skin?: Skin;
}
/** Makes a solid of the voxels in `picked`. */
export function createPart({ places, facings, paints, grain, glow, set, skin }: Voxels, picked: ArrayLike<number>): Part {
    const count = picked.length;
    const center = getCenter(places, picked, skin);
    const { x, y, z } = center;
    const own = {
        places: new Float32Array(count * 3), facings: new Uint8Array(count), paints: new Uint8Array(count), grain: new Uint8Array(count),
        glow: new Uint8Array(count),
    };
    for (let i = 0; i < count; i++) {
        const from = picked[i];
        own.places[i * 3] = places[from * 3] - x;
        own.places[i * 3 + 1] = places[from * 3 + 1] - y;
        own.places[i * 3 + 2] = places[from * 3 + 2] - z;
        own.facings[i] = facings[from];
        own.paints[i] = paints[from];
        own.grain[i] = grain[from];
        own.glow[i] = glow[from];
    }
    return { solid: new Solid(own.places, own.facings, own.paints, own.grain, own.glow, set, skin && cutSkin(skin, picked, center)), center };
}
/** Middle of the voxels in `picked`. Large triangles of a skin weigh more. */
export function getCenter(places: ArrayLike<number>, picked: ArrayLike<number>, skin?: Skin): Place {
    let x = 0;
    let y = 0;
    let z = 0;
    let total = 0;
    for (let i = 0; i < picked.length; i++) {
        const from = picked[i] * 3;
        const weight = skin ? skin.mesh.areas[skin.triangles[picked[i]]] : 1;
        x += places[from] * weight;
        y += places[from + 1] * weight;
        z += places[from + 2] * weight;
        total += weight;
    }
    return { x: x / total, y: y / total, z: z / total };
}
function cutSkin({ mesh, triangles, origin, isMassive, surfaces, scars }: Skin, picked: ArrayLike<number>, { x, y, z }: Place): Skin {
    const own = new Uint32Array(picked.length), looks = surfaces && new Uint8Array(picked.length);
    for (let i = 0; i < picked.length; i++) {
        own[i] = triangles[picked[i]];
        if (looks) {
            looks[i] = surfaces![picked[i]];
        }
    }
    return { mesh, triangles: own, origin: { x: origin.x + x, y: origin.y + y, z: origin.z + z }, isMassive, surfaces: looks, scars };
}
/** Area of some of the triangles of a skin, or of all of them, in square voxels. */
export function measureSkin({ mesh: { areas }, triangles }: Skin, picked?: ArrayLike<number>): number {
    const { length } = picked ?? triangles;
    let sum = 0;
    for (let i = 0; i < length; i++) {
        sum += areas[triangles[picked ? picked[i] : i]];
    }
    return sum;
}
/** x, y, z of all corners of a skin from the centre of its solid. */
function getCorners({ mesh: { corners, points }, triangles, origin }: Skin): Float32Array {
    const places = new Float32Array(triangles.length * 9), { x, y, z } = origin;
    for (let i = 0; i < triangles.length; i++) {
        for (let k = 0; k < 3; k++) {
            const corner = corners[triangles[i] * 3 + k] * 3, at = (i * 3 + k) * 3;
            places[at] = points[corner] - x;
            places[at + 1] = points[corner + 1] - y;
            places[at + 2] = points[corner + 2] - z;
        }
    }
    return places;
}
export function solidFromCloud(cloud: VoxelCloud, set: PaintSet, name: string): Part {
    const { count, positions, normals, colors } = cloud;
    const facings = new Uint8Array(count);
    const paints = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
        facings[i] = encodeDirection(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);
        paints[i] = set.tones[colors[i]];
    }
    const voxels = { places: positions, facings, paints, grain: createGrain(positions, VfxRandom.fromName(name)), glow: new Uint8Array(count), set };
    return createPart(voxels, range(count));
}
/** Patches a few voxels wide with single voxels around them, evenly spread from 0 to 255. */
export function createGrain(places: ArrayLike<number>, random: VfxRandom): Uint8Array {
    const noise = createNoise(random);
    const count = places.length / 3;
    const grain = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
        const x = places[i * 3] * PATCH;
        const y = places[i * 3 + 1] * PATCH;
        const z = places[i * 3 + 2] * PATCH;
        const value = noise(x + 40, y + z * 0.8 + 40) * 0.6 + noise(x * 2.3 + z + 90, y * 2.3 + 90) * 0.4;
        grain[i] = Math.min(255, Math.max(0, (value - 0.2) * 1.66 * 255 + random.spread(14)));
    }
    return grain;
}
export function range(count: number): Uint32Array {
    const numbers = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
        numbers[i] = i;
    }
    return numbers;
}
/** All in one pass, solids can have very many voxels. */
function measure(places: Float32Array): Pick<Solid, "radius" | "inertia" | "half" | "support"> {
    const count = places.length / 3;
    let xx = 0;
    let yy = 0;
    let zz = 0;
    let farthest = 0;
    const lowest = new Float32Array(PROBES).fill(Infinity);
    const highest = new Float32Array(PROBES).fill(-Infinity);
    const first = new Uint32Array(PROBES);
    const last = new Uint32Array(PROBES);
    const probe = new Float32Array(PROBES);
    for (let i = 0; i < places.length; i += 3) {
        const x = places[i];
        const y = places[i + 1];
        const z = places[i + 2];
        xx += x * x;
        yy += y * y;
        zz += z * z;
        farthest = Math.max(farthest, x * x + y * y + z * z);
        probe[0] = x;
        probe[1] = y;
        probe[2] = z;
        probe[3] = x + y + z;
        probe[4] = x + y - z;
        probe[5] = x - y + z;
        probe[6] = x - y - z;
        for (let k = 0; k < PROBES; k++) {
            const reach = probe[k];
            if (reach > highest[k]) {
                highest[k] = reach;
                last[k] = i;
            }
            if (reach < lowest[k]) {
                lowest[k] = reach;
                first[k] = i;
            }
        }
    }
    const [x, y, z] = [xx, yy, zz].map((sum) => sum / count + MIN_THICKNESS);
    return {
        radius: Math.sqrt(farthest), inertia: [y + z, x + z, x + y],
        half: [0, 1, 2].map((axis) => Math.max(highest[axis], -lowest[axis])) as [number, number, number],
        support: Float32Array.from([...new Set([...first, ...last])].flatMap((i) => [places[i], places[i + 1], places[i + 2]])),
    };
}
