import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import { FigureBatch } from '@/engine/view3d/model/FigureBatch';
import type { Figure } from '@/engine/view3d/model/Figure';
import type { LoadedPack } from '@/engine/view3d/model/ModelLibrary';
/** Counts how often somebody reads its vertices. */
class WatchedAttribute extends THREE.BufferAttribute {
    reads = 0;
    override getX(index: number): number {
        this.reads++;
        return super.getX(index);
    }
}
function createSource(): { source: LoadedPack; position: WatchedAttribute } {
    const position = new WatchedAttribute(new Int16Array(400), 4);
    return {
        position, source: {
            pack: { name: 'test', index: undefined as never }, picture: new THREE.DataTexture(),
            index: new THREE.BufferAttribute(new Uint32Array([0, 1, 2]), 1), attributes: { position },
        },
    };
}
const createFigure = (): Figure => ({
    place: new THREE.Vector3(), turn: new THREE.Quaternion(), scale: 1, state: '', team: 0, id: 1, rust: 0, soot: 0, mud: 0, snow: 0, ice: 0, wet: 0, dust: 0,
    flash: 0, built: 1, heat: 0, eaten: 0, opacity: 1, hasPower: true,
}) as unknown as Figure;
describe('A batch of figures', () => {
    test('is not measured vertex by vertex, neither when it is new nor when it grows', () => {
        const { source, position } = createSource();
        const batch = new FigureBatch(source, [0, 3], new SolidMaterial({ vertex: '', fragment: '', uniforms: {} }));
        const isMeasured = () => {
            // The same question three.js asks before it sorts.
            const { geometry } = batch.mesh;
            if (geometry.boundingSphere === null) {
                geometry.computeBoundingSphere();
            }
            return position.reads > 0;
        };
        expect(isMeasured()).toBe(false);
        const first = batch.mesh.geometry;
        batch.begin();
        for (let i = 0; i < 40; i++) {
            batch.push(createFigure(), 0);
        }
        batch.end();
        expect(batch.mesh.geometry).not.toBe(first);
        expect((batch.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(40);
        expect(isMeasured()).toBe(false);
        expect(batch.mesh.frustumCulled).toBe(false);
        batch.dispose();
    });
});
