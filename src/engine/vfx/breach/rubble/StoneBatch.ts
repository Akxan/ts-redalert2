import * as THREE from 'three';
import { createSolidMesh, skipMeasuring, type SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import type { StoneShape } from './stoneShapes';
/** Numbers of one stone for the graphics card, see `STONE_VERTEX_SHADER`. */
export const STONE_FLOATS = 16;
const FIELDS = ['aPlace', 'aTurn', 'aLook', 'aMore'];
const FIRST_ROOM = 16;
/** All visible stones of one shape: a single draw call. */
export class StoneBatch {
    readonly mesh: THREE.Mesh;
    count = 0;
    values = new Float32Array(0);
    private readonly shared: Record<string, THREE.BufferAttribute>;
    private buffer!: THREE.InstancedInterleavedBuffer;
    constructor({ positions, normals, faces }: StoneShape, material: SolidMaterial) {
        this.shared = {
            position: new THREE.BufferAttribute(positions, 3), normal: new THREE.BufferAttribute(normals, 3), aFace: new THREE.BufferAttribute(faces, 2),
        };
        this.mesh = createSolidMesh(new THREE.BufferGeometry(), material);
        this.mesh.visible = false;
        this.reserve(FIRST_ROOM);
    }
    begin(): void {
        this.count = 0;
    }
    /** Room for one more stone. @returns Where its numbers begin in `values` */
    add(): number {
        if ((this.count + 1) * STONE_FLOATS > this.values.length) {
            this.reserve(this.count * 2);
        }
        return this.count++ * STONE_FLOATS;
    }
    /** Hands over everything that has been added. */
    end(): void {
        const { mesh, count, buffer } = this;
        if (count) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * STONE_FLOATS);
            buffer.needsUpdate = true;
        }
        (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = count;
        mesh.visible = count > 0;
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        this.mesh.removeFromParent();
    }
    private reserve(room: number): void {
        const values = new Float32Array(room * STONE_FLOATS);
        values.set(this.values);
        this.values = values;
        this.buffer = new THREE.InstancedInterleavedBuffer(values, STONE_FLOATS, 1);
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        const geometry = skipMeasuring(new THREE.InstancedBufferGeometry()), old = this.mesh.geometry;
        for (const [name, attribute] of Object.entries(this.shared)) {
            geometry.setAttribute(name, attribute);
            // The shape goes on living in the new geometry.
            old.deleteAttribute(name);
        }
        FIELDS.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
        geometry.instanceCount = this.count;
        old.dispose();
        this.mesh.geometry = geometry;
    }
}
