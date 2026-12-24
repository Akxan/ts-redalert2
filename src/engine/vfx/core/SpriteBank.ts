import * as THREE from "three";
import { IndexedCanvas } from "./IndexedCanvas";
import { TONES } from "./VfxPalette";
import { VfxRandom } from "./VfxRandom";
/** Set of images in the atlas. Image number = variant * frames + frame. */
export interface SpriteRef {
    readonly name: string;
    readonly frames: number;
    readonly variants: number;
    /** Atlas position and size per image. The pivot is always the centre. */
    readonly x: Uint16Array;
    readonly y: Uint16Array;
    readonly w: Uint16Array;
    readonly h: Uint16Array;
    /** Mean tone per image, for those that are drawn with the tones 1 to 8. */
    readonly tone: Float32Array;
    /** How far the drawing sits above its position on screen, in sprite pixels. */
    readonly lift: number;
}
export interface SpriteOptions {
    width: number;
    height: number;
    frames?: number;
    variants?: number;
    lift?: number;
}
export type SpriteDrawer = (canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom) => void;
export const ATLAS_WIDTH = 2048;
export const ATLAS_HEIGHT = 2048;
const LANES = 4;
/** Free part of the atlas, in which images of about the same height are placed side by side. */
interface Strip {
    x: number;
    y: number;
    width: number;
    height: number;
}
/**
 * All effect images in one texture of palette indices. Four neighbouring pixels
 * share an RGBA texel: a quarter of the memory, and three.js can only upload
 * parts of RGBA textures.
 */
