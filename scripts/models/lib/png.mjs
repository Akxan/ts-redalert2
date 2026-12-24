// Just enough PNG: RGB with 8 bits, without colour profile.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
};
// data: width * height * 3 bytes
export function writePng(width, height, data) {
    const head = Buffer.alloc(13), row = width * 3, raw = Buffer.alloc((row + 1) * height);
    head.writeUInt32BE(width, 0);
    head.writeUInt32BE(height, 4);
    head.set([8, 2, 0, 0, 0], 8);
    for (let y = 0; y < height; y++) raw.set(data.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
    return Buffer.concat([SIGNATURE, chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// Reads what writePng wrote.
export function readPng(bytes) {
    const png = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), width = png.readUInt32BE(16), height = png.readUInt32BE(20), row = width * 3;
    if (!png.subarray(0, 8).equals(SIGNATURE) || png[24] !== 8 || png[25] !== 2) throw new Error('not an RGB picture with 8 bits');
    const parts = [];
    for (let at = 8; at < png.length;) {
        const size = png.readUInt32BE(at);
        if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + size));
        at += size + 12;
    }
    const raw = inflateSync(Buffer.concat(parts)), data = new Uint8Array(row * height);
    for (let y = 0; y < height; y++) {
        if (raw[y * (row + 1)] !== 0) throw new Error('only unfiltered rows are read');
        data.set(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)), y * row);
    }
    return { width, height, data };
}
