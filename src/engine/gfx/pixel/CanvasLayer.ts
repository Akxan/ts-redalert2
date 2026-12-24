import * as THREE from "three";
import { SpriteUtils } from "@/engine/gfx/SpriteUtils";
import { getOutputScale } from "@/engine/gfx/OutputScale";
const ignorePointer = (): void => { };
/** Shows only the part between `left` and `right` of a textured rectangle, the picture itself stays in place. */
export function cropRectGeometry(geometry: THREE.BufferGeometry, width: number, left: number, right: number): void {
    const { position, uv } = geometry.attributes;
    if (position.getX(0) === left && position.getX(1) === right) {
        return;
    }
    position.setX(0, left);
    position.setX(2, left);
    position.setX(1, right);
    position.setX(3, right);
    uv.setX(0, left / width);
    uv.setX(2, left / width);
    uv.setX(1, right / width);
    uv.setX(3, right / width);
    position.needsUpdate = true;
    uv.needsUpdate = true;
}
/** A canvas with the resolution of the output. The unit of its context is the game pixel. */
export function createOutputContext(width: number, height: number): CanvasRenderingContext2D {
    const scale = getOutputScale();
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        throw new Error("Couldn't acquire a 2D canvas context");
    }
    ctx.scale(scale, scale);
    return ctx;
}
/** Shows a canvas pixel by pixel. */
export function createCanvasTexture(canvas: HTMLCanvasElement): THREE.Texture {
    const texture = new THREE.Texture(canvas);
    texture.flipY = false;
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}
/**
 * A 2D canvas shown as a pixel-exact quad in the UI scene. Upload happens only after `commit()`. Invisible to the pointer.
 * All sizes are in game pixels, but the canvas has the resolution of the output, so text and pictures get as sharp as the screen.
 */
export class CanvasLayer {
    readonly ctx: CanvasRenderingContext2D;
    readonly mesh: THREE.Mesh;
    private readonly texture: THREE.Texture;
    constructor(readonly width: number, readonly height: number) {
        this.ctx = createOutputContext(width, height);
        this.texture = createCanvasTexture(this.ctx.canvas);
        const geometry = SpriteUtils.createRectGeometry(width, height);
        SpriteUtils.addRectUvs(geometry, { x: 0, y: 0, width, height }, { width, height });
        geometry.translate(width / 2, height / 2, 0);
        this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
            map: this.texture,
            side: THREE.DoubleSide,
            // Otherwise three.js draws transparent pictures twice, for the back and for the front.
            forceSinglePass: true,
            transparent: true,
        }));
        this.mesh.frustumCulled = false;
        this.mesh.raycast = ignorePointer;
    }
    clear(): void {
        this.ctx.clearRect(0, 0, this.width, this.height);
    }
    commit(): void {
        this.texture.needsUpdate = true;
    }
    /** Shows only the left part of the layer, used to reveal content in steps without redrawing it. */
    setRevealedWidth(width: number): void {
        cropRectGeometry(this.mesh.geometry, this.width, 0, Math.min(this.width, Math.max(0, Math.round(width))));
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        (this.mesh.material as THREE.Material).dispose();
        this.texture.dispose();
    }
}
