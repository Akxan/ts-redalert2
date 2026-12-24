import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import type { VfxRandom } from "../core/VfxRandom";
/** Parts that are hidden or as thin as a wire are asked again so many times. */
const TRIES = 5;
/**
 * Finds any place on the skin of a model as it stands there now, with everything that has turned.
 * @param place In the world, @param out direction out of the surface
 * @returns False if there is nothing to see of it
 */
export function pickPlace(figure: Figure, random: VfxRandom, place: THREE.Vector3, out: THREE.Vector3): boolean {
    const { model, state, scale, turn, pose: { matrices } } = figure, { source: { attributes: { position, aPart, aNormal }, index } } = model;
    const [first, count] = model.range(model.def.states?.[state] ? state : "", "core");
    for (let i = 0; i < TRIES && count > 0; i++) {
        const vertex = index.array[first + Math.floor(random.next() * count)] * 4, at = aPart.array[vertex] * 12;
        const x = position.array[vertex] * POSITION_STEP, y = position.array[vertex + 1] * POSITION_STEP, z = position.array[vertex + 2] * POSITION_STEP;
        if (Math.abs(matrices[at]) + Math.abs(matrices[at + 1]) + Math.abs(matrices[at + 2]) < 0.001) {
            continue;
        }
        const nx = aNormal.array[vertex], ny = aNormal.array[vertex + 1], nz = aNormal.array[vertex + 2];
        const row = (r: number, a: number, b: number, c: number) => matrices[at + r * 4] * a + matrices[at + r * 4 + 1] * b + matrices[at + r * 4 + 2] * c;
        place.set(row(0, x, y, z) + matrices[at + 3], row(1, x, y, z) + matrices[at + 7], row(2, x, y, z) + matrices[at + 11]).multiplyScalar(scale).applyQuaternion(turn).add(figure.place as THREE.Vector3);
        out.set(row(0, nx, ny, nz), row(1, nx, ny, nz), row(2, nx, ny, nz)).applyQuaternion(turn).normalize();
        return true;
    }
    return false;
}
