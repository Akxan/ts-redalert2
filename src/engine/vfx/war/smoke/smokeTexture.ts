import * as THREE from "three";
import type { VfxRandom } from "../../core/VfxRandom";
import { viewFrame } from "../../core/ViewFrame";
const SIZE = 128;
const COUNT = SIZE * SIZE;
interface Heap {
    count: number;
    /** Smallest and largest lump, in pixels. */
    from: number;
    to: number;
}
const SMALL: Heap = { count: 420, from: 4, to: 7.5 };
const BIG: Heap = { count: 120, from: 8, to: 15 };
/** Direction to the light: from the upper left, towards the viewer. */
const LIGHT = [-0.52, -0.62, 0.59] as const;
/**
 * Two seamless heaps of round lumps, a texel is one pixel. Red and green: height and light of small lumps,
 * blue and alpha: the same for big ones. Every lump has a bright and a dark side, that makes the smoke solid.
 */
export function createSmokeTexture(random: VfxRandom): THREE.DataTexture {
    const data = new Uint8Array(COUNT * 4);
    pile(data, 0, SMALL, random);
    pile(data, 2, BIG, random);
    const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    setSmooth(texture, viewFrame.isSolid);
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    return texture;
}
function pile(data: Uint8Array, channel: number, { count, from, to }: Heap, random: VfxRandom): void {
    const heights = new Float32Array(COUNT);
    for (let i = 0; i < count; i++) {
        const radius = random.range(from, to);
        const x = random.next() * SIZE;
        const y = random.next() * SIZE;
        const base = random.next() * to * 0.8;
        const reach = Math.ceil(radius);
        for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
                const rest = radius * radius - dx * dx - dy * dy;
                const at = ((Math.floor(x) + dx + SIZE) % SIZE) + ((Math.floor(y) + dy + SIZE) % SIZE) * SIZE;
                const height = base + Math.sqrt(Math.max(0, rest));
                if (rest > 0 && height > heights[at]) {
                    heights[at] = height;
                    const light = (dx * LIGHT[0] + dy * LIGHT[1] + Math.sqrt(rest) * LIGHT[2]) / radius;
                    data[at * 4 + channel] = Math.min(255, (height / (to * 1.8)) * 255);
                    data[at * 4 + channel + 1] = (light * 0.5 + 0.5) * 255;
                }
            }
        }
    }
}
/** The classic view shows its texels as they are, in the 3D view they are far too large for that. */
export function setSmooth(texture: THREE.DataTexture, isSmooth: boolean): void {
    const filter = isSmooth ? THREE.LinearFilter : THREE.NearestFilter;
    if (texture.magFilter !== filter || texture.minFilter !== filter) {
        texture.minFilter = texture.magFilter = filter;
        texture.needsUpdate = true;
    }
}
