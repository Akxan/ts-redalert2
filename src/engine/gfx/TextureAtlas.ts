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
/** A picture of palette indices. Its `data` is read when the atlas is painted. */
export interface AtlasPicture {
    readonly width: number;
    readonly height: number;
    readonly data: Uint8Array;
}
/**
 * How well snow holds, by the number of opaque pixels between the place and the sky above it. From 255 at the
 * very edge down to 128, then slowly from 127 to 1: roofs are near the sky, walls are further down.
 */
const HOLD_BY_DEPTH = Uint8Array.from({ length: 256 }, (_, depth) =>
    depth < SNOW_DEPTH ? 255 - Math.round((127 * depth) / (SNOW_DEPTH - 1)) : Math.max(1, 127 + SNOW_DEPTH - depth));
function drawImage(target: Uint8Array, targetWidth: number, { data, width, height }: AtlasPicture, left: number, top: number): void {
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
/**
 * What the graphics card reads. The pixels are painted when it asks for them, and forgotten when it has them: most pictures of
 * the classic view are never seen in the 3D view, and a second copy of the others would only take up memory.
 */
class AtlasImage {
    private pixels?: Uint8Array;
    constructor(readonly width: number, readonly height: number, private readonly rects: ReadonlyMap<AtlasPicture, Rect>) { }
    get data(): Uint8Array {
        if (!this.pixels) {
            const pixels = this.pixels = new Uint8Array(this.width * this.height * BYTES_PER_PIXEL);
            this.rects.forEach(({ x, y }, picture) => drawImage(pixels, this.width, picture, x, y));
        }
        return this.pixels;
    }
    forget(): void {
        this.pixels = undefined;
    }
}
export class TextureAtlas {
    private texture?: THREE.DataTexture;
    private image?: AtlasImage;
    private imageRects?: Map<AtlasPicture, Rect>;
    getTexture(): THREE.DataTexture {
        if (!this.texture) {
            throw new Error('Texture atlas not initialized');
        }
        return this.texture;
    }
    getImageRect(image: AtlasPicture): Rect {
        if (!this.imageRects) {
            throw new Error('Texture atlas not initialized');
        }
        const rect = this.imageRects.get(image);
        if (!rect) {
            throw new Error('Image not found in atlas');
        }
        return rect;
    }
    /** Finds a place for every picture. */
    pack(images: readonly AtlasPicture[]): void {
        const blocks: any[] = images.map((image) => ({
            w: image.width + (image.width % 2),
            h: image.height + (image.height % 2),
            image,
        }));
        blocks.sort((a, b) => (b.w - a.w) * 10000 + b.h - a.h);
        const packer = new GrowingPacker();
        packer.fit(blocks);
        const { w: width, h: height } = packer.root;
        const imageRects = new Map<AtlasPicture, Rect>();
        for (const { fit, image, w, h } of blocks) {
            if (!fit) {
                throw new Error("Couldn't fit all images in a single texture");
            }
            imageRects.set(image, { x: fit.x, y: fit.y, width: w, height: h });
        }
        const texture = new THREE.DataTexture(null, width, height, THREE.RGFormat);
        const image = this.image = new AtlasImage(width, height, imageRects);
        texture.image = image as unknown as typeof texture.image;
        texture.onUpdate = () => image.forget();
        texture.needsUpdate = true;
        texture.flipY = true;
        texture.minFilter = THREE.NearestFilter;
        texture.magFilter = THREE.NearestFilter;
        texture.colorSpace = THREE.NoColorSpace;
        this.imageRects = imageRects;
        this.texture = texture;
    }
    /** Does now what would take its time when the picture is seen for the first time. */
    paint(): void {
        void this.image?.data;
    }
    dispose(): void {
        this.image?.forget();
        this.texture?.dispose();
    }
}
