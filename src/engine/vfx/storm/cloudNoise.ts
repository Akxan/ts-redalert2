import * as THREE from "three";
/** Edge of the block of noise in texels. It repeats without a seam. */
const SIZE = 32;
/** Slices of it that are worked out in one go, so that no picture comes late. */
const SLICES = 4;
/** Heaps along an edge, from the big ones to the small ones, and how much each kind counts: one list for each channel. */
const HEAPS = [[[3, 0.62], [7, 0.38]], [[5, 0.62], [11, 0.38]]] as const;
const NEXT = [-1, 0, 1];
interface Heaps {
    cells: number;
    share: number;
    /** The top of each heap in its cell, three numbers in 0..1. */
    tops: Float32Array;
}
let shared: THREE.Data3DTexture | undefined;
let grown = 0;
const data = new Uint8Array(SIZE ** 3 * 2);
let channels: Heaps[][] | undefined;
/** Works out a part of the block of noise for clouds: red = big heaps, green = small ones, with sharp valleys between them. @returns The block, as soon as all of it is there */
export function growCloudNoise(): THREE.Data3DTexture | undefined {
    if (shared) {
        return shared;
    }
    channels ??= HEAPS.map((list, channel) => list.map(([cells, share], i) => ({ cells, share, tops: Float32Array.from({ length: cells ** 3 * 3 }, (_, k) => hash(k, channel * 7 + i)) })));
    for (const end = Math.min(SIZE, grown + SLICES); grown < end; grown++) {
        channels.forEach((heaps, channel) => {
            for (let i = 0; i < SIZE * SIZE; i++) {
                const x = i % SIZE, y = Math.floor(i / SIZE);
                data[(grown * SIZE * SIZE + i) * 2 + channel] = Math.min(255, 255 * heaps.reduce((sum, { cells, share, tops }) => sum + share * rise(x, y, grown, cells, tops), 0));
            }
        });
    }
    if (grown < SIZE) {
        return undefined;
    }
    shared = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
    shared.format = THREE.RGFormat;
    shared.type = THREE.UnsignedByteType;
    shared.minFilter = shared.magFilter = THREE.LinearFilter;
    shared.wrapS = shared.wrapT = shared.wrapR = THREE.RepeatWrapping;
    shared.generateMipmaps = false;
    shared.unpackAlignment = 1;
    shared.needsUpdate = true;
    return shared;
}
function hash(index: number, salt: number): number {
    const value = Math.sin(index * 127.1 + salt * 311.7 + 0.3) * 43758.5453;
    return value - Math.floor(value);
}
/** How near a texel is to the top of the nearest heap, 1 = right there. */
function rise(x: number, y: number, z: number, cells: number, tops: Float32Array): number {
    const px = (x + 0.5) * cells / SIZE, py = (y + 0.5) * cells / SIZE, pz = (z + 0.5) * cells / SIZE, ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    let best = 1;
    for (const dz of NEXT) {
        for (const dy of NEXT) {
            for (const dx of NEXT) {
                const at = (((iz + dz + cells) % cells * cells + (iy + dy + cells) % cells) * cells + (ix + dx + cells) % cells) * 3;
                const wayX = ix + dx + tops[at] - px, wayY = iy + dy + tops[at + 1] - py, wayZ = iz + dz + tops[at + 2] - pz;
                best = Math.min(best, wayX * wayX + wayY * wayY + wayZ * wayZ);
            }
        }
    }
    return 1 - Math.sqrt(best);
}
