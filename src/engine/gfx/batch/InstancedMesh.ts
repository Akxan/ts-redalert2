import * as THREE from 'three';
import type { BatchedMesh } from './BatchedMesh';
import { installInstancingShader } from './instancingShader';
import { SlotUploads } from './SlotUploads';
import type { OrderedMaterial } from '../drawOrder';
import { modelPlaceOf } from '../weathering/modelPlace';
/** Values of one instance: matrix, opacity, palette, extra light, dirt, wear. */
const STRIDE = 27;
/** Below every model: it is clean. The graphics card need not know what infinity is. */
const NO_DIRT = -1e6;
/** True for the world scene. Adding the offset then gives the same result as a multiplication. */
function isTranslation(m: number[]): boolean {
    return m[0] === 1 && m[5] === 1 && m[10] === 1 && !m[1] && !m[2] && !m[4] && !m[6] && !m[8] && !m[9];
}
export class InstancedMesh extends THREE.Mesh {
    declare geometry: THREE.InstancedBufferGeometry;
    declare material: OrderedMaterial;
    declare customDepthMaterial: THREE.Material;
    declare customDistanceMaterial: THREE.Material;
    private readonly values: Float32Array;
    private readonly uploads: SlotUploads;
    private readonly inverseWorldMatrix = new THREE.Matrix4();
    private readonly localInstanceMatrix = new THREE.Matrix4();
    constructor(source: THREE.BufferGeometry, material: THREE.Material, public readonly maxInstances: number) {
        const geometry = new THREE.InstancedBufferGeometry();
        // The model keeps its vertices, one copy is enough for all batches.
        geometry.setIndex(source.index);
        for (const [name, attribute] of Object.entries(source.attributes)) {
            geometry.setAttribute(name, attribute);
        }
        geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
        geometry.boundingSphere = source.boundingSphere;
        super(geometry);
        this.values = new Float32Array(STRIDE * maxInstances);
        const buffer = new THREE.InstancedInterleavedBuffer(this.values, STRIDE);
        this.uploads = new SlotUploads(buffer, STRIDE);
        for (let column = 0; column < 4; column++) {
            geometry.setAttribute('instanceMatrix' + column, new THREE.InterleavedBufferAttribute(buffer, 4, 4 * column));
        }
        geometry.setAttribute('instanceOpacity', new THREE.InterleavedBufferAttribute(buffer, 1, 16));
        geometry.setAttribute('instancePaletteOffset', new THREE.InterleavedBufferAttribute(buffer, 1, 17));
        geometry.setAttribute('instanceExtraLight', new THREE.InterleavedBufferAttribute(buffer, 3, 18));
        geometry.setAttribute('instanceDirt', new THREE.InterleavedBufferAttribute(buffer, 2, 21));
        geometry.setAttribute('instanceWear', new THREE.InterleavedBufferAttribute(buffer, 4, 23));
        geometry.instanceCount = 0;
        this.frustumCulled = false;
        this.matrixAutoUpdate = false;
        this.material = this.decorateMaterial(material.clone(), !!(material as any).palette);
        this.material.copyOf = material;
        Object.assign((this.material as any).uniforms ?? {}, modelPlaceOf(source));
        this.customDepthMaterial = this.decorateMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
        this.customDistanceMaterial = this.decorateMaterial(new THREE.MeshDistanceMaterial());
    }
    private decorateMaterial(material: THREE.Material, palette = false): THREE.Material {
        material.defines ??= {};
        material.defines.INSTANCE_TRANSFORM = '';
        material.defines.INSTANCE_OPACITY = '';
        installInstancingShader(material, palette);
        return material;
    }
    /** Takes over `count` meshes. Returns false when the picture stays the same. */
    updateFromMeshes(meshes: readonly BatchedMesh[], start: number, count: number): boolean {
        if (count > this.maxInstances) {
            throw new RangeError('Exceeded maximum number of instances');
        }
        // Source matrices are in world space; the batch can have a transformed parent.
        this.updateWorldMatrix(true, false);
        const { inverseWorldMatrix, localInstanceMatrix } = this;
        const inverse = inverseWorldMatrix.copy(this.matrixWorld).invert().elements;
        const onlyMoves = isTranslation(inverse), local = localInstanceMatrix.elements;
        for (let slot = 0; slot < count; slot++) {
            const mesh = meshes[start + slot];
            if (onlyMoves) {
                localInstanceMatrix.copy(mesh.matrixWorld);
                local[12] += inverse[12];
                local[13] += inverse[13];
                local[14] += inverse[14];
            }
            else {
                localInstanceMatrix.multiplyMatrices(inverseWorldMatrix, mesh.matrixWorld);
            }
            if (this.write(slot, local, mesh)) {
                this.uploads.touch(slot);
            }
        }
        const isResized = this.geometry.instanceCount !== count;
        this.geometry.instanceCount = count;
        return this.uploads.flush() || isResized;
    }
    private write(slot: number, matrix: number[], mesh: BatchedMesh): boolean {
        const { values } = this;
        const extraLight = mesh.getExtraLight();
        let at = slot * STRIDE;
        let isChanged = false;
        for (let i = 0; i < 16; i++, at++) {
            const value = Math.fround(matrix[i]);
            if (values[at] !== value) {
                values[at] = value;
                isChanged = true;
            }
        }
        const opacity = Math.fround(mesh.getOpacity()), palette = mesh.getPaletteIndex();
        const x = Math.fround(extraLight.x), y = Math.fround(extraLight.y), z = Math.fround(extraLight.z);
        const dirt = Math.fround(Math.max(NO_DIRT, mesh.dirt.x)), dampness = Math.fround(mesh.dirt.y);
        if (values[at] !== opacity || values[at + 1] !== palette ||
            values[at + 2] !== x || values[at + 3] !== y || values[at + 4] !== z ||
            values[at + 5] !== dirt || values[at + 6] !== dampness) {
            values[at] = opacity;
            values[at + 1] = palette;
            values[at + 2] = x;
            values[at + 3] = y;
            values[at + 4] = z;
            values[at + 5] = dirt;
            values[at + 6] = dampness;
            isChanged = true;
        }
        at += 7;
        const { x: age, y: snow, z: soot, w: pattern } = mesh.wear;
        if (values[at] !== Math.fround(age) || values[at + 1] !== Math.fround(snow) ||
            values[at + 2] !== Math.fround(soot) || values[at + 3] !== Math.fround(pattern)) {
            mesh.wear.toArray(values, at);
            isChanged = true;
        }
        return isChanged;
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
        this.customDepthMaterial.dispose();
        this.customDistanceMaterial.dispose();
    }
}