export class SpriteBank {
    readonly texture: THREE.DataTexture;
    readonly data = new Uint8Array(ATLAS_WIDTH * ATLAS_HEIGHT);
    private strips: Strip[] = [{ x: 0, y: 0, width: ATLAS_WIDTH, height: ATLAS_HEIGHT }];
    private sprites = new Map<string, SpriteRef>();
    /** Sprites without room. Nothing ever leaves the atlas, so they never get any. */
    private homeless = new Set<string>();
    private uploaded = false;
    constructor() {
        this.texture = new THREE.DataTexture(this.data, ATLAS_WIDTH / LANES, ATLAS_HEIGHT, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
        this.texture.generateMipmaps = false;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.texture.onUpdate = () => {
            this.uploaded = true;
        };
        this.texture.needsUpdate = true;
    }
    has(name: string): boolean {
        return this.sprites.has(name);
    }
    get(name: string): SpriteRef {
        const sprite = this.sprites.get(name);
        if (!sprite) {
            throw new Error(`Unknown effect sprite "${name}"`);
        }
        return sprite;
    }
    /** Draws a sprite once and stores it. A name that exists already is returned as it is. In a full atlas its images are empty. */
    define(name: string, options: SpriteOptions, draw: SpriteDrawer): SpriteRef {
        const existing = this.sprites.get(name);
        if (existing) {
            return existing;
        }
        const frames = options.frames ?? 1;
        const variants = options.variants ?? 1;
        const images: IndexedCanvas[] = [];
        for (let variant = 0; variant < variants; variant++) {
            const seed = VfxRandom.fromName(name + variant).int(0, 0x7fffffff);
            for (let frame = 0; frame < frames; frame++) {
                const canvas = new IndexedCanvas(options.width, options.height);
                draw(canvas, frame, variant, new VfxRandom(seed));
                images.push(canvas);
            }
        }
        return this.capture(name, images, frames, options.lift) ?? this.leaveOut(name, images.length, frames);
    }
    /** Stores ready-made images. Returns undefined when the atlas has no room left. */
    capture(name: string, images: IndexedCanvas[], frames: number = images.length, lift: number = 0): SpriteRef | undefined {
        return this.sprites.get(name) ?? (this.homeless.has(name) ? undefined : this.store(name, images, frames, lift));
    }
    /** Empty images instead of those that found no room, for a sprite that something cannot do without. */
    leaveOut(name: string, count: number, frames: number = count): SpriteRef {
        const sprite = createSprite(name, frames, count, 0);
        this.sprites.set(name, sprite);
        return sprite;
    }
    /** Draws another image over one of a sprite. It must not be larger than the one that was stored first. */
    replace({ x, y, w, h }: SpriteRef, index: number, { width, height, data }: IndexedCanvas): void {
        for (let row = 0; row < height; row++) {
            this.data.set(data.subarray(row * width, (row + 1) * width), x[index] + (y[index] + row) * ATLAS_WIDTH);
        }
        w[index] = width;
        h[index] = height;
        this.markDirty(x[index], y[index], width, height);
    }
    /** Call after the GL context was lost: the next upload has to be a complete one. */
    invalidate(): void {
        this.uploaded = false;
        this.texture.clearUpdateRanges();
        this.texture.needsUpdate = true;
    }
    dispose(): void {
        this.texture.dispose();
        this.sprites.clear();
    }
    private store(name: string, images: IndexedCanvas[], frames: number, lift: number): SpriteRef | undefined {
        const sprite = createSprite(name, frames, images.length, lift);
        const strips = this.strips.map((strip) => ({ ...strip }));
        const parts = images.map((image, i) => {
            const [marginX, marginY] = getMargins(image);
            return { image, i, marginX, marginY, width: image.width - marginX * 2, height: image.height - marginY * 2 };
        });
        // The tallest first: images that grow from frame to frame would open a strip each.
        parts.sort((a, b) => b.height - a.height);
        for (const { image, i, marginX, marginY, width, height } of parts) {
            const position = this.allocate(width, height);
            if (!position) {
                if (!this.homeless.size) {
                    console.warn(`The effect atlas is full, "${name}" and others are left out`);
                }
                this.homeless.add(name);
                this.strips = strips;
                return undefined;
            }
            for (let row = 0; row < height; row++) {
                const start = marginX + (row + marginY) * image.width;
                this.data.set(image.data.subarray(start, start + width), position.x + (position.y + row) * ATLAS_WIDTH);
            }
            this.markDirty(position.x, position.y, width, height);
            sprite.x[i] = position.x;
            sprite.y[i] = position.y;
            sprite.w[i] = width;
            sprite.h[i] = height;
            sprite.tone[i] = getMeanTone(image.data);
        }
        this.sprites.set(name, sprite);
        return sprite;
    }
    private allocate(width: number, height: number): { x: number; y: number } | undefined {
        const { strips } = this;
        let best: Strip | undefined;
        for (const strip of strips) {
            if (strip.height >= height && strip.width >= width && (!best || strip.height < best.height)) {
                best = strip;
            }
        }
        if (!best) {
            return undefined;
        }
        if (best.height > height * 1.5 + 2) {
            strips.push({ ...best, y: best.y + height, height: best.height - height });
            best.height = height;
        }
        const { x, y } = best;
        best.x += width;
        best.width -= width;
        return { x, y };
    }
    private markDirty(x: number, y: number, width: number, height: number): void {
        this.texture.needsUpdate = true;
        if (!this.uploaded) {
            return;
        }
        const start = Math.floor(x / LANES) * LANES;
        const end = Math.ceil((x + width) / LANES) * LANES;
        for (let row = y; row < y + height; row++) {
            this.texture.addUpdateRange(row * ATLAS_WIDTH + start, end - start);
        }
    }
}
function createSprite(name: string, frames: number, count: number, lift: number): SpriteRef {
    const list = () => new Uint16Array(count);
    return { name, frames, variants: count / frames, lift, x: list(), y: list(), w: list(), h: list(), tone: new Float32Array(count) };
}
/** For what the 3D view paints without images: only its size counts. */
export function createBlankSprite(name: string, width: number, height: number, lift: number = 0): SpriteRef {
    const sprite = createSprite(name, 1, 1, lift);
    sprite.w[0] = width;
    sprite.h[0] = height;
    return sprite;
}
function getMeanTone(data: Uint8Array): number {
    let sum = 0, count = 0;
    for (const tone of data) {
        sum += Math.min(tone, TONES);
        count += tone ? 1 : 0;
    }
    return count ? sum / count : 0;
}
/** Empty border that can be cut off on both sides without moving the centre. */
function getMargins(image: IndexedCanvas): [number, number] {
    const { width, height, data } = image;
    let marginX = Math.floor((width - 1) / 2);
    let marginY = Math.floor((height - 1) / 2);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[x + y * width]) {
                marginX = Math.min(marginX, x, width - 1 - x);
                marginY = Math.min(marginY, y, height - 1 - y);
            }
        }
    }
    return [marginX, marginY];
}
