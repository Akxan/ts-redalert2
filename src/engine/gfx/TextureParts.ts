import * as THREE from "three";
/** More than this wait only while nothing is drawn. One complete picture is cheaper then. */
const MAX_PARTS = 1024;
/** Three.js looks for a part as if every texel had four values. Pictures with fewer have to stretch their numbers. */
const STRETCH = new Map<THREE.AnyPixelFormat, number>([[THREE.RedFormat, 4], [THREE.RGFormat, 2]]);
/**
 * Sends only the changed parts of a texture to the graphics card. Three.js does so even when it has just created the
 * texture there and leaves the rest of it empty, so parts are not named before the whole picture has been sent.
 */
export class TextureParts {
    private isSent = false;
    private readonly stretch: number;
    constructor(private readonly texture: THREE.DataTexture) {
        this.stretch = STRETCH.get(texture.format) ?? 1;
        texture.onUpdate = () => {
            this.isSent = true;
        };
        this.sendAll();
    }
    /** @param first Index of the first value. A part must not reach into the next row of the picture. */
    add(first: number, count: number): void {
        const { texture, stretch } = this;
        if (texture.updateRanges.length >= MAX_PARTS) {
            this.sendAll();
        }
        if (this.isSent) {
            texture.addUpdateRange(first * stretch, count * stretch);
        }
        texture.needsUpdate = true;
    }
    /** For big changes, and after a lost GL context. */
    sendAll(): void {
        this.isSent = false;
        this.texture.clearUpdateRanges();
        this.texture.needsUpdate = true;
    }
}
