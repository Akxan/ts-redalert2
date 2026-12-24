import * as THREE from "three";
import type { Section } from "@/data/vxl/Section";
const boxes = new WeakMap<Section, THREE.Box3>();
/** The box around the model of a section, found without building the model. It is the same down to the last digit. */
export function measureVoxels(section: Section): THREE.Box3 {
    let box = boxes.get(section);
    if (!box) {
        boxes.set(section, box = measure(section));
    }
    return box;
}
function measure({ spans, sizeX, sizeY, sizeZ, minBounds, scaleX, scaleY, scaleZ }: Section): THREE.Box3 {
    let left = Infinity, front = Infinity, bottom = Infinity, right = -Infinity, back = -Infinity, top = -Infinity;
    for (const { voxels } of spans) {
        for (const { x, y, z, colorIndex, normalIndex } of voxels ?? []) {
            if (normalIndex! + 256 * colorIndex && x < sizeX && y < sizeY && z < sizeZ) {
                left = Math.min(left, x);
                right = Math.max(right, x + 1);
                front = Math.min(front, y);
                back = Math.max(back, y + 1);
                bottom = Math.min(bottom, z);
                top = Math.max(top, z + 1);
            }
        }
    }
    const box = new THREE.Box3();
    if (left < right) {
        // The model keeps its corners as 32 bit numbers.
        const place = (origin: number, voxel: number, scale: number) => Math.fround(origin + voxel * scale);
        box.min.set(place(minBounds.x, left, scaleX), place(minBounds.y, front, scaleY), place(minBounds.z, bottom, scaleZ));
        box.max.set(place(minBounds.x, right, scaleX), place(minBounds.y, back, scaleY), place(minBounds.z, top, scaleZ));
    }
    return box;
}
