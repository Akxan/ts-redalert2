import type { BatchedMesh } from './BatchedMesh';
import { MergedSpriteMesh } from './MergedSpriteMesh';
import { MeshBatch } from './MeshBatch';
/** For sprites: every picture has its own geometry, copied into a common one. */
export class MeshMergingBatch extends MeshBatch {
    protected createMesh({ geometry, material }: BatchedMesh): MergedSpriteMesh {
        return new MergedSpriteMesh(geometry, Array.isArray(material) ? material[0] : material, this.maxInstances);
    }
}
