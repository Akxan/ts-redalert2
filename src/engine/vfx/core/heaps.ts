import * as THREE from "three";
/** Texels per side of the picture, and units until it repeats itself. */
const SIZE = 512;
const PERIOD = 16;
/** Heights and slopes that fill a byte. */
const HIGHEST = 1.12;
/** No heap of the picture is higher. */
export const HIGHEST_HEAP = 1.02;
const STEEPEST = 4;
/**
 * The three sizes of heaps: how far the pattern has been turned and enlarged after one period of the picture, along x and along y. These are
 * whole numbers, so that every size fits its edges, and yet they do not lie in line.
 */
const TURNS = [[16, 0], [28, 21], [21, 72]] as const;
/** What each of them adds, and where its pattern begins. */
const SHARES = [0.62, 0.32, 0.17] as const;
const BEGINNINGS = [0, 7.3, 18.9] as const;
/** The same for the even noise in the last channel. */
const EVEN_CELLS = 16;
/** One size of an even noise whose cells come back after a period of the picture. */
class Lattice {
    value = 0;
    slopeX = 0;
    slopeY = 0;
    private cellX = NaN;
    private cellY = NaN;
    private a = 0;
    private b = 0;
    private c = 0;
    private d = 0;
    private readonly square: number;
    constructor(private readonly turnX: number, private readonly turnY: number, private readonly salt: number) {
        this.square = turnX * turnX + turnY * turnY;
    }
    /** Works out the value and the slopes at a place, in cells. */
    look(x: number, y: number): void {
        const cellX = Math.floor(x), cellY = Math.floor(y), fx = x - cellX, fy = y - cellY;
        if (cellX !== this.cellX || cellY !== this.cellY) {
            this.cellX = cellX;
            this.cellY = cellY;
            this.a = this.at(cellX, cellY);
            this.b = this.at(cellX + 1, cellY);
            this.c = this.at(cellX, cellY + 1);
            this.d = this.at(cellX + 1, cellY + 1);
        }
        const { a, b, c, d } = this, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), k = a - b - c + d;
        this.value = a + (b - a) * u + (c - a) * v + k * u * v;
        this.slopeX = 6 * fx * (1 - fx) * (b - a + k * v);
        this.slopeY = 6 * fy * (1 - fy) * (c - a + k * u);
    }
    private at(x: number, y: number): number {
        const { turnX, turnY, square } = this;
        const across = Math.floor((turnX * x + turnY * y) / square), down = Math.floor((turnX * y - turnY * x) / square);
        let n = Math.imul(x - turnX * across + turnY * down, 73856093) ^ Math.imul(y - turnY * across - turnX * down, 19349663) ^ this.salt;
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
        return ((n ^ (n >>> 16)) >>> 8) / 0xffffff;
    }
}
/** Adds one size of heaps to the heights and slopes of all texels. The two larger sizes are folded in the middle, that makes the creases. */
function pile(sums: Float32Array, turnX: number, turnY: number, begin: number, share: number, isFolded: boolean, salt: number): void {
    const noise = new Lattice(turnX, turnY, salt), stepX = turnX / SIZE, stepY = turnY / SIZE;
    for (let row = 0, at = 0; row < SIZE; row++) {
        for (let column = 0; column < SIZE; column++, at += 3) {
            const x = column + 0.5, y = row + 0.5;
            noise.look(stepX * x - stepY * y + begin, stepY * x + stepX * y + begin);
            const { value, slopeX, slopeY } = noise, side = (isFolded ? (value < 0.5 ? -2 : 2) : 1) * share / PERIOD;
            sums[at] += share * (isFolded ? Math.abs(value * 2 - 1) : value);
            sums[at + 1] += (slopeX * turnX + slopeY * turnY) * side;
            sums[at + 2] += (slopeY * turnX - slopeX * turnY) * side;
        }
    }
}
const toByte = (share: number): number => Math.max(0, Math.min(255, share * 255 + 0.5));
/** Round heaps with creases between them, and smaller ones on top: height, slopes along x and y (0.5 = level), and an even noise. */
export function createHeaps(): { size: number; data: Uint8Array<ArrayBuffer> } {
    const data = new Uint8Array(SIZE * SIZE * 4), sums = new Float32Array(SIZE * SIZE * 3), even = new Lattice(EVEN_CELLS, 0, 977), step = EVEN_CELLS / SIZE;
    TURNS.forEach(([turnX, turnY], i) => pile(sums, turnX, turnY, BEGINNINGS[i], SHARES[i], i < TURNS.length - 1, 101 + i * 57));
    for (let i = 0; i < SIZE * SIZE; i++) {
        even.look((i % SIZE + 0.5) * step, (Math.floor(i / SIZE) + 0.5) * step);
        data[i * 4] = toByte(sums[i * 3] / HIGHEST);
        data[i * 4 + 1] = toByte(sums[i * 3 + 1] / STEEPEST / 2 + 0.5);
        data[i * 4 + 2] = toByte(sums[i * 3 + 2] / STEEPEST / 2 + 0.5);
        data[i * 4 + 3] = toByte(even.value);
    }
    return { size: SIZE, data };
}
let texture: THREE.DataTexture | undefined;
/** The surface of all smoke, for `HEAPS`. Made once, about 40 ms: the graphics card would work out twelve random numbers for every point of every puff instead. */
export function getHeaps(): THREE.DataTexture {
    if (!texture) {
        const { size, data } = createHeaps();
        texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearMipmapNearestFilter;
        texture.generateMipmaps = true;
        texture.colorSpace = THREE.NoColorSpace;
        texture.needsUpdate = true;
    }
    return texture;
}
/** GLSL, needs `uHeaps`. `lod` is what `heapLevel` says for so many points of the screen per unit. */
export const HEAPS = `
uniform sampler2D uHeaps;
float heapLevel(float points) {
    return max(0.0, log2(${(SIZE / PERIOD).toFixed(1)} / max(points, 0.01)));
}
/** Round heaps with creases between them, and smaller ones on top: how high they are, about 0.4 on average, and their slopes. */
vec3 heapsAt(vec2 p, float lod) {
    vec3 heap = textureLod(uHeaps, p / ${PERIOD.toFixed(1)}, lod).xyz;
    return vec3(heap.x * ${HIGHEST}, (heap.yz - ${(127.5 / 255).toFixed(1)}) * ${(STEEPEST * 2).toFixed(1)});
}
/** Even noise without creases, 0 to 1. */
float evenAt(vec2 p, float lod) {
    return textureLod(uHeaps, p / ${PERIOD.toFixed(1)}, lod).w;
}`;
