import { VOXEL } from "../units";
import type { Part } from "../solid/Solid";
import { BACK_OF_LEFT, BACK_OF_RIGHT, BOTTOM, LEFT_WALL, RIGHT_WALL, type VoxelList } from "./VoxelList";
/** Distance between the voxels inside, their pictures overlap. */
const STEP = 1.3 * VOXEL;
/** Brightness of the paint inside, so that broken stone is neither black nor white. */
const MIN_BRIGHTNESS = 0.42;
const MAX_BRIGHTNESS = 0.8;
/** Massive part of something, in world units from the north corner of its footprint on the ground. */
export interface Box {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    z0: number;
    z1: number;
}
/** Middle of the footprint of something, where the space of its voxels has its origin. */
export interface Middle {
    x: number;
    z: number;
}
/** Closes the sides that no picture shows. What the picture shows has to be in the list already. */
export function closeBoxes(boxes: readonly Box[], middle: Middle, list: VoxelList, color: number): void {
    for (const box of boxes) {
        const { x0, x1, y0, y1, z0, z1 } = box;
        const others = boxes.filter((other) => other !== box);
        const add = (x: number, y: number, z: number, facing: number) => {
            if (list.count < list.facings.length && !others.some((other) => isInside(other, x, z))) {
                list.add((middle.z - z) / VOXEL, (middle.x - x) / VOXEL, y / VOXEL, facing, color);
            }
        };
        for (let x = x0 + STEP / 2; x < x1; x += STEP) {
            for (let z = z0 + STEP / 2; z < z1; z += STEP) {
                add(x, y0, z, BOTTOM);
            }
            for (let y = y0; y < y1; y += STEP) {
                add(x, y, z0, BACK_OF_LEFT);
                add(x, y, z1, LEFT_WALL);
            }
        }
        for (let z = z0 + STEP / 2; z < z1; z += STEP) {
            for (let y = y0; y < y1; y += STEP) {
                add(x0, y, z, BACK_OF_RIGHT);
                add(x1, y, z, RIGHT_WALL);
            }
        }
    }
}
/** Voxels that `closeBoxes` adds at most. */
export function countClosing(boxes: readonly Box[]): number {
    return boxes.reduce((sum, { x0, x1, y0, y1, z0, z1 }) => {
        const [width, height, depth] = [x1 - x0, y1 - y0, z1 - z0].map((length) => Math.ceil(length / STEP) + 1);
        return sum + width * depth + 2 * height * (width + depth);
    }, 0);
}
/** Places inside of the boxes, from the centre of the solid that was made of them. */
export function fillBoxes(boxes: readonly Box[], middle: Middle, { center }: Part): Float32Array {
    const places: number[] = [];
    boxes.forEach(({ x0, x1, y0, y1, z0, z1 }, i) => {
        const others = boxes.slice(0, i);
        for (let x = x0 + STEP / 2; x < x1; x += STEP) {
            for (let z = z0 + STEP / 2; z < z1; z += STEP) {
                if (others.some((other) => isInside(other, x, z))) {
                    continue;
                }
                for (let y = y0; y < y1 - VOXEL; y += STEP) {
                    places.push((middle.z - z) / VOXEL - center.x, (middle.x - x) / VOXEL - center.y, y / VOXEL - center.z);
                }
            }
        }
    });
    return Float32Array.from(places);
}
/** The colour that most of the bright places of a picture have. */
export function findBrightColor(pixels: ArrayLike<number>, getColor: (index: number) => number): number {
    const counts = new Uint32Array(256);
    let any = 0;
    for (let i = 0; i < pixels.length; i++) {
        any ||= pixels[i];
        counts[pixels[i]] += pixels[i] ? 1 : 0;
    }
    let best = 0;
    for (let index = 1; index < counts.length; index++) {
        const color = getColor(index);
        const brightness = ((color >> 16) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11) / 255;
        if (counts[index] > counts[best] && brightness > MIN_BRIGHTNESS && brightness < MAX_BRIGHTNESS) {
            best = index;
        }
    }
    return best || any;
}
function isInside({ x0, x1, z0, z1 }: Box, x: number, z: number): boolean {
    return x > x0 && x < x1 && z > z0 && z < z1;
}
