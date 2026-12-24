import type * as THREE from 'three';
import type { BatchedMesh } from './BatchedMesh';
/** The lower corners of the two halves of a sprite. Each comes two places after the one above it. */
const LOWER_CORNERS = [2, 3, 6, 7];
/**
 * Hides an upright sprite up to its `hiddenHeight`: the lower corners move up along the picture.
 * @param positions Corners of merged sprites in world space
 * @param uvs Their places in the texture
 * @param first Number of the first corner of this sprite
 */
export function cutSprite({ geometry, matrixWorld: { elements }, hiddenHeight }: BatchedMesh, positions: THREE.TypedArray, uvs: THREE.TypedArray, first: number): void {
    // As long as nothing bends it, the way from its lower to its upper edge is the way up on the screen.
    const source = geometry.attributes.position.array;
    const upX = source[0] - source[6], upY = source[1] - source[7], upZ = source[2] - source[8];
    const size = Math.sqrt(upX * upX + upY * upY + upZ * upZ) || 1;
    const getHeight = (at: number) => ((positions[at] - elements[12]) * upX + (positions[at + 1] - elements[13]) * upY + (positions[at + 2] - elements[14]) * upZ) / size;
    for (const corner of LOWER_CORNERS) {
        const at = (first + corner) * 3, height = getHeight(at);
        const share = Math.min(1, Math.max(0, (hiddenHeight - height) / (getHeight(at - 6) - height)));
        for (let i = at; i < at + 3; i++) {
            positions[i] += (positions[i - 6] - positions[i]) * share;
        }
        for (let i = (first + corner) * 2; i < (first + corner) * 2 + 2; i++) {
            uvs[i] += (uvs[i - 4] - uvs[i]) * share;
        }
    }
}
