import * as THREE from "three";
/** So many rows that have not changed may lie within a rectangle: sending them costs less than another command. */
const GAP = 4;
/**
 * Sends what has changed in a picture to the graphics card in a few rectangles. Three.js by itself sends every row on its own, see
 * `TextureParts`, which is fine for a handful of rows, but not where something changes all over the picture in every frame.
 */
export class TextureRects {
    /** The same numbers for three.js, as a picture that never goes to the graphics card itself. */
    private readonly source: THREE.DataTexture;
    /** The first and the last column that has changed in a row. A row in which nothing has changed ends before it begins. */
    private readonly first: Uint16Array;
    private readonly last: Int32Array;
    private readonly region = new THREE.Box2();
    private hasChanged = false;
    constructor(private readonly texture: THREE.DataTexture) {
        const { data, width, height } = texture.image;
        this.source = new THREE.DataTexture(data, width, height, texture.format as THREE.PixelFormat, texture.type);
        this.first = new Uint16Array(height).fill(width);
        this.last = new Int32Array(height).fill(-1);
        this.sendAll();
    }
    /** Something has changed in a row, from a column to another one. */
    mark(row: number, from: number, to = from): void {
        const { first, last } = this;
        first[row] = Math.min(first[row], from);
        last[row] = Math.max(last[row], to);
        this.hasChanged = true;
    }
    /** At any time in a frame. */
    send(renderer: Pick<THREE.WebGLRenderer, "copyTextureToTexture">): void {
        if (!this.hasChanged) {
            return;
        }
        this.hasChanged = false;
        const { source, texture, region: { min, max }, region, first, last } = this, rows = last.length;
        for (let top = 0; top < rows; top++) {
            if (last[top] < 0) {
                continue;
            }
            let bottom = top;
            min.set(first[top], top);
            max.set(last[top] + 1, 0);
            for (let row = top; row < rows && row <= bottom + GAP + 1; row++) {
                if (last[row] >= 0) {
                    bottom = row;
                    min.x = Math.min(min.x, first[row]);
                    max.x = Math.max(max.x, last[row] + 1);
                    first[row] = source.image.width;
                    last[row] = -1;
                }
            }
            max.y = bottom + 1;
            renderer.copyTextureToTexture(source, texture, region, min);
            top = bottom;
        }
    }
    /** After a lost GL context. */
    sendAll(): void {
        this.texture.needsUpdate = true;
    }
}
