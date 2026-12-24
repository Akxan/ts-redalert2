import * as THREE from "three";
import { drawPixelText, fillNotched, HUD_FONT, strokeNotched } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { toReadableColor } from "@/engine/gfx/pixel/readableColor";
import { onCanvasEmptied } from "@/engine/gfx/recovery/onCanvasEmptied";
export const GROUP_BOX = { width: 11, height: 14 };
const GROUP_COUNT = 10;
const LABEL_FONT = `600 12px ${HUD_FONT}`;
const LABEL_HEIGHT = 20;
const LABEL_PADDING = 6;
function createTexture(width: number, height: number, painter: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
    const ctx = createCanvas(width, height);
    const texture = new THREE.Texture(ctx.canvas);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    const paint = (): void => {
        painter(ctx);
        texture.needsUpdate = true;
    };
    paint();
    onCanvasEmptied(ctx.canvas, paint);
    return texture;
}
function createCanvas(width: number, height: number): CanvasRenderingContext2D {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext("2d")!;
}
/** The number boxes of all control groups side by side. */
export function createGroupTexture(color: string): THREE.Texture {
    const { width, height } = GROUP_BOX;
    return createTexture(GROUP_COUNT * width, height, (ctx) => {
        for (let i = 0; i < GROUP_COUNT; i++) {
            fillNotched(ctx, i * width, 0, width, height, 1, PixelRamps.ink[0]);
            strokeNotched(ctx, i * width, 0, width, height, 1, color);
            drawPixelText(ctx, String(i), i * width + 2, 2, { font: "counter", scale: 1, color: toReadableColor(color) });
        }
    });
}
export function createLabelTexture(text: string, color: string): THREE.Texture {
    const measuring = createCanvas(1, 1);
    measuring.font = LABEL_FONT;
    const width = 2 * Math.ceil(measuring.measureText(text).width / 2) + 2 * LABEL_PADDING;
    return createTexture(width, LABEL_HEIGHT, (ctx) => {
        fillNotched(ctx, 0, 0, width, LABEL_HEIGHT, 2, PixelRamps.ink[0]);
        strokeNotched(ctx, 0, 0, width, LABEL_HEIGHT, 2, color);
        ctx.font = LABEL_FONT;
        ctx.textBaseline = "middle";
        ctx.fillStyle = toReadableColor(color);
        ctx.fillText(text, LABEL_PADDING, LABEL_HEIGHT / 2 + 1);
    });
}
