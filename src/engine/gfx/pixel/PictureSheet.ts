import * as THREE from "three";
import { BatchedMesh, BatchMode } from "@/engine/gfx/batch/BatchedMesh";
import { createCanvasTexture, createOutputContext } from "@/engine/gfx/pixel/CanvasLayer";
import { SpriteUtils } from "@/engine/gfx/SpriteUtils";
/** One batch has only one place among the translucent things, so all pictures come before the others. */
const RENDER_ORDER = -1;
/** A place on a `PictureSheet` and the mesh that shows it. */
export class SheetPicture {
    readonly mesh: BatchedMesh;
    constructor(private readonly sheet: PictureSheet, material: THREE.Material, readonly x: number, readonly y: number, readonly width: number, readonly height: number) {
        const geometry = SpriteUtils.createRectGeometry(width, height);
        geometry.translate(width / 2, height / 2, 0);
        // In game pixels, because the sheet can still grow. Down is positive for the interface.
        const uvs = new Float32Array([x, y + height, x + width, y + height, x, y, x + width, y]);
        geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        this.mesh = new BatchedMesh(geometry, material, BatchMode.Merging);
        this.mesh.renderOrder = RENDER_ORDER;
    }
    /** Replaces the picture. The painter has the upper left corner at (0, 0) and cannot reach its neighbours. */
    paint(painter: (ctx: CanvasRenderingContext2D) => void): void {
        this.sheet.paint(this, painter);
    }
    /** Brightness as the eye sees it, 1 leaves the picture as it is. */
    setLight(light: number): void {
        this.mesh.getExtraLight().setScalar(light ** 2.2 - 1);
    }
}
/**
 * Pictures that the interface paints itself, side by side on one canvas and as sharp as the output.
 * Like the sprites of the game they are all drawn at once. All sizes are in game pixels.
 */
export class PictureSheet {
    private readonly texture: THREE.Texture;
    private readonly material: THREE.Material;
    private ctx: CanvasRenderingContext2D;
    private left = 0;
    private top = 0;
    private rowHeight = 0;
    constructor(private readonly width: number, private height: number) {
        this.ctx = createOutputContext(width, height);
        this.texture = createCanvasTexture(this.ctx.canvas);
        this.texture.repeat.set(1 / width, 1 / height);
        this.material = new THREE.MeshBasicMaterial({
            map: this.texture,
            side: THREE.DoubleSide,
            forceSinglePass: true,
            transparent: true,
            vertexColors: true,
        });
    }
    /** Reserves a place, row by row. */
    add(width: number, height: number): SheetPicture {
        if (this.left + width > this.width) {
            this.left = 0;
            this.top += this.rowHeight;
            this.rowHeight = 0;
        }
        const picture = new SheetPicture(this, this.material, this.left, this.top, width, height);
        this.left += width;
        this.rowHeight = Math.max(this.rowHeight, height);
        if (this.top + height > this.height) {
            this.grow(Math.max(2 * this.height, this.top + height));
        }
        return picture;
    }
    paint({ x, y, width, height }: SheetPicture, painter: (ctx: CanvasRenderingContext2D) => void): void {
        const { ctx } = this;
        ctx.save();
        ctx.translate(x, y);
        ctx.clearRect(0, 0, width, height);
        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.clip();
        painter(ctx);
        ctx.restore();
        this.texture.needsUpdate = true;
    }
    private grow(height: number): void {
        const { canvas } = this.ctx;
        this.ctx = createOutputContext(this.width, height);
        this.ctx.drawImage(canvas, 0, 0, this.width, this.height);
        this.height = height;
        // The size of a texture on the graphics card is fixed.
        this.texture.dispose();
        this.texture.image = this.ctx.canvas;
        this.texture.repeat.set(1 / this.width, 1 / height);
        this.texture.needsUpdate = true;
    }
    dispose(): void {
        this.texture.dispose();
        this.material.dispose();
    }
}
