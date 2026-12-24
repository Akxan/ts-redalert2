import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
/** Middle of a model in the world. The origin of a building is its corner, that of a unit below its middle. */
export function middleOf({ model: { def: { bounds: [x0, y0, z0, x1, y1, z1] } }, scale, turn, place }: Figure, target: THREE.Vector3): THREE.Vector3 {
    return target.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).multiplyScalar(scale).applyQuaternion(turn).add(place as THREE.Vector3);
}
/** In world units. */
interface Size {
    scale: number;
    /** Half of the larger one of its length and its width, half of the mean of both, and half of its height. */
    side: number;
    girth: number;
    height: number;
}
const sizes = new WeakMap<Figure["model"], Size>();
export function halfOf({ model, scale }: Figure): Readonly<Size> {
    let size = sizes.get(model);
    if (size?.scale !== scale) {
        const [x0, y0, z0, x1, y1, z1] = model.def.bounds, length = (x1 - x0) / 2 * scale, width = (z1 - z0) / 2 * scale;
        sizes.set(model, (size = { scale, side: Math.max(length, width), girth: (length + width) / 2, height: (y1 - y0) / 2 * scale }));
    }
    return size!;
}
