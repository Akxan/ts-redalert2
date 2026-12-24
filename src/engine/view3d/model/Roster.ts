import * as THREE from 'three';
/** Numbers side by side in the texture. */
const WIDTH = 1024;
const FIRST_ROWS = 4;
/** Finds a number of a `Roster` in the vertex shader. */
export const ROSTER_SHADER = `
uniform highp usampler2D uRoster;
int listed(int at) {
    return int(texelFetch(uRoster, ivec2(at % ${WIDTH}, at / ${WIDTH}), 0).r);
}`;
/** Tells the vertex shader whom it draws: long lists of whole numbers, one after the other. */
export class Roster {
    readonly uniform: THREE.IUniform<THREE.DataTexture>;
    private data = new Uint32Array(WIDTH * FIRST_ROWS);
    private end = 0;
    constructor() {
        this.uniform = { value: this.createTexture() };
    }
    /** So many numbers are in it. */
    get count(): number {
        return this.end;
    }
    get values(): Readonly<Uint32Array> {
        return this.data;
    }
    clear(): void {
        this.end = 0;
    }
    add(value: number): void {
        if (this.end === this.data.length) {
            this.grow();
        }
        this.data[this.end++] = value;
    }
    /** For a number that is not known yet when its turn has come. */
    set(at: number, value: number): void {
        this.data[at] = value;
    }
    /** Hands the lists to the graphics card. */
    flush(): void {
        this.uniform.value.needsUpdate = true;
    }
    dispose(): void {
        this.uniform.value.dispose();
    }
    private grow(): void {
        const data = new Uint32Array(this.data.length * 2);
        data.set(this.data);
        this.data = data;
        this.uniform.value.dispose();
        this.uniform.value = this.createTexture();
    }
    private createTexture(): THREE.DataTexture {
        const texture = new THREE.DataTexture(this.data, WIDTH, this.data.length / WIDTH, THREE.RedIntegerFormat, THREE.UnsignedIntType);
        texture.needsUpdate = true;
        return texture;
    }
}
