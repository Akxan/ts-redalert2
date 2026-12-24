import { IndexedCanvas } from "../../core/IndexedCanvas";
import type { VoxelCloud } from "./VoxelCloud";
type Axis = readonly [number, number, number];
/** How a model is looked at: the directions of the screen in the space of the model. */
export interface View {
    right: Axis;
    down: Axis;
    /** From the model to the viewer. */
    near: Axis;
}
/** Where the light comes from on the screen: right, down, towards the viewer. */
const LIGHT: Axis = [-0.46, -0.72, 0.52];
/** Half the width a voxel covers on the screen, so that no holes show between voxels. */
const VOXEL_REACH = 0.74;
/** Palette index for a voxel. `light` is about 0.4 to 1.25, `inside` means that its back is seen. */
export type VoxelPainter = (voxel: number, light: number, inside: boolean) => number;
/** The angle the match is seen from. `direction` in degrees as in the match, 0 is up right on the screen. */
export function getGameView(direction: number): View {
    const angle = (direction * Math.PI) / 180;
    const sum = Math.sin(angle) + Math.cos(angle);
    const difference = Math.cos(angle) - Math.sin(angle);
    const { SQRT1_2 } = Math;
    const flat = SQRT1_2 / 2;
    const rise = Math.sqrt(3) / 2;
    return {
        right: [difference * SQRT1_2, -sum * SQRT1_2, 0],
        down: [-sum * flat, -difference * flat, -rise],
        near: [-sum * SQRT1_2 * rise, -difference * SQRT1_2 * rise, 0.5],
    };
}
/** Views of a piece that turns over: the first shows its broad side, the last its edge. */
export function getTumbleViews(cloud: VoxelCloud, count: number): View[] {
    const { min, max } = cloud.getBounds();
    const axes = [0, 1, 2].sort((a, b) => max[b] - min[b] - (max[a] - min[a]));
    const unit = (axis: number): Axis => [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0];
    const [right, down, near] = axes.map(unit);
    return Array.from({ length: count }, (_, i) => {
        // Never exactly from the front: a little depth makes it a body.
        const angle = 0.3 + (i / Math.max(1, count - 1)) * 1.15;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const mix = (a: Axis, b: Axis, x: number, y: number): Axis => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
        return { right, down: mix(down, near, cos, -sin), near: mix(near, down, cos, sin) };
    });
}
/** Draws a model without smoothing, its centre of rotation is the centre of the canvas. */
export function drawCloud(cloud: VoxelCloud, view: View, paint: VoxelPainter, center: Axis = getCenter(cloud)): IndexedCanvas {
    const { positions, normals, count } = cloud;
    const xs = new Float32Array(count);
    const ys = new Float32Array(count);
    let halfWidth = 1;
    let halfHeight = 1;
    for (let i = 0; i < count; i++) {
        const x = positions[i * 3] - center[0];
        const y = positions[i * 3 + 1] - center[1];
        const z = positions[i * 3 + 2] - center[2];
        xs[i] = dot(view.right, x, y, z);
        ys[i] = dot(view.down, x, y, z);
        halfWidth = Math.max(halfWidth, Math.abs(xs[i]));
        halfHeight = Math.max(halfHeight, Math.abs(ys[i]));
    }
    const canvas = new IndexedCanvas(Math.ceil(halfWidth + 1) * 2, Math.ceil(halfHeight + 1) * 2);
    const { width, height, data } = canvas;
    const depths = new Float32Array(data.length).fill(-Infinity);
    for (let i = 0; i < count; i++) {
        const depth = dot(view.near, positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
        const nx = normals[i * 3];
        const ny = normals[i * 3 + 1];
        const nz = normals[i * 3 + 2];
        const inside = dot(view.near, nx, ny, nz) < -0.05;
        const facing = dot(view.right, nx, ny, nz) * LIGHT[0] + dot(view.down, nx, ny, nz) * LIGHT[1] + dot(view.near, nx, ny, nz) * LIGHT[2];
        const color = paint(i, 0.42 + 0.8 * Math.max(0, inside ? -facing : facing), inside);
        const left = Math.ceil(xs[i] + width / 2 - VOXEL_REACH - 0.5);
        const right = Math.floor(xs[i] + width / 2 + VOXEL_REACH - 0.5);
        const top = Math.ceil(ys[i] + height / 2 - VOXEL_REACH - 0.5);
        const bottom = Math.floor(ys[i] + height / 2 + VOXEL_REACH - 0.5);
        for (let y = top; y <= bottom; y++) {
            for (let x = left; x <= right; x++) {
                const at = x + y * width;
                if (depth > depths[at]) {
                    depths[at] = depth;
                    data[at] = color;
                }
            }
        }
    }
    return canvas;
}
export function getCenter(cloud: VoxelCloud): Axis {
    const { min, max } = cloud.getBounds();
    return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
}
function dot(axis: Axis, x: number, y: number, z: number): number {
    return axis[0] * x + axis[1] * y + axis[2] * z;
}
