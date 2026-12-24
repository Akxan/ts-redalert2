import type { Figure } from '@/engine/view3d/model/Figure';
import type { ModelDef } from '@/engine/view3d/model/ModelPack';
import { POSITION_STEP } from '@/engine/view3d/model/ModelPack';
import type { PressMap } from './PressMap';
/** Grass gets no higher than this, in world units. What begins above it lets the grass live. */
const GRASS = 58;
/** Reads the triangles of a model at rest, in world units. */
function readTriangles({ model, place, scale }: Pick<Figure, 'model' | 'place' | 'scale'>, state: string,
    onTriangle: (x: readonly number[], y: readonly number[], z: readonly number[]) => void): void {
    const { def, source: { index, attributes } } = model, pivots = findPivots(def);
    const [first, count] = model.range(state, 'detail'), { array: position } = attributes.position, { array: part } = attributes.aPart;
    const x = [0, 0, 0], y = [0, 0, 0], z = [0, 0, 0];
    for (let i = first; i < first + count; i += 3) {
        for (let corner = 0; corner < 3; corner++) {
            const at = index.array[i + corner] * 4, pivot = part[at] * 3;
            x[corner] = (position[at] * POSITION_STEP + pivots[pivot]) * scale + place.x;
            y[corner] = (position[at + 1] * POSITION_STEP + pivots[pivot + 1]) * scale + place.y;
            z[corner] = (position[at + 2] * POSITION_STEP + pivots[pivot + 2]) * scale + place.z;
        }
        onTriangle(x, y, z);
    }
}
/** Marks everything of a model at rest that is so low that grass would grow into it. */
export function coverFootprint(press: Pick<PressMap, 'cover'>, figure: Pick<Figure, 'model' | 'place' | 'scale'>, state: string): void {
    readTriangles(figure, state, (x, y, z) => {
        if (Math.min(y[0], y[1], y[2]) < GRASS) {
            press.cover(x[0], z[0], x[1], z[1], x[2], z[2]);
        }
    });
}
/** Height at which somebody stands on a model at rest, undefined beside it. */
export function findTop(figure: Pick<Figure, 'model' | 'place' | 'scale'>, atX: number, atZ: number): number | undefined {
    let top: number | undefined;
    readTriangles(figure, '', (x, y, z) => {
        const size = (z[1] - z[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (z[0] - z[2]);
        const a = ((z[1] - z[2]) * (atX - x[2]) + (x[2] - x[1]) * (atZ - z[2])) / size;
        const b = ((z[2] - z[0]) * (atX - x[2]) + (x[0] - x[2]) * (atZ - z[2])) / size, c = 1 - a - b;
        if (a >= 0 && b >= 0 && c >= 0) {
            top = Math.max(top ?? -Infinity, a * y[0] + b * y[1] + c * y[2]);
        }
    });
    return top;
}
/** Pivots of all parts relative to the origin of the model, everything at rest. */
function findPivots({ parts }: ModelDef): Float32Array {
    const pivots = new Float32Array(parts.length * 3);
    parts.forEach(({ parent, pivot }, i) => {
        for (let axis = 0; axis < 3; axis++) {
            pivots[i * 3 + axis] = pivot[axis] + (parent < 0 ? 0 : pivots[parent * 3 + axis]);
        }
    });
    return pivots;
}
