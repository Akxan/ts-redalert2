/** The two channels of a pack picture that the renderer needs, in full and in half size. */
export interface PackPicture {
    width: number;
    height: number;
    /** Palette index and order of wear with open sky, two bytes per texel. */
    full: Uint8Array;
    half: Uint8Array;
}
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const TEAM_FIRST = 16;
const TEAM_LAST = 31;
/**
 * Reads the PNG of a pack byte by byte. A canvas would do it faster, but some browsers change its pixels a little
 * against being recognised, and here every byte counts. Only 8 bit RGB without interlacing.
 */
export async function readPackPicture(file: ArrayBuffer): Promise<PackPicture> {
    const bytes = new Uint8Array(file), view = new DataView(file);
    if (SIGNATURE.some((byte, i) => bytes[i] !== byte)) {
        throw new Error('The picture of the pack is not a PNG');
    }
    let width = 0, height = 0;
    const parts: Uint8Array[] = [];
    for (let at = 8; at < bytes.length;) {
        const length = view.getUint32(at), type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
        if (type === 'IHDR') {
            width = view.getUint32(at + 8);
            height = view.getUint32(at + 12);
            if (bytes[at + 16] !== 8 || bytes[at + 17] !== 2 || bytes[at + 20] !== 0) {
                throw new Error('The picture of the pack must be plain RGB with 8 bits');
            }
        }
        else if (type === 'IDAT') {
            parts.push(bytes.subarray(at + 8, at + 8 + length));
        }
        at += length + 12;
    }
    const stream = new Blob(parts as BlobPart[]).stream().pipeThrough(new DecompressionStream('deflate'));
    const full = unfilter(new Uint8Array(await new Response(stream).arrayBuffer()), width, height);
    return { width, height, full, half: halve(full, width, height) };
}
/** Undoes the filters of the lines and keeps red and green. */
function unfilter(raw: Uint8Array, width: number, height: number): Uint8Array {
    const stride = width * 3, out = new Uint8Array(width * height * 2);
    if (raw.length !== (stride + 1) * height) {
        throw new Error('The picture of the pack is damaged');
    }
    for (let y = 0; y < height; y++) {
        const start = y * (stride + 1) + 1, above = start - stride - 1, filter = raw[start - 1];
        for (let i = 0; i < stride; i++) {
            const left = i >= 3 ? raw[start + i - 3] : 0;
            const up = y ? raw[above + i] : 0;
            const corner = y && i >= 3 ? raw[above + i - 3] : 0;
            raw[start + i] += filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? up
                : filter === 3 ? (left + up) >> 1 : paeth(left, up, corner);
        }
        for (let x = 0, to = y * width * 2; x < width; x++, to += 2) {
            out[to] = raw[start + x * 3];
            out[to + 1] = raw[start + x * 3 + 1];
        }
    }
    return out;
}
function paeth(left: number, up: number, corner: number): number {
    const guess = left + up - corner;
    const toLeft = Math.abs(guess - left), toUp = Math.abs(guess - up), toCorner = Math.abs(guess - corner);
    return toLeft <= toUp && toLeft <= toCorner ? left : toUp <= toCorner ? up : corner;
}
/**
 * Takes the most common index of every four texels. Of two equally common ones a solid one beats a hole and the darker
 * one the lighter, so that thin bars and seams stay.
 */
export function halve(full: Uint8Array, width: number, height: number): Uint8Array {
    const w = width >> 1, h = height >> 1, out = new Uint8Array(w * h * 2);
    const four = [0, 0, 0, 0];
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const first = (y * 2 * width + x * 2) * 2;
            four[0] = first;
            four[1] = first + 2;
            four[2] = first + width * 2;
            four[3] = first + width * 2 + 2;
            let best = four[0], bestCount = 0;
            for (const a of four) {
                let count = 0;
                for (const b of four) {
                    count += full[a] === full[b] ? 1 : 0;
                }
                if (count > bestCount || count === bestCount && rank(full[a]) < rank(full[best])) {
                    best = a;
                    bestCount = count;
                }
            }
            out[(y * w + x) * 2] = full[best];
            out[(y * w + x) * 2 + 1] = full[best + 1];
        }
    }
    return out;
}
function rank(index: number): number {
    return index === 0 ? 256 : index >= TEAM_FIRST && index <= TEAM_LAST ? TEAM_FIRST + TEAM_LAST - index : index;
}
