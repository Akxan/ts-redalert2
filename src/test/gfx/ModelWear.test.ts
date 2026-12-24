import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { Section } from '@/data/vxl/Section';
import type { Voxel } from '@/data/vxl/Voxel';
import { BatchedMesh } from '@/engine/gfx/batch/BatchedMesh';
import { InstancedMesh } from '@/engine/gfx/batch/InstancedMesh';
import { PalettePhongMaterial } from '@/engine/gfx/material/PalettePhongMaterial';
import { ModelMapPainter, modelMapSize } from '@/engine/gfx/weathering/ModelMap';
import { modelPlaceOf, placeModel } from '@/engine/gfx/weathering/modelPlace';
import { readPalette, SurfaceKind } from '@/engine/gfx/weathering/SurfaceKind';
import { weathering } from '@/engine/gfx/weathering/weathering';
import { VxlBatchedBuilder } from '@/engine/renderable/builder/VxlBatchedBuilder';
import { createPalette, INK } from './weatheringFixture';

const LENGTH = 40, WIDTH = 24, HEIGHT = 12;
type Paint = (x: number, y: number, z: number) => number;
/** A hollow box. The normals point straight away from its sides, those of the edges too. */
function boxModel(paint: Paint = () => INK.team, isFilled: (x: number, y: number, z: number) => boolean = () => true): Section {
    const section = new Section();
    Object.assign(section, { name: 'BODY', normalsMode: 4, sizeX: LENGTH, sizeY: WIDTH, sizeZ: HEIGHT });
    section.minBounds.set(-LENGTH / 2, -WIDTH / 2, 0);
    section.maxBounds.set(LENGTH / 2, WIDTH / 2, HEIGHT);
    const normals = section.getNormals();
    const nearest = (x: number, y: number, z: number) => {
        const wanted = new THREE.Vector3(x, y, z);
        return normals.reduce((best, normal, i) => (normal.dot(wanted) > normals[best].dot(wanted) ? i : best), 0);
    };
    const up = nearest(0, 0, 1), left = nearest(0, 1, 0), right = nearest(0, -1, 0), front = nearest(1, 0, 0), rear = nearest(-1, 0, 0);
    const voxels: Voxel[] = [];
    for (let x = 0; x < LENGTH; x++) {
        for (let y = 0; y < WIDTH; y++) {
            for (let z = 0; z < HEIGHT; z++) {
                const normalIndex = z === HEIGHT - 1 ? up : y === WIDTH - 1 ? left : y === 0 ? right : x === LENGTH - 1 ? front : x === 0 ? rear : undefined;
                if (normalIndex !== undefined && isFilled(x, y, z)) {
                    voxels.push({ x, y, z, colorIndex: paint(x, y, z), normalIndex });
                }
            }
        }
    }
    section.spans = [{ voxels, startIndex: 0, endIndex: 0 }];
    return section;
}
function paintMap(section: Section, hasEngine = false) {
    const { width, height } = modelMapSize(section), target = new Uint8Array(width * height * 4);
    for (const _ of new ModelMapPainter().paint(section, readPalette(createPalette()), hasEngine, target, width, 0, 0)) {
        // Everything at once.
    }
    const at = (x: number, row: number) => {
        const [wear, snow, kind, shape] = target.subarray((row * width + x) * 4);
        return { wear, snow, kind: kind >> 5, run: kind & 31, up: shape >> 4, foot: shape & 15 };
    };
    return {
        top: (x: number, y: number) => at(x, y),
        left: (x: number, z: number) => at(x, WIDTH + z),
        front: (y: number, z: number) => at(y, WIDTH + 2 * HEIGHT + z),
    };
}
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const row = (from: number, to: number, read: (i: number) => number) => Array.from({ length: to - from }, (_, i) => read(from + i));

