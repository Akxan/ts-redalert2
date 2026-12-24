import { Coords } from '@/game/Coords';
import type { Wear } from '@/engine/gfx/weathering/weathering';
import { getPictureRotation } from '@/engine/gfx/facing';
import * as THREE from 'three';
export abstract class VxlBuilder {
    protected camera: THREE.Object3D;
    protected object?: THREE.Object3D;
    protected sections?: Map<string, THREE.Mesh>;
    protected localBoundingBox?: THREE.Box3;
    constructor(camera: THREE.Object3D) {
        this.camera = camera;
    }
    build(): THREE.Object3D {
        if (this.object) {
            return this.object;
        }
        const rootObject = this.object = new THREE.Object3D();
        const scale = Math.cos(getPictureRotation(this.camera).y) * Coords.ISO_WORLD_SCALE;
        rootObject.scale.set(scale, scale, scale);
        const rotationContainer = new THREE.Object3D();
        rotationContainer.rotation.x = -Math.PI / 2;
        rotationContainer.rotation.z = +Math.PI / 2;
        rotationContainer.matrixAutoUpdate = false;
        rotationContainer.updateMatrix();
        rootObject.add(rotationContainer);
        const meshes = this.sections = this.createVxlMeshes();
        meshes.forEach((mesh) => {
            mesh.matrixAutoUpdate = false;
            rotationContainer.add(mesh);
            if (!this.localBoundingBox) {
                const box = this.boxOf(mesh);
                if (box) {
                    this.localBoundingBox = new THREE.Box3(box.min.clone().multiplyScalar(scale), box.max.clone().multiplyScalar(scale));
                    const tempMinX = this.localBoundingBox.min.x;
                    this.localBoundingBox.min.x = this.localBoundingBox.min.y;
                    this.localBoundingBox.min.y = tempMinX;
                    const tempMaxX = this.localBoundingBox.max.x;
                    this.localBoundingBox.max.x = this.localBoundingBox.max.y;
                    this.localBoundingBox.max.y = tempMaxX;
                }
            }
        });
        rootObject.matrixAutoUpdate = false;
        rootObject.updateMatrix();
        return rootObject;
    }
    getSection(sectionName: string): THREE.Mesh | undefined {
        if (!this.sections) {
            throw new Error("Vxl object must be built first");
        }
        return this.sections.get(sectionName);
    }
    getLocalBoundingBox(): THREE.Box3 | undefined {
        return this.localBoundingBox;
    }
    /** The box around a section, in its own space. */
    protected boxOf({ geometry }: THREE.Mesh): THREE.Box3 | null {
        if (!geometry.boundingBox) {
            geometry.computeBoundingBox();
        }
        return geometry.boundingBox;
    }
    /**
     * Rust, snow and soot, for builders that draw them. To be called after `build`.
     * @param hasEngine The rear deck is warm and stays free of snow.
     */
    setWear(_wear: Wear, _hasEngine: boolean = false): void { }
    abstract createVxlMeshes(): Map<string, THREE.Mesh>;
}
