import * as THREE from 'three';
import { BatchedMesh } from '@/engine/gfx/batch/BatchedMesh';
import { createSpriteGeometry } from '@/engine/gfx/SpriteUtils';
import { WorldScene } from '@/engine/renderable/WorldScene';
import { Coords } from '@/game/Coords';

const camera = WorldScene.createCamera({ width: 800, height: 600 });
camera.updateMatrixWorld();
/** World units of one pixel on the screen. */
export const PIXEL = Coords.ISO_WORLD_SCALE * Math.SQRT1_2;
export const PLACE = new THREE.Vector3(1000, 20, 400);
const AREA = { x: 8, y: 16, width: 8, height: 20 };
const TEXTURE_SIZE = 64;
/** A picture of 8 x 20 pixels, its feet are in the middle of the lower edge and stand on `PLACE`. */
export function createSprite(change: (elements: number[]) => void = () => { }): BatchedMesh {
    const texture = Object.assign(new THREE.Texture(), { image: { width: TEXTURE_SIZE, height: TEXTURE_SIZE } });
    const geometry = createSpriteGeometry({
        camera, texture, textureArea: AREA, offset: { x: -AREA.width / 2, y: -AREA.height }, align: { x: 1, y: -1 }, scale: Coords.ISO_WORLD_SCALE,
    });
    const mesh = new BatchedMesh(geometry, new THREE.MeshBasicMaterial({ map: texture }));
    mesh.matrixWorld.setPosition(PLACE);
    change(mesh.matrixWorld.elements);
    return mesh;
}
/** What the corners of a merged sprite show: pixels above its feet on the screen, and how far each is from the place that its part of the picture has. */
export function readCorners({ matrixWorld }: BatchedMesh, positions: ArrayLike<number>, uvs: ArrayLike<number>) {
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    return Array.from({ length: 8 }, (_, i) => {
        const corner = new THREE.Vector3().fromArray(positions, i * 3);
        const column = uvs[i * 2] * TEXTURE_SIZE - AREA.x - AREA.width / 2;
        const row = uvs[i * 2 + 1] * TEXTURE_SIZE - (TEXTURE_SIZE - AREA.y - AREA.height);
        const own = right.clone().multiplyScalar(column * PIXEL).addScaledVector(up, row * PIXEL).applyMatrix4(matrixWorld);
        return { height: corner.clone().sub(PLACE).dot(up) / PIXEL, error: corner.distanceTo(own) };
    });
}