describe('Wear map of a model', () => {
    test('snow lies on the deck and over its upper edge, not further down', () => {
        const { top, left, front } = paintMap(boxModel());
        expect(Math.min(...row(0, LENGTH, (x) => top(x, 12).snow))).toBeGreaterThan(90);
        expect(average(row(2, 38, (x) => left(x, HEIGHT - 2).snow))).toBeGreaterThan(20);
        expect(average(row(2, 38, (x) => left(x, HEIGHT - 2).snow))).toBeLessThan(110);
        for (let z = 0; z < HEIGHT - 3; z++) {
            expect(left(20, z).snow).toBe(0);
            expect(front(12, z).snow).toBe(0);
        }
    });
    test('the deck above the engine stays free', () => {
        const cold = paintMap(boxModel()), warm = paintMap(boxModel(), true);
        expect(cold.top(4, 12).snow).toBeGreaterThan(0);
        expect(warm.top(4, 12).snow).toBe(0);
        expect(warm.top(30, 12).snow).toBe(cold.top(30, 12).snow);
        expect(warm.top(4, 1).snow).toBeGreaterThan(0);
    });
    test('grooves and the steps of a steep slope hold no snow', () => {
        const grooved = paintMap(boxModel(undefined, (_x, y, z) => y !== WIDTH - 1 || z % 3 !== 1));
        for (let z = 0; z < HEIGHT - 3; z++) {
            expect(grooved.left(20, z).snow).toBe(0);
        }
    });
    test('edges rust before even plates', () => {
        const { top } = paintMap(boxModel());
        const edge = average(row(1, LENGTH - 1, (x) => top(x, 0).wear)), middle = average(row(1, LENGTH - 1, (x) => top(x, 12).wear));
        expect(edge).toBeGreaterThan(middle + 40);
    });
    test('streaks run down from the ledge', () => {
        const { left } = paintMap(boxModel());
        expect(average(row(2, 38, (x) => left(x, HEIGHT - 3).wear))).toBeGreaterThan(average(row(2, 38, (x) => left(x, 3).wear)) + 20);
        expect(left(20, 4).run - left(20, 6).run).toBe(2);
        expect(left(20, 4).foot).toBe(4);
    });
    test('glass and lamps never rust, sand colour is paint as well', () => {
        const { left } = paintMap(boxModel((x) => (x < 10 ? INK.glass : x < 20 ? INK.lamp : x < 30 ? INK.stone : INK.light)));
        expect([left(4, 6).wear, left(14, 6).wear]).toEqual([0, 0]);
        expect([left(4, 6), left(14, 6), left(25, 6), left(35, 6)].map(({ kind }) => kind)).toEqual([SurfaceKind.Glass, SurfaceKind.None, SurfaceKind.Paint, SurfaceKind.Metal]);
        expect(left(25, 6).wear).toBeGreaterThan(0);
    });
});

describe('Drawing models', () => {
    const palette = createPalette();
    const batchOf = (geometry: THREE.BufferGeometry, ...meshes: BatchedMesh[]) => {
        const batch = new InstancedMesh(geometry, new PalettePhongMaterial({ paletteCount: 1 }), meshes.length);
        const instanceWear = batch.geometry.attributes.instanceWear as THREE.InterleavedBufferAttribute;
        const update = () => {
            const isChanged = batch.updateFromMeshes(meshes, 0, meshes.length);
            instanceWear.data.onUploadCallback();
            return isChanged;
        };
        return { uniforms: (batch.material as unknown as PalettePhongMaterial).uniforms, instanceWear, update };
    };
    test('every instance has its own state, and is sent again only when that changes', () => {
        const geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial();
        const meshes = [new THREE.Vector4(1, 2, 0.5, 7), new THREE.Vector4(-20, 0, 0, 30.25)].map((wear) => Object.assign(new BatchedMesh(geometry, material), { wear }));
        const { instanceWear, update } = batchOf(geometry, ...meshes);
        expect(update()).toBe(true);
        expect([0, 1].map((slot) => new THREE.Vector4().fromBufferAttribute(instanceWear as unknown as THREE.BufferAttribute, slot).toArray())).toEqual([[1, 2, 0.5, 7], [-20, 0, 0, 30.25]]);
        expect(update()).toBe(false);
        meshes[1].wear.y = 0.4;
        expect(update()).toBe(true);
        expect(instanceWear.getY(1)).toBeCloseTo(0.4);
    });
    test('a batch finds a map that comes later, and all batches share the state of the weather', () => {
        const geometry = new THREE.BoxGeometry(), section = boxModel();
        const { uniforms } = batchOf(geometry, new BatchedMesh(geometry, new THREE.MeshBasicMaterial()));
        expect(uniforms.wearModelPlace.value.x).toBeLessThan(0);
        placeModel(geometry, section, palette, false);
        expect(uniforms.wearModelPlace.value.x).toBeGreaterThanOrEqual(0);
        expect(uniforms.wearModelPlace.value.toArray().slice(2)).toEqual([WIDTH, HEIGHT]);
        expect(uniforms.wearModelOrigin.value).toEqual(section.minBounds);
        expect(uniforms.wearClock).toBe(weathering.clock);
        expect(uniforms.wearMap).toBe(weathering.atlas.texture);
        weathering.atlas.clear();
    });
    test('a builder hands the state of a vehicle to all of its parts', () => {
        const section = boxModel(), geometry = new THREE.BoxGeometry(), wear = new THREE.Vector4(3, 0, 0, 5);
        const mesh = new BatchedMesh(geometry, new THREE.MeshBasicMaterial());
        class Builder extends VxlBatchedBuilder {
            createVxlMeshes() {
                return new Map([[section.name, mesh]]);
            }
        }
        const builder = new Builder({ sections: [section] } as any, undefined, [], palette, undefined, { rotation: { y: 0 }, userData: {} });
        builder.setWear(wear);
        expect(mesh.wear).not.toBe(wear);
        builder.build();
        builder.setWear(wear);
        expect(mesh.wear).toBe(wear);
        expect(modelPlaceOf(geometry).wearModelPlace.value.x).toBeGreaterThanOrEqual(0);
        weathering.atlas.clear();
    });
});
