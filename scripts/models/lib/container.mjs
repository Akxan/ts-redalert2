// A finished pack as one file, <name>.pack: four letters, the length of its content, and the content deflated. Vertices and
// indices are written as differences to the one before, their bytes in columns, the picture as planes. That way they need a tenth
// and two thirds of the space of plain files. The game reads it with src/engine/view3d/model/unseal.ts.
//
// Content: length of the JSON (4 bytes) and the JSON; five columns of words (x, y, z, u, v; first all low, then all high bytes) and
// six of bytes (part, kind, normal, sway); the indices in 2 or 4 columns; per texel the palette index, then the order of wear and
// the open sky in half a byte each, as the difference to the texel above.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { readPng } from './png.mjs';

export const ENDING = '.pack';
const LETTERS = 'MPK1', HEAD = 8, SIZE = 16, WORDS = [0, 2, 4, 12, 14], BYTES = [6, 7, 8, 9, 10, 11];
const zigzag = (d) => (d << 1) ^ (d >> 31), short = (v) => (v << 16) >> 16;

// json: text, bin: vertices of 16 bytes and indices, picture: { width, height, data } with three bytes per texel
export function seal({ json, bin, picture: { width, height, data } }) {
    const text = Buffer.from(json), { vertices, indices, atlas } = JSON.parse(json), wide = vertices > 65535 ? 4 : 2, texels = width * height, start = vertices * SIZE;
    if (atlas[0] !== width || atlas[1] !== height || texels % 2) throw new Error(`a picture of ${width} x ${height} does not fit to the index, which says ${atlas.join(' x ')}`);
    const body = Buffer.alloc(4 + text.length + start + indices * wide + texels * 2), view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    let at = body.writeUInt32LE(text.length), last = 0;
    at += text.copy(body, at);
    for (const field of WORDS) {
        last = 0;
        for (let i = 0; i < vertices; i++) { const v = view.getInt16(i * SIZE + field, true), d = zigzag(short(v - last)); body[at + i] = d; body[at + vertices + i] = d >> 8; last = v; }
        at += vertices * 2;
    }
    for (const field of BYTES) {
        last = 0;
        for (let i = 0; i < vertices; i++) { const v = bin[i * SIZE + field]; body[at + i] = v - last; last = v; }
        at += vertices;
    }
    last = 0;
    for (let i = 0; i < indices; i++) {
        const v = wide === 4 ? view.getUint32(start + i * 4, true) : view.getUint16(start + i * 2, true), d = zigzag(wide === 4 ? v - last : short(v - last));
        for (let k = 0; k < wide; k++) body[at + k * indices + i] = d >> (8 * k);
        last = v;
    }
    at += indices * wide;
    for (let i = 0; i < texels; i++) {
        const made = data[i * 3 + 1], above = i < width ? 0 : data[(i - width) * 3 + 1], half = (i & 1) * 4, to = at + texels + (i >> 1);
        body[at + i] = data[i * 3];
        body[to] |= (((made >> 4) - (above >> 4)) & 15) << half;
        body[to + texels / 2] |= ((made - above) & 15) << half;
    }
    const head = Buffer.alloc(HEAD);
    head.write(LETTERS, 'latin1');
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, deflateSync(body, { level: 9, memLevel: 9 })]);
}

export const isSealed = (file) => file.length > HEAD && Buffer.from(file.buffer, file.byteOffset, 4).toString('latin1') === LETTERS;
// The index alone, which costs next to nothing.
export function readIndex(file) {
    if (!isSealed(file)) throw new Error('this is no model pack');
    const body = inflateSync(file.subarray(HEAD));
    return JSON.parse(body.toString('utf8', 4, 4 + body.readUInt32LE(0)));
}
export function unseal(file) {
    if (!isSealed(file)) throw new Error('this is no model pack');
    const body = inflateSync(file.subarray(HEAD)), length = body.readUInt32LE(0), json = body.toString('utf8', 4, 4 + length), { vertices, indices, atlas: [width, height] } = JSON.parse(json);
    const wide = vertices > 65535 ? 4 : 2, start = vertices * SIZE, texels = width * height, bin = Buffer.alloc(start + indices * wide), data = new Uint8Array(texels * 3);
    let at = 4 + length, last = 0;
    if (body.length !== at + bin.length + texels * 2 || body.length !== file.readUInt32LE(4)) throw new Error('this model pack is damaged');
    const back = (d) => (d >>> 1) ^ -(d & 1);
    for (const field of WORDS) {
        last = 0;
        for (let i = 0; i < vertices; i++) bin.writeInt16LE((last = short(last + back(body[at + i] | (body[at + vertices + i] << 8)))), i * SIZE + field);
        at += vertices * 2;
    }
    for (const field of BYTES) {
        last = 0;
        for (let i = 0; i < vertices; i++) bin[i * SIZE + field] = last = (last + body[at + i]) & 255;
        at += vertices;
    }
    last = 0;
    for (let i = 0; i < indices; i++) {
        let d = 0;
        for (let k = 0; k < wide; k++) d |= body[at + k * indices + i] << (8 * k);
        last += back(d);
        if (wide === 4) bin.writeUInt32LE(last, start + i * 4); else bin.writeUInt16LE((last &= 65535), start + i * 2);
    }
    at += indices * wide;
    for (let i = 0; i < texels; i++) {
        const half = (i & 1) * 4, from = at + texels + (i >> 1), above = i < width ? 0 : data[(i - width) * 3 + 1];
        data[i * 3] = body[at + i];
        data[i * 3 + 1] = ((((body[from] >> half) + (above >> 4)) & 15) << 4) | (((body[from + texels / 2] >> half) + above) & 15);
    }
    return { json, bin, picture: { width, height, data } };
}
// A pack of a folder, also one of the three plain files that older tools have written.
export function readPack(folder, name) {
    const file = join(folder, name + ENDING), plain = (ending) => readFileSync(join(folder, `${name}.${ending}`));
    if (existsSync(file)) return { name, ...unseal(readFileSync(file)) };
    if (!existsSync(join(folder, `${name}.json`))) throw new Error(`${file}: there is no such pack yet, build it or use --fresh`);
    return { name, json: plain('json').toString('utf8'), bin: plain('bin'), picture: readPng(plain('png')) };
}
