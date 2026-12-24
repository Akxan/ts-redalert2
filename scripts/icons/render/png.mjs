import { deflateSync, inflateSync } from 'node:zlib';

const crcTable = Int32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return c;
});
const crc = (bytes) => {
    let c = -1;
    for (const b of bytes) {
        c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
    }
    return (c ^ -1) >>> 0;
};
const chunk = (type, data) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    out.set(data, 8);
    out.writeUInt32BE(crc(out.subarray(4, data.length + 8)), data.length + 8);
    return out;
};

/** RGB picture (3 bytes per pixel) as a PNG file. */
export function encodePng(width, height, rgb) {
    const line = width * 3;
    const raw = Buffer.alloc((line + 1) * height);
    for (let y = 0; y < height; y++) {
        const row = y * (line + 1);
        // Filter "up": good enough for painted pictures and quick.
        raw[row] = y ? 2 : 0;
        for (let i = 0; i < line; i++) {
            raw[row + 1 + i] = y ? rgb[y * line + i] - rgb[(y - 1) * line + i] : rgb[i];
        }
    }
    const head = Buffer.alloc(13);
    head.writeUInt32BE(width, 0);
    head.writeUInt32BE(height, 4);
    head.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', head),
        chunk('IDAT', deflateSync(raw, { level: 6 })),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

/** Reads the files written by `encodePng`. */
export function decodePng(file) {
    const width = file.readUInt32BE(16);
    const height = file.readUInt32BE(20);
    const parts = [];
    for (let at = 8; at < file.length;) {
        const length = file.readUInt32BE(at);
        if (file.toString('latin1', at + 4, at + 8) === 'IDAT') {
            parts.push(file.subarray(at + 8, at + 8 + length));
        }
        at += length + 12;
    }
    const raw = inflateSync(Buffer.concat(parts));
    const line = width * 3;
    const rgb = new Uint8Array(line * height);
    for (let y = 0; y < height; y++) {
        for (let i = 0; i < line; i++) {
            rgb[y * line + i] = raw[y * (line + 1) + 1 + i] + (y ? rgb[(y - 1) * line + i] : 0);
        }
    }
    return { width, height, rgb };
}
