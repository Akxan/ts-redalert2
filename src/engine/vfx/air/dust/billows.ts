import * as THREE from "three";
/** Texels per side of the cube, and heaps per side of the two sizes that lie on top of each other. */
const SIZE = 48;
const HEAPS = [4, 8] as const;
const SHARES = [0.66, 0.34] as const;
/** Lumps per side of the even noise in the second channel. */
const LUMPS = 6;
/** Numbers of its own, the same in every match. */
function createRandom(seed: number): () => number {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
/** Adds round heaps, one in every cell, 1 in their middle and 0 in the creases between them. Repeats itself after `cells`. */
function heap(target: Float32Array, cells: number, share: number, random: () => number): void {
    const tops = new Float32Array(cells ** 3 * 3).map(() => 0.1 + 0.8 * random()), step = cells / SIZE;
    let at = 0;
    for (let z = 0; z < SIZE; z++) {
        for (let y = 0; y < SIZE; y++) {
            for (let x = 0; x < SIZE; x++, at++) {
                const px = x * step, py = y * step, pz = z * step, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
                let nearest = 9;
                for (let k = cz - 1; k <= cz + 1; k++) {
                    for (let j = cy - 1; j <= cy + 1; j++) {
                        const row = (((j + cells) % cells) + ((k + cells) % cells) * cells) * cells;
                        for (let i = cx - 1; i <= cx + 1; i++) {
                            const top = (((i + cells) % cells) + row) * 3;
                            const dx = i + tops[top] - px, dy = j + tops[top + 1] - py, dz = k + tops[top + 2] - pz;
                            nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz);
                        }
                    }
                }
                target[at] += share * Math.max(0, 1 - nearest * 1.05);
            }
        }
    }
}
/** Even noise without heaps, 0 to 1. */
function lump(target: Float32Array, random: () => number): void {
    const values = new Float32Array(LUMPS ** 3).map(random), step = LUMPS / SIZE;
    const value = (x: number, y: number, z: number): number => values[(x % LUMPS) + ((y % LUMPS) + (z % LUMPS) * LUMPS) * LUMPS];
    const ease = (f: number): number => f * f * (3 - 2 * f), mix = (a: number, b: number, f: number): number => a + (b - a) * f;
    let at = 0;
    for (let z = 0; z < SIZE; z++) {
        for (let y = 0; y < SIZE; y++) {
            for (let x = 0; x < SIZE; x++, at++) {
                const cx = Math.floor(x * step), cy = Math.floor(y * step), cz = Math.floor(z * step);
                const fx = ease(x * step - cx), fy = ease(y * step - cy), fz = ease(z * step - cz);
                const plane = (k: number): number => mix(mix(value(cx, cy, k), value(cx + 1, cy, k), fx), mix(value(cx, cy + 1, k), value(cx + 1, cy + 1, k), fx), fy);
                target[at] = mix(plane(cz), plane(cz + 1), fz);
            }
        }
    }
}
/** The bytes of the picture: heaps and even noise, side by side for every texel. */
export function createBillows(): { size: number; data: Uint8Array<ArrayBuffer> } {
    const random = createRandom(4711), heaps = new Float32Array(SIZE ** 3), lumps = new Float32Array(SIZE ** 3), data = new Uint8Array(SIZE ** 3 * 2);
    HEAPS.forEach((cells, i) => heap(heaps, cells, SHARES[i], random));
    lump(lumps, random);
    for (let i = 0; i < heaps.length; i++) {
        data[i * 2] = heaps[i] * 255;
        data[i * 2 + 1] = lumps[i] * 255;
    }
    return { size: SIZE, data };
}
let texture: THREE.Data3DTexture | undefined;
/** What the inside of all clouds of dust looks like: a block of round heaps that repeats itself in every direction. Made once, about 30 ms. */
export function getBillows(): THREE.Data3DTexture {
    if (!texture) {
        const { size, data } = createBillows();
        texture = new THREE.Data3DTexture(data, size, size, size);
        texture.format = THREE.RGFormat;
        texture.type = THREE.UnsignedByteType;
        texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.unpackAlignment = 1;
        texture.colorSpace = THREE.NoColorSpace;
        texture.needsUpdate = true;
    }
    return texture;
}
/** Texels per side. */
export const BILLOWS_SIZE = SIZE;
