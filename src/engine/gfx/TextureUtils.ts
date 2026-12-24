import { RgbaBitmap } from "../../data/Bitmap";
import { Palette } from "../../data/Palette";
import { fnv32a } from "../../util/math";
import { PalDrawable } from "./drawable/PalDrawable";
import * as THREE from 'three';
class TextureUtilsClass {
    static cache = new Map<number, THREE.Texture>();
    static textureFromPalette(palette: Palette): THREE.Texture {
        const hash = palette.hash;
        let texture = TextureUtilsClass.cache.get(hash);
        if (texture) {
            return texture;
        }
        const bitmap = new PalDrawable(palette).draw();
        texture = this.textureFromPalBitmap(bitmap);
        TextureUtilsClass.cache.set(hash, texture);
        return texture;
    }
    static textureFromPalettes(palettes: Palette[]): THREE.Texture {
        if (!palettes.length) {
            throw new Error("At least one palette is required");
        }
        const hash = fnv32a(palettes.map((palette) => palette.hash));
        let texture = TextureUtilsClass.cache.get(hash);
        if (texture) {
            return texture;
        }
        const bitmaps = palettes.map((palette) => new PalDrawable(palette).draw());
        let combinedBitmap = new RgbaBitmap(bitmaps[0].width, bitmaps.length);
        let row = 0;
        for (const bitmap of bitmaps) {
            combinedBitmap.drawRgbaImage(bitmap, 0, row++);
        }
        texture = this.textureFromPalBitmap(combinedBitmap);
        TextureUtilsClass.cache.set(hash, texture);
        return texture;
    }
    /** Straight from memory. A canvas would be empty after a reset of the graphics card, and with it every sprite. */
    static textureFromPalBitmap(bitmap: RgbaBitmap): THREE.Texture {
        const texture = new THREE.DataTexture(bitmap.data, bitmap.width, bitmap.height);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        return texture;
    }
}
export const textureFromPalette = TextureUtilsClass.textureFromPalette.bind(TextureUtilsClass);
export const textureFromPalettes = TextureUtilsClass.textureFromPalettes.bind(TextureUtilsClass);
export const textureFromPalBitmap = TextureUtilsClass.textureFromPalBitmap.bind(TextureUtilsClass);
export const TextureUtils = TextureUtilsClass;
