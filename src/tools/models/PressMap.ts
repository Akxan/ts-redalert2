import * as THREE from 'three';
const SIZE = 512;
/** World units per texel. */
const TEXEL = 16;
const FADE_EVERY = 0.4;
/** Where grass lies flat below things and behind wheels, 0..1 per texel. */
export class PressMap {
    readonly texture: THREE.DataTexture;
    /** Corner and size of the map in world units. */
    readonly area = new THREE.Vector4(0, 0, SIZE * TEXEL, SIZE * TEXEL);
    private readonly lasting = new Uint8Array(SIZE * SIZE);
    private readonly shown = new Uint8Array(SIZE * SIZE);
    private rest = 0;
    private isDirty = true;
    constructor() {
        this.texture = new THREE.DataTexture(this.shown, SIZE, SIZE, THREE.RedFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    }
    clear(middleX: number, middleZ: number): void {
        this.area.x = Math.round(middleX / TEXEL - SIZE / 2) * TEXEL;
        this.area.y = Math.round(middleZ / TEXEL - SIZE / 2) * TEXEL;
        this.lasting.fill(0);
        this.shown.fill(0);
        this.isDirty = true;
    }
    /** What stands there for good. */
    cover(x0: number, z0: number, x1: number, z1: number, strength: number): void {
        this.paint(this.lasting, x0, z0, x1, z1, strength);
        this.paint(this.shown, x0, z0, x1, z1, strength);
    }
    /** A wheel or a foot that goes on in a moment. */
    step(x: number, z: number, radius: number, strength: number): void {
        this.paint(this.shown, x - radius, z - radius, x + radius, z + radius, strength);
    }
    /** @param dt Seconds */
    update(dt: number): void {
        this.rest += dt;
        if (this.rest > FADE_EVERY) {
            this.rest = 0;
            const { shown, lasting } = this;
            for (let i = 0; i < shown.length; i++) {
                if (shown[i] > lasting[i]) {
                    shown[i] = Math.max(lasting[i], shown[i] - 2);
                    this.isDirty = true;
                }
            }
        }
        if (this.isDirty) {
            this.isDirty = false;
            this.texture.needsUpdate = true;
        }
    }
    private paint(target: Uint8Array, x0: number, z0: number, x1: number, z1: number, strength: number): void {
        const { x, y } = this.area, value = Math.round(strength * 255);
        const left = Math.max(0, Math.round((x0 - x) / TEXEL)), right = Math.min(SIZE, Math.max(left + 1, Math.round((x1 - x) / TEXEL)));
        const top = Math.max(0, Math.round((z0 - y) / TEXEL)), bottom = Math.min(SIZE, Math.max(top + 1, Math.round((z1 - y) / TEXEL)));
        for (let row = top; row < bottom; row++) {
            for (let i = row * SIZE + left; i < row * SIZE + right; i++) {
                target[i] = Math.max(target[i], value);
            }
        }
        this.isDirty = true;
    }
}
