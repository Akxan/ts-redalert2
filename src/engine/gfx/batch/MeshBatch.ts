import * as THREE from 'three';
import type { BatchedMesh } from './BatchedMesh';
import { getDrawOrder } from '../drawOrder';
export interface CombinedMesh extends THREE.Mesh {
    material: THREE.Material;
    updateFromMeshes(meshes: readonly BatchedMesh[], start: number, count: number): boolean;
    dispose(): void;
}
/** Draws many meshes of the same kind at once. */
export abstract class MeshBatch {
    /** Translucent batches are sorted as if they were here, the latest kind closest to the camera. Otherwise their first content decides. */
    sortedAt?: THREE.Vector3;
    private target?: THREE.Object3D;
    private mesh?: CombinedMesh;
    private _castShadow = false;
    private _receiveShadow = false;
    private _clippingPlanes: THREE.Plane[] = [];
    private _renderOrder = 0;
    constructor(public readonly maxInstances: number) { }
    protected abstract createMesh(source: BatchedMesh): CombinedMesh;
    get castShadow(): boolean {
        return this._castShadow;
    }
    set castShadow(value: boolean) {
        this._castShadow = value;
        this.applySettings();
    }
    get receiveShadow(): boolean {
        return this._receiveShadow;
    }
    set receiveShadow(value: boolean) {
        this._receiveShadow = value;
        this.applySettings();
    }
    get clippingPlanes(): THREE.Plane[] {
        return this._clippingPlanes;
    }
    set clippingPlanes(value: THREE.Plane[]) {
        this._clippingPlanes = value;
        this.applySettings();
    }
    get renderOrder(): number {
        return this._renderOrder;
    }
    set renderOrder(value: number) {
        this._renderOrder = value;
        this.applySettings();
    }
    private applySettings(): void {
        const { mesh } = this;
        if (mesh) {
            mesh.castShadow = this._castShadow;
            mesh.receiveShadow = this._receiveShadow;
            mesh.renderOrder = this._renderOrder;
            for (const material of [mesh.material, mesh.customDepthMaterial, mesh.customDistanceMaterial]) {
                if (material) {
                    material.clippingPlanes = this._clippingPlanes;
                }
            }
        }
    }
    get3DObject(): THREE.Object3D | undefined {
        return this.target;
    }
    create3DObject(): void {
        if (!this.target) {
            this.target = new THREE.Object3D();
            this.target.matrixAutoUpdate = false;
            if (this.mesh) {
                this.target.add(this.mesh);
            }
        }
    }
    /** Shows a part of the list, or removes everything when that part is empty. Returns false when the picture stays the same. */
    setMeshes(meshes: readonly BatchedMesh[], start: number = 0, count: number = meshes.length): boolean {
        if (count > this.maxInstances) {
            throw new RangeError('Meshes array exceeds max number of instances');
        }
        if (!count) {
            const isChanged = !!this.mesh?.visible;
            this.dispose();
            return isChanged;
        }
        if (!this.mesh) {
            this.mesh = this.createMesh(meshes[start]);
            this.mesh.visible = false;
            this.applySettings();
            this.target?.add(this.mesh);
        }
        const isShown = !this.mesh.visible;
        if (isShown) {
            this.mesh.visible = true;
            this.mesh.geometry.boundingSphere = this.createSortingSphere(this.mesh.material);
        }
        return this.mesh.updateFromMeshes(meshes, start, count) || isShown;
    }
    /** Three.js takes the centre of this sphere for the place of a mesh. */
    private createSortingSphere(material: THREE.Material): THREE.Sphere | null {
        return this.sortedAt ? new THREE.Sphere(this.sortedAt.clone().addScalar(getDrawOrder(material) / 1000)) : null;
    }
    /** Keeps the mesh for the next time: making a new one takes longer than a frame on a slow machine. */
    hide(): boolean {
        const isChanged = !!this.mesh?.visible;
        if (this.mesh) {
            this.mesh.visible = false;
        }
        return isChanged;
    }
    update(): void { }
    dispose(): void {
        if (this.mesh) {
            this.target?.remove(this.mesh);
            this.mesh.dispose();
            this.mesh = undefined;
        }
    }
}
