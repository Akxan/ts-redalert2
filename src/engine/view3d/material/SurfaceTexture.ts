import * as THREE from 'three';
import { paintSurfaces, SURFACE_NAMES, TILE_SIZE } from './surfacePicture';
/** Things are mostly seen at a slant: with more samples along it their floors and roofs stay as crisp as their walls. */
const ANISOTROPY = 4;
let tiles: Uint8Array | undefined;
/** The tiles of all surfaces, one per layer. They are painted once and stay for the next match. */
export function createSurfaceTexture(): THREE.DataArrayTexture {
    tiles ??= paintSurfaces();
    const texture = new THREE.DataArrayTexture(tiles as Uint8Array<ArrayBuffer>, TILE_SIZE, TILE_SIZE, SURFACE_NAMES.length);
    texture.format = THREE.RGBAFormat;
    texture.type = THREE.UnsignedByteType;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    // From afar the levels fade into their mean, which is nothing at all.
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = ANISOTROPY;
    texture.needsUpdate = true;
    return texture;
}
