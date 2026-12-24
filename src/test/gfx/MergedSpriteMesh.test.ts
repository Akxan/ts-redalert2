import { expect, test } from "bun:test";
import * as THREE from "three";
import type { BatchedMesh } from "@/engine/gfx/batch/BatchedMesh";
import { MergedSpriteMesh } from "@/engine/gfx/batch/MergedSpriteMesh";
import { facing } from "@/engine/gfx/facing";
import { createSprite, PIXEL, PLACE, readCorners } from "./spriteFixture";

function createPicture(change: (elements: number[]) => void): BatchedMesh {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(40, 100).rotateY(Math.PI / 4), new THREE.MeshBasicMaterial());
    mesh.matrixWorld.setPosition(PLACE);
    change(mesh.matrixWorld.elements);
    return mesh as unknown as BatchedMesh;
}
function merge(meshes: BatchedMesh[], merged = new MergedSpriteMesh(meshes[0].geometry, meshes[0].material as THREE.Material, 4)) {
    const isChanged = merged.updateFromMeshes(meshes, 0, meshes.length);
    // As if the renderer had shown it.
    Object.values(merged.geometry.attributes).forEach((attribute) => (attribute as THREE.BufferAttribute).onUploadCallback());
    const { array } = merged.geometry.getAttribute("position");
    /** Whether the points of a picture are where its matrix takes them. */
    const isInPlace = (index: number, matrix = meshes[index].matrixWorld) => {
        const { array: source, count } = meshes[index].geometry.getAttribute("position");
        const point = new THREE.Vector3();
        return Array.from({ length: count }, (_, i) => point.fromArray(source, i * 3).applyMatrix4(matrix)
            .distanceTo(new THREE.Vector3().fromArray(array, (index * count + i) * 3))).every((distance) => distance < 1e-3);
    };
    return { merged, isChanged, isInPlace };
}

test("a merged picture leans, ducks and lies along a slope like the single one", () => {
    const pictures = [
        createPicture(() => { }),
        createPicture((elements) => { [elements[4], elements[5], elements[6]] = [0.3, 0.8, -0.2]; }),
        createPicture((elements) => { [elements[1], elements[9]] = [0.6, -0.6]; }),
    ];
    const { merged, isInPlace } = merge(pictures);
    expect(pictures.map((_, index) => isInPlace(index))).toEqual([true, true, true]);
    expect(merge(pictures, merged).isChanged).toBe(false);
    pictures[2].matrixWorld.elements[1] = 0.48;
    const next = merge(pictures, merged);
    expect(next.isChanged).toBe(true);
    expect(next.isInPlace(2)).toBe(true);
});

test("a picture that is turned or stretched stays upright", () => {
    const turned = createPicture(() => { });
    turned.matrixWorld.makeRotationY(0.4).setPosition(PLACE);
    expect(merge([turned]).isInPlace(0, new THREE.Matrix4().setPosition(PLACE))).toBe(true);
});

test("a picture faces the viewer who has walked around it", () => {
    const [free, attached, flat] = [createPicture(() => { }), createPicture(() => { }), createPicture(() => { })];
    const { merged } = merge([free, attached, flat]);
    facing.setFromEuler(new THREE.Euler(-0.2, 1.1, 0));
    try {
        const turned = new THREE.Matrix4().makeRotationFromQuaternion(facing).setPosition(PLACE);
        free.matrixWorld.copy(turned);
        attached.matrixWorld.makeRotationY(-2).setPosition(PLACE);
        const { isChanged, isInPlace } = merge([free, attached, flat], merged);
        expect(isChanged).toBe(true);
        expect([isInPlace(0), isInPlace(1, turned), isInPlace(2)]).toEqual([true, true, true]);
    }
    finally {
        facing.identity();
    }
});

test("water hides a picture up to a level line, whatever way it is bent", () => {
    const pictures = [
        createSprite(),
        createSprite((elements) => { [elements[4], elements[5], elements[6]] = [0.3, 0.8, -0.2]; }),
        createSprite((elements) => { [elements[1], elements[9]] = [0.4, -0.4]; }),
    ];
    const { merged } = merge(pictures);
    const read = (index: number) => {
        const [positions, uvs] = ["position", "uv"].map((name) => merged.geometry.getAttribute(name).array);
        return readCorners(pictures[index], positions.slice(index * 24), uvs.slice(index * 16));
    };
    const getLowest = (index: number) => read(index).filter((_, i) => i % 4 > 1).map(({ height }) => Math.round(height * 100) / 100 + 0);
    const whole = pictures.map((_, index) => getLowest(index));
    expect(whole[0]).toEqual([0, 0, 0, 0]);
    pictures.forEach((picture) => { picture.hiddenHeight = 9 * PIXEL; });
    expect(merge(pictures, merged).isChanged).toBe(true);
    pictures.forEach((_, index) => {
        expect(getLowest(index)).toEqual([9, 9, 9, 9]);
        expect(Math.max(...read(index).map(({ error }) => error))).toBeLessThan(0.01);
    });
    expect(merge(pictures, merged).isChanged).toBe(false);
    pictures[1].matrixWorld.elements[4] = 0;
    pictures.forEach((picture) => { picture.matrixWorld.elements[13] += PIXEL; });
    merge(pictures, merged);
    expect(read(1).every(({ error }) => error < 0.01)).toBe(true);
    pictures.forEach((picture) => {
        picture.matrixWorld.elements[13] -= PIXEL;
        picture.hiddenHeight = 0;
    });
    pictures[1].matrixWorld.elements[4] = 0.3;
    merge(pictures, merged);
    expect(pictures.map((_, index) => getLowest(index))).toEqual(whole);
    expect(read(0).every(({ error }) => error < 0.01)).toBe(true);
});

test("nothing is left of a picture that is below the water", () => {
    const picture = createSprite();
    picture.hiddenHeight = 30 * PIXEL;
    const { merged } = merge([picture]);
    const heights = readCorners(picture, merged.geometry.getAttribute("position").array, merged.geometry.getAttribute("uv").array).map(({ height }) => height);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1e-3);
});
