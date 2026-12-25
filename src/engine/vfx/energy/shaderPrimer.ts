import { setLate } from "@/engine/gfx/rehearsal/cues";
import * as THREE from "three";
/**
 * Draws nothing with a material, once. That compiles its shader, which can take a tenth of a second:
 * better in the first minute of a match than with the first shot.
 */
export function createPrimer(material: THREE.Material): THREE.Mesh {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex([0, 0, 0]);
    geometry.instanceCount = 0;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.raycast = () => { };
    setLate(mesh, true);
    mesh.onAfterRender = () => {
        mesh.visible = false;
    };
    return mesh;
}
