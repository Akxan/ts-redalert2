import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { Palette } from "@/data/Palette";
import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { Color } from "@/util/Color";
const palette = (...colors: number[]) => new Palette({ colors: colors.map((color) => Color.fromRgb(color >> 16, color >> 8 & 255, color & 255)) });
const pixelsOf = ({ image }: THREE.Texture) => {
    const { data, width, height } = image as { data: Uint8Array; width: number; height: number };
    return { width, height, colors: Array.from({ length: width * height }, (_, i) => [...data.subarray(4 * i, 4 * i + 4)]) };
};
describe("palette textures", () => {
    test("keep their colors in the main memory, where they outlive the graphics process", () => {
        const texture = TextureUtils.textureFromPalette(palette(0xff00ff, 0x102030, 0xfefdfc));
        expect(pixelsOf(texture)).toEqual({ width: 3, height: 1, colors: [[0, 0, 0, 0], [16, 32, 48, 255], [254, 253, 252, 255]] });
        expect(texture).toMatchObject({ flipY: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, colorSpace: THREE.SRGBColorSpace });
    });
    test("have one row per palette", () => {
        const { width, height, colors } = pixelsOf(TextureUtils.textureFromPalettes([palette(1, 2), palette(3, 0x040506)]));
        expect([width, height]).toEqual([2, 2]);
        expect(colors).toEqual([[0, 0, 0, 0], [0, 0, 2, 255], [0, 0, 0, 0], [4, 5, 6, 255]]);
    });
});
