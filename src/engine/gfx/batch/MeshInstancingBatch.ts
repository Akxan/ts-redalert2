import type { BatchedMesh } from './BatchedMesh';
import { InstancedMesh } from './InstancedMesh';
import { MeshBatch } from './MeshBatch';
/** For models: one geometry, drawn once per instance. */
export class MeshInstancingBatch extends MeshBatch {
    protected createMesh({ geometry, material }: BatchedMesh): InstancedMesh {
        return new InstancedMesh(geometry, Array.isArray(material) ? material[0] : material, this.maxInstances);
    }
}
