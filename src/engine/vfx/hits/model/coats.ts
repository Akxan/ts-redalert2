import * as THREE from "three";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { MaterialKind, POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import type { ModelSpot, ModelSurface, Patch, PictureFrame } from "@/engine/view3d/model/ModelSurface";
import type { Area, MarkLook } from "./MarkPicture";
/** World units between a surface and what is painted on it. */
const LIFT = 0.8;
/** A surface that looks up more than this has no upper and lower edge. */
const LEVEL = 0.85;
/** What a mark reaches in front of the place that was hit and behind it, as a share of its size and at least so many world units. */
const DEPTH = 0.45;
const LEAST_DEPTH = 9;
/** A mark that has got its place on a model. */
export interface PaintedPatch {
    readonly patch: Patch;
    readonly area: Area;
}
/**
 * @param turn Radians by which it is turned on surfaces without an upper edge, a little on all others
 * @param isSolid Tells which parts can get something of it, all of them if left out
 */
export function cutMark(surface: ModelSurface, spot: ModelSpot, { width, height, above }: MarkLook, size: number, turn: number, isSolid?: (part: number) => boolean): Patch | undefined {
    const { right, up } = findAxes(spot, turn), halfHeight = height * size / 2, halfWidth = width * size / 2;
    // What has run down begins at the place that was hit.
    const down = height * size * (0.5 - above);
    const middle = { ...spot, x: spot.x - up.x * down, y: spot.y - up.y * down, z: spot.z - up.z * down };
    const frame: PictureFrame = { right, up, halfWidth, halfHeight, depth: Math.max(LEAST_DEPTH, Math.min(halfWidth, halfHeight) * 2 * DEPTH) };
    return surface.cut(middle, frame, isSolid);
}
/** Marks as a model of their own that lies on another one like paint. Its vertices belong to the parts of that one. */
export function createCoat(model: LoadedModel, picture: THREE.DataTexture, patches: readonly PaintedPatch[]): LoadedModel {
    const count = patches.reduce((sum, { patch }) => sum + patch.count, 0), corners = patches.reduce((sum, { patch }) => sum + patch.indices.length, 0);
    const position = new Float32Array(count * 3), part = new Uint8Array(count * 4), normal = new Int8Array(count * 4), texel = new Float32Array(count * 2);
    const indices = count > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
    let first = 0, at = 0;
    for (const { patch: { places, normals, shares, pieces, indices: own, count: size }, area } of patches) {
        for (let i = 0; i < size; i++) {
            const to = first + i;
            for (let axis = 0; axis < 3; axis++) {
                position[to * 3 + axis] = (places[i * 3 + axis] + normals[i * 3 + axis] * LIFT) / POSITION_STEP;
                normal[to * 4 + axis] = Math.round(normals[i * 3 + axis] * 127);
            }
            part[to * 4] = pieces[i];
            part[to * 4 + 1] = MaterialKind.None;
            texel[to * 2] = area.x + shares[i * 2] * area.width;
            texel[to * 2 + 1] = area.y + shares[i * 2 + 1] * area.height;
        }
        for (const corner of own) {
            indices[at++] = first + corner;
        }
        first += size;
    }
    const parts = new THREE.BufferAttribute(part, 4);
    // Whole numbers in the shader.
    parts.gpuType = THREE.IntType;
    const { name, def, source: { pack } } = model, range: [number, number] = [0, corners];
    return {
        name, def: { kind: def.kind, bounds: def.bounds, parts: def.parts, range }, tops: model.tops, clip: () => undefined, range: () => range,
        source: {
            pack, picture, index: new THREE.BufferAttribute(indices, 1),
            attributes: {
                position: new THREE.BufferAttribute(position, 3), aPart: parts, aNormal: new THREE.BufferAttribute(normal, 4, true), aTexel: new THREE.BufferAttribute(texel, 2),
            },
        },
    };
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
