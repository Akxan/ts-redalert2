import { VERTEX_BYTES, type PackIndex } from './ModelPack';
/** What lies in the file of a pack. */
export interface PackContent {
    index: PackIndex;
    /** Vertices and indices as `parseModelPack` reads them. */
    bin: ArrayBuffer;
    /** Palette index and order of wear with open sky, two bytes per texel. */
    picture: Uint8Array;
}
const LETTERS = 'MPK1';
/** The letters and the length of the content. */
const HEAD = 8;
const WORDS_EACH = VERTEX_BYTES / 2;
/** Place and texel of a vertex in words from its start. */
const WORDS = [0, 1, 2, 6, 7];
/** Part, kind, normal and sway in bytes. */
const BYTES = [6, 7, 8, 9, 10, 11];
/**
 * Opens the file that `scripts/models/lib/container.mjs` has sealed. Everything in it is stored as the difference to what
 * comes before, in columns, because that needs far less space once it is deflated.
 */
export async function unseal(file: ArrayBuffer): Promise<PackContent> {
    if (file.byteLength < HEAD || String.fromCharCode(...new Uint8Array(file, 0, LETTERS.length)) !== LETTERS) {
        throw new Error('This is no model pack');
    }
    const body = await inflate(new Uint8Array(file, HEAD));
    const length = new DataView(body.buffer).getUint32(0, true);
    const index = JSON.parse(new TextDecoder().decode(body.subarray(4, 4 + length))) as PackIndex;
    const { vertices, indices, atlas: [width, height] } = index;
    const isWide = vertices > 65535, start = vertices * VERTEX_BYTES, texels = width * height;
    const bin = new ArrayBuffer(start + indices * (isWide ? 4 : 2)), picture = new Uint8Array(texels * 2);
    if (body.length !== 4 + length + bin.byteLength + picture.length) {
        throw new Error('This model pack is damaged');
    }
    readVertices(body, 4 + length, vertices, bin);
    readIndices(body, 4 + length + start, isWide ? new Uint32Array(bin, start) : new Uint16Array(bin, start));
    readTexels(body, body.length - picture.length, width, picture);
    return { index, bin, picture };
}
async function inflate(packed: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
    if (typeof DecompressionStream === 'undefined') {
        // Safari before 16.4 and Firefox before 113.
        const { unzlibSync } = await import('three/examples/jsm/libs/fflate.module.js');
        return unzlibSync(packed) as Uint8Array<ArrayBuffer>;
    }
    const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}
/** Small steps up and down alternate, so that all of them are small numbers. */
function step(code: number): number {
    return code >>> 1 ^ -(code & 1);
}
function readVertices(body: Uint8Array, from: number, count: number, bin: ArrayBuffer): void {
    const words = new Int16Array(bin, 0, count * WORDS_EACH), bytes = new Uint8Array(bin);
    let at = from;
    for (const field of WORDS) {
        for (let i = 0, to = field, last = 0; i < count; i++, to += WORDS_EACH) {
            words[to] = last + step(body[at + i] | body[at + count + i] << 8);
            last = words[to];
        }
        at += count * 2;
    }
    for (const field of BYTES) {
        for (let i = 0, to = field, last = 0; i < count; i++, to += VERTEX_BYTES) {
            bytes[to] = last = last + body[at + i] & 255;
        }
        at += count;
    }
}
function readIndices(body: Uint8Array, from: number, indices: Uint16Array | Uint32Array): void {
    const count = indices.length, isWide = indices.BYTES_PER_ELEMENT === 4;
    for (let i = 0, last = 0; i < count; i++) {
        const at = from + i, code = body[at] | body[at + count] << 8 | (isWide ? body[at + count * 2] << 16 | body[at + count * 3] << 24 : 0);
        indices[i] = last + step(code);
        last = indices[i];
    }
}
/** First all palette indices, then the order of wear and then the open sky, two texels per byte. */
function readTexels(body: Uint8Array, from: number, width: number, picture: Uint8Array): void {
    const count = picture.length / 2;
    for (let i = 0, wear = from + count, sky = wear + count / 2; i < count; i++) {
        const shift = (i & 1) * 4, above = i < width ? 0 : picture[(i - width) * 2 + 1];
        picture[i * 2] = body[from + i];
        picture[i * 2 + 1] = ((body[wear + (i >> 1)] >> shift) + (above >> 4) & 15) << 4 | (body[sky + (i >> 1)] >> shift) + above & 15;
    }
}
