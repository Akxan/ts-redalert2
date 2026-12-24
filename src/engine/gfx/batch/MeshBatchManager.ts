import * as THREE from 'three';
import { BatchedMesh, BatchMode } from './BatchedMesh';
import type { MeshBatch } from './MeshBatch';
import { MeshInstancingBatch } from './MeshInstancingBatch';
import { MeshMergingBatch } from './MeshMergingBatch';
import { RenderableContainer } from '../RenderableContainer';
/** An unused batch is kept for about a minute, because units and effects of the same kind come back. */
const KEPT_UPDATES = 3600;
/** Meshes that can be drawn together. */
export interface BatchGroup {
    /** Missing after the group was given up. Meshes still know it then and have to look for a new one. */
    owner?: MeshBatchManager;
    readonly batchMode: BatchMode;
    readonly geometry: THREE.BufferGeometry;
    readonly vertices: number;
    readonly material: THREE.Material | THREE.Material[];
    readonly castShadow: boolean;
    readonly receiveShadow: boolean;
    readonly renderOrder: number;
    readonly clippingPlanesHash: string;
    readonly meshes: BatchedMesh[];
    count: number;
    readonly batches: MeshBatch[];
    unusedUpdates: number;
}
/** A part of the scene that already knows its batched meshes, like `EntityGroup`. */
interface BatchedMeshSource {
    batchedMeshes?: readonly BatchedMesh[];
    hasLooseCasters?: boolean;
}
export class MeshBatchManager extends RenderableContainer {
    /** True when shadows can look different after the last update. */
    haveCastersChanged = true;
    private renderableContainer: RenderableContainer;
    private groups = new Map<string, BatchGroup>();
    private viewFrustum?: THREE.Frustum;
    private shadowFrustum?: THREE.Frustum;
    /** @param spritesSortedAt See `MeshBatch.sortedAt`. */
    constructor(renderableContainer: RenderableContainer, private readonly spritesSortedAt?: THREE.Vector3) {
        super();
        this.renderableContainer = renderableContainer;
    }
    setCullingFrustums(view?: THREE.Frustum, shadow?: THREE.Frustum): void {
        this.viewFrustum = view;
        this.shadowFrustum = shadow;
    }
    create3DObject(): void {
        let container = this.get3DObject();
        if (!container) {
            container = new THREE.Object3D();
            container.name = "mesh_batch_manager";
            container.matrixAutoUpdate = false;
            this.set3DObject(container);
        }
        super.create3DObject();
    }
    updateMeshes(): void {
        const container = this.renderableContainer.get3DObject();
        if (!container) {
            return;
        }
        this.haveCastersChanged = false;
        for (const group of this.groups.values()) {
            group.count = 0;
        }
        this.collectMeshes(container);
        for (const [key, group] of this.groups) {
            this.updateGroup(key, group);
        }
    }
    private collectMeshes(object: THREE.Object3D): void {
        if (!object.visible || object === this.get3DObject()) {
            return;
        }
        const mesh = object as THREE.Mesh & { isBatchedMesh?: boolean };
        if (mesh.isBatchedMesh) {
            this.collectMesh(object as BatchedMesh);
        }
        else if (mesh.castShadow && mesh.isMesh) {
            this.haveCastersChanged = true;
        }
        const { batchedMeshes, hasLooseCasters } = object as BatchedMeshSource;
        if (batchedMeshes) {
            this.haveCastersChanged ||= !!hasLooseCasters;
            for (let i = 0; i < batchedMeshes.length; i++) {
                this.collectMesh(batchedMeshes[i]);
            }
            return;
        }
        const { children } = object;
        for (let i = 0; i < children.length; i++) {
            this.collectMeshes(children[i]);
        }
    }
    private collectMesh(mesh: BatchedMesh): void {
        if (this.isNeeded(mesh)) {
            const group = this.getGroup(mesh);
            group.meshes[group.count++] = mesh;
        }
    }
    /** Models outside the screen still matter when their shadow can fall into it. Sprites have no shadow of this kind. */
    private isNeeded(mesh: BatchedMesh): boolean {
        return mesh.batchMode !== BatchMode.Instancing || !mesh.frustumCulled ||
            !this.viewFrustum || this.viewFrustum.intersectsObject(mesh) ||
            mesh.castShadow && !!this.shadowFrustum?.intersectsObject(mesh);
    }
    private getGroup(mesh: BatchedMesh): BatchGroup {
        const known = mesh.batchGroup;
        if (known && this.isMember(mesh, known)) {
            return known;
        }
        const { batchMode, geometry, material, castShadow, receiveShadow, renderOrder, clippingPlanesHash } = mesh;
        const vertices = geometry.attributes.position.count;
        const key = [batchMode, batchMode === BatchMode.Instancing ? geometry.uuid : vertices,
            (Array.isArray(material) ? material[0] : material).uuid, castShadow, receiveShadow, renderOrder, clippingPlanesHash].join('_');
        let group = this.groups.get(key);
        if (!group) {
            group = {
                owner: this, batchMode, geometry, vertices, material, castShadow, receiveShadow, renderOrder, clippingPlanesHash,
                meshes: [], count: 0, batches: [], unusedUpdates: 0,
            };
            this.groups.set(key, group);
        }
        return mesh.batchGroup = group;
    }
    private isMember(mesh: BatchedMesh, group: BatchGroup): boolean {
        return group.owner === this && group.material === mesh.material && group.batchMode === mesh.batchMode &&
            (group.geometry === mesh.geometry ||
                mesh.batchMode === BatchMode.Merging && group.vertices === mesh.geometry.attributes.position.count) &&
            group.castShadow === mesh.castShadow && group.receiveShadow === mesh.receiveShadow &&
            group.renderOrder === mesh.renderOrder && group.clippingPlanesHash === mesh.clippingPlanesHash;
    }
    private updateGroup(key: string, group: BatchGroup): void {
        const { meshes, count, batches, castShadow } = group;
        meshes.length = count;
        const size = group.batchMode === BatchMode.Instancing ? 256 : 128;
        let used = 0;
        for (let start = 0; start < count; start += size) {
            const batch = batches[used++] ??= this.createBatch(group, size);
            if (batch.setMeshes(meshes, start, Math.min(size, count - start)) && castShadow) {
                this.haveCastersChanged = true;
            }
        }
        for (let i = used; i < batches.length; i++) {
            if (batches[i].hide() && castShadow) {
                this.haveCastersChanged = true;
            }
        }
        group.unusedUpdates = count ? 0 : group.unusedUpdates + 1;
        if (group.unusedUpdates > KEPT_UPDATES) {
            this.groups.delete(key);
            this.removeBatches(group);
        }
    }
    private createBatch({ batchMode, meshes, castShadow, receiveShadow, renderOrder }: BatchGroup, size: number): MeshBatch {
        const isInstancing = batchMode === BatchMode.Instancing;
        const batch = new (isInstancing ? MeshInstancingBatch : MeshMergingBatch)(size);
        batch.sortedAt = isInstancing ? undefined : this.spritesSortedAt;
        batch.castShadow = castShadow;
        batch.receiveShadow = receiveShadow;
        batch.renderOrder = renderOrder;
        batch.clippingPlanes = meshes[0].getClippingPlanes();
        this.add(batch);
        this.processRenderQueue();
        return batch;
    }
    private removeBatches(group: BatchGroup): void {
        group.owner = undefined;
        for (const batch of group.batches) {
            this.remove(batch);
            batch.dispose();
        }
    }
    dispose(): void {
        this.groups.forEach((group) => this.removeBatches(group));
        this.groups.clear();
    }
}
