import * as THREE from "three";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { MaterialKind, POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import type { ModelSpot, ModelSurface, Patch, PictureFrame } from "@/engine/view3d/model/ModelSurface";
import type { Area, MarkLook } from "./MarkPicture";
import { raise, tear, type Scraps } from "./relief";
import { isGlass } from "../matter";
/** World units between a surface and what is painted on it, and from one mark to the next one above it. */
const LIFT = 0.8;
const LAYER = 0.07;
/** Fourth byte of a vertex that belongs to a piece of a wreck, see `markPiece`. */
const PIECE = 128;
/** A surface that looks up more than this has no upper and lower edge. */
const LEVEL = 0.85;
/** What a mark reaches in front of the place that was hit and behind it, as a share of its size and at least so many world units. */
const DEPTH = 0.45;
const LEAST_DEPTH = 9;
/** Holes and scratches are on one plate only: so far from it, and turned away from it so little (cosine), is what gets a part of them. */
const SHARP_DEPTH = 6;
const SHARP_FACING = 0.6;
/** How far a furrow goes on from the place where the shot has touched the plate, as a share of half its length. */
const AHEAD = 0.7;
/** A mark that has got its place on a model. */
export interface PaintedPatch {
    readonly patch: Patch;
    readonly area: Area;
    /** Its left is on the right: twice as many shapes out of the same pictures. */
    readonly isMirrored?: boolean;
}
/** What a mark looks like on the surface of a model. */
export interface CutMark {
    /** Undefined if there is nothing below it. */
    readonly patch?: Patch;
    /** Torn metal that stands out of it. */
    readonly scraps?: Scraps;
}
/** Cuts out a mark with its shape. @param way Of the shot in the space of the model at rest, for marks that lie along it */
export function cutRelief(surface: ModelSurface, spot: ModelSpot, look: MarkLook, size: number, turn: number, seed: number, way?: readonly [number, number, number]): CutMark {
    const { relief } = look, { middle, frame } = findFrame(spot, look, size, turn, look.isAlong ? way : undefined), most = frame.halfWidth * frame.halfHeight * 4;
    // Panes that are only painted on a wall lie in triangles as large as that wall.
    const patch = surface.cut(middle, look.isPane ? { ...frame, accepts: (color, area) => area > most || isGlass(color) } : frame);
    // What hangs over the edge of a small part covers little of the picture, nothing stands out there.
    return { patch: patch && relief ? raise(patch, { frame, relief }) : patch, scraps: patch && relief ? tear(middle, frame, relief, surface.pivotOf(spot.piece), seed, (across, up) => isCovered(patch, (across + 1) / 2, (1 - up) / 2)) : undefined };
}
/**
 * @param turn Radians by which it is turned on surfaces without an upper edge, a little on all others
 * @param isSolid Tells which parts can get something of it, all of them if left out
 */
export function cutMark(surface: ModelSurface, spot: ModelSpot, look: MarkLook, size: number, turn: number, isSolid?: (part: number) => boolean): Patch | undefined {
    const { middle, frame } = findFrame(spot, look, size, turn);
    return surface.cut(middle, frame, isSolid);
}
/** Whether there is something of the surface below a place of a picture. */
function isCovered({ shares, indices }: Patch, u: number, v: number): boolean {
    for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = [indices[i] * 2, indices[i + 1] * 2, indices[i + 2] * 2];
        const side = (p: number, q: number) => (shares[q] - shares[p]) * (v - shares[p + 1]) - (shares[q + 1] - shares[p + 1]) * (u - shares[p]);
        const ab = side(a, b), bc = side(b, c), ca = side(c, a);
        if (ab >= 0 && bc >= 0 && ca >= 0 || ab <= 0 && bc <= 0 && ca <= 0) {
            return true;
        }
    }
    return false;
}
/** Where the picture of a mark lies. */
function findFrame(spot: ModelSpot, { width, height, above, isSharp }: MarkLook, size: number, turn: number, way?: readonly [number, number, number]): { middle: ModelSpot; frame: PictureFrame } {
    const { right, up } = way && findAxesAlong(spot, way) || findAxes(spot, turn), halfHeight = height * size / 2, halfWidth = width * size / 2;
    // What has run down begins at the place that was hit, and so does a furrow.
    const down = height * size * (0.5 - above), on = way ? halfWidth * AHEAD : 0;
    const middle = { ...spot, x: spot.x - up.x * down + right.x * on, y: spot.y - up.y * down + right.y * on, z: spot.z - up.z * down + right.z * on };
    return {
        middle, frame: isSharp ? { right, up, halfWidth, halfHeight, depth: SHARP_DEPTH, facing: SHARP_FACING }
            : { right, up, halfWidth, halfHeight, depth: Math.max(LEAST_DEPTH, Math.min(halfWidth, halfHeight) * 2 * DEPTH) },
    };
}
/** Marks as a model of their own that lies on another one like paint. Its vertices belong to the parts of that one. */
export function createCoat(model: LoadedModel, picture: THREE.DataTexture, patches: readonly PaintedPatch[]): LoadedModel {
    const count = patches.reduce((sum, { patch }) => sum + patch.count, 0), corners = patches.reduce((sum, { patch }) => sum + patch.indices.length, 0);
    const position = new Float32Array(count * 3), part = new Uint8Array(count * 4), normal = new Int8Array(count * 4), texel = new Float32Array(count * 2);
    const indices = count > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
    // Only a piece of a wreck has the picture of another pack.
    const { base } = model.source, isPiece = !!base;
    let first = 0, at = 0, lift = LIFT;
    for (const { patch: { places, normals, shares, pieces, indices: own, count: size }, area, isMirrored } of patches) {
        for (let i = 0; i < size; i++) {
            const to = first + i;
            for (let axis = 0; axis < 3; axis++) {
                position[to * 3 + axis] = (places[i * 3 + axis] + normals[i * 3 + axis] * lift) / POSITION_STEP;
                normal[to * 4 + axis] = Math.round(normals[i * 3 + axis] * 127);
            }
            part[to * 4] = pieces[i];
            part[to * 4 + 1] = MaterialKind.None;
            part[to * 4 + 3] = isPiece ? PIECE : 0;
            texel[to * 2] = area.x + (isMirrored ? 1 - shares[i * 2] : shares[i * 2]) * area.width;
            texel[to * 2 + 1] = area.y + shares[i * 2 + 1] * area.height;
        }
        for (const corner of own) {
            indices[at++] = first + corner;
        }
        first += size;
        lift += LAYER;
    }
    const parts = new THREE.BufferAttribute(part, 4);
    // Whole numbers in the shader.
    parts.gpuType = THREE.IntType;
    const { name, def, source: { pack } } = model, range: [number, number] = [0, corners];
    return {
        name, def: { kind: def.kind, bounds: def.bounds, parts: def.parts, range }, tops: model.tops, clip: () => undefined, range: () => range,
        source: {
            pack, picture, base, index: new THREE.BufferAttribute(indices, 1),
            attributes: {
                position: new THREE.BufferAttribute(position, 3), aPart: parts, aNormal: new THREE.BufferAttribute(normal, 4, true), aTexel: new THREE.BufferAttribute(texel, 2),
            },
        },
    };
}
/** The picture of something that lies along the way of a shot: to its right is where the shot went. Undefined if it came straight in. */
function findAxesAlong({ nx, ny, nz }: ModelSpot, [x, y, z]: readonly [number, number, number]): Pick<PictureFrame, "right" | "up"> | undefined {
    const into = x * nx + y * ny + z * nz, right = { x: x - nx * into, y: y - ny * into, z: z - nz * into }, length = Math.hypot(right.x, right.y, right.z);
    if (length < 0.05) {
        return undefined;
    }
    right.x /= length;
    right.y /= length;
    right.z /= length;
    return { right, up: { x: ny * right.z - nz * right.y, y: nz * right.x - nx * right.z, z: nx * right.y - ny * right.x } };
}
/** The directions to the right and to the upper edge of a picture that lies on a surface, for whoever looks at it from outside. */
function findAxes({ nx, ny, nz }: ModelSpot, turn: number): Pick<PictureFrame, "right" | "up"> {
    const isLevel = Math.abs(ny) > LEVEL, [x, y, z] = isLevel ? [1, 0, 0] : [0, 1, 0], along = x * nx + y * ny + z * nz;
    const length = Math.hypot(x - nx * along, y - ny * along, z - nz * along);
    const up = { x: (x - nx * along) / length, y: (y - ny * along) / length, z: (z - nz * along) / length };
    const right = { x: up.y * nz - up.z * ny, y: up.z * nx - up.x * nz, z: up.x * ny - up.y * nx };
    const angle = isLevel ? turn * Math.PI : turn * 0.3, cos = Math.cos(angle), sin = Math.sin(angle);
    const mix = (a: number, b: number) => ({ x: right.x * a + up.x * b, y: right.y * a + up.y * b, z: right.z * a + up.z * b });
    return { right: mix(cos, sin), up: mix(-sin, cos) };
}
