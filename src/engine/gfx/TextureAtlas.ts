import { IndexedBitmap } from '../../data/Bitmap';
import * as THREE from 'three';
import { GrowingPacker } from './GrowingPacker';
/** The palette index, and how well snow holds on the pixel. */
const BYTES_PER_PIXEL = 2;
/** Snow hangs down this many pixels from an edge that faces the sky. */
const SNOW_DEPTH = 6;
/** Smaller holes in leaves and fences do not count as sky. */
const SKY = 2;
interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}
/**
 * How well snow holds, by the number of opaque pixels between the place and the sky above it. From 255 at the
 * very edge down to 128, then slowly from 127 to 1: roofs are near the sky, walls are further down.
 */
const HOLD_BY_DEPTH = Uint8Array.from({ length: 256 }, (_, depth) =>
    depth < SNOW_DEPTH ? 255 - Math.round((127 * depth) / (SNOW_DEPTH - 1)) : Math.max(1, 127 + SNOW_DEPTH - depth));
function drawImage(target: Uint8Array, targetWidth: number, { data, width, height }: IndexedBitmap, left: number, top: number): void {
    /** For every column: opaque pixels since the last sky above, and transparent ones since the last opaque pixel. */
    const depth = new Uint8Array(width);
    const gap = new Uint8Array(width);
    for (let y = 0, source = 0; y < height; y++) {
        let offset = ((top + y) * targetWidth + left) * BYTES_PER_PIXEL;
        for (let x = 0; x < width; x++, source++, offset += BYTES_PER_PIXEL) {
            const index = data[source];
            if (index) {
                target[offset] = index;
                target[offset + 1] = HOLD_BY_DEPTH[depth[x]];
                gap[x] = 0;
                if (depth[x] < 255) {
                    depth[x]++;
                }
            }
            else if (gap[x] < SKY && ++gap[x] === SKY) {
                depth[x] = 0;
            }
        }
    }
}
export class TextureAtlas {
    private texture?: THREE.DataTexture;
    private imageRects?: Map<IndexedBitmap, Rect>;
    getTexture(): THREE.DataTexture {
        if (!this.texture) {
            throw new Error('Texture atlas not initialized');
        }
        return this.texture;
    }
    getImageRect(image: IndexedBitmap): Rect {
        if (!this.imageRects) {
            throw new Error('Texture atlas not initialized');
        }
        const rect = this.imageRects.get(image);
        if (!rect) {
            throw new Error('Image not found in atlas');
        }
        return rect;
    }
    pack(images: IndexedBitmap[]): void {
        const blocks: any[] = images.map((image) => ({
            w: image.width + (image.width % 2),
            h: image.height + (image.height % 2),
            image,
        }));
        blocks.sort((a, b) => (b.w - a.w) * 10000 + b.h - a.h);
        const packer = new GrowingPacker();
        packer.fit(blocks);
        const { w: width, h: height } = packer.root;
        const pixels = new Uint8Array(width * height * BYTES_PER_PIXEL);
        const imageRects = new Map<IndexedBitmap, Rect>();
        for (const { fit, image, w, h } of blocks) {
            if (!fit) {
                throw new Error("Couldn't fit all images in a single texture");
            }
            imageRects.set(image, { x: fit.x, y: fit.y, width: w, height: h });
            drawImage(pixels, width, image, fit.x, fit.y);
        }
        const texture = new THREE.DataTexture(pixels, width, height, THREE.RGFormat);
        texture.needsUpdate = true;
        texture.flipY = true;
        texture.minFilter = THREE.NearestFilter;
        texture.magFilter = THREE.NearestFilter;
        texture.colorSpace = THREE.NoColorSpace;
        this.imageRects = imageRects;
        this.texture = texture;
    }
    dispose(): void {
        this.texture?.dispose();
    }
}
