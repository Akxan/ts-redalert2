/** All planes of a picture as indices into its colours. */
export interface SheetPixels {
    width: number;
    height: number;
    indices: Uint8Array;
    colors: Uint32Array;
}
/**
 * Reads an indexed PNG byte by byte: the planes need the indices themselves, and some browsers change the pixels of a
 * canvas a little against being recognised. Only 8 bits, no interlacing.
 */
export async function readSheet(file: ArrayBuffer): Promise<SheetPixels> {
    const bytes = new Uint8Array(file), view = new DataView(file), colors = new Uint32Array(256);
    let width = 0, height = 0;
    const parts: Uint8Array[] = [];
    for (let at = 8; at + 8 < bytes.length;) {
        const length = view.getUint32(at), type = String.fromCharCode(...bytes.subarray(at + 4, at + 8)), data = bytes.subarray(at + 8, at + 8 + length);
        if (type === 'IHDR') {
            width = view.getUint32(at + 8);
            height = view.getUint32(at + 12);
            if (data[8] !== 8 || data[9] !== 3 || data[12] !== 0) {
                throw new Error('A loading picture must be an indexed PNG with 8 bits');
            }
        }
        else if (type === 'PLTE') {
            for (let i = 0; i * 3 < length; i++) {
                colors[i] = (0xff000000 | (data[i * 3 + 2] << 16) | (data[i * 3 + 1] << 8) | data[i * 3]) >>> 0;
            }
        }
        else if (type === 'IDAT') {
            parts.push(data);
        }
        at += length + 12;
    }
    if (!width) {
        throw new Error('The loading picture is not a PNG');
    }
    const stream = new Blob(parts as BlobPart[]).stream().pipeThrough(new DecompressionStream('deflate'));
    return { width, height, indices: unfilter(new Uint8Array(await new Response(stream).arrayBuffer()), width, height), colors };
}
/** Undoes the filters of the lines. */
function unfilter(raw: Uint8Array, width: number, height: number): Uint8Array {
    if (raw.length !== (width + 1) * height) {
        throw new Error('The loading picture is damaged');
    }
    const out = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        const from = y * (width + 1), to = y * width, filter = raw[from];
        for (let x = 0; x < width; x++) {
            const left = x ? out[to + x - 1] : 0, up = y ? out[to + x - width] : 0, corner = x && y ? out[to + x - width - 1] : 0;
            out[to + x] = raw[from + 1 + x] + (filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? up : filter === 3 ? (left + up) >> 1 : paeth(left, up, corner));
        }
    }
    return out;
}
function paeth(left: number, up: number, corner: number): number {
    const guess = left + up - corner, toLeft = Math.abs(guess - left), toUp = Math.abs(guess - up), toCorner = Math.abs(guess - corner);
    return toLeft <= toUp && toLeft <= toCorner ? left : toUp <= toCorner ? up : corner;
}
