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
/** Of two equally common colours the one with the lower rank stays: holes come last, light tones after dark ones. */
const RANKS = Uint16Array.from({ length: 256 }, (_, index) => index === 0 ? 256 : index >= TEAM_FIRST && index <= TEAM_LAST ? TEAM_FIRST + TEAM_LAST - index : index);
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
export function unfilter(raw: Uint8Array, width: number, height: number): Uint8Array {
    const stride = width * 3, out = new Uint8Array(width * height * 2);
    if (raw.length !== (stride + 1) * height) {
        throw new Error('The picture of the pack is damaged');
    }
    for (let y = 0, to = 0; y < height; y++) {
        const start = y * (stride + 1) + 1, end = start + stride, filter = raw[start - 1];
        // Our packs are written without filters: such a line is ready.
        if (filter) {
            undoFilter(raw, start, stride, y > 0, filter);
        }
        for (let from = start; from < end; from += 3, to += 2) {
            out[to] = raw[from];
            out[to + 1] = raw[from + 1];
        }
    }
    return out;
}
function undoFilter(raw: Uint8Array, start: number, stride: number, hasAbove: boolean, filter: number): void {
    const above = start - stride - 1;
    for (let i = 0; i < stride; i++) {
        const left = i >= 3 ? raw[start + i - 3] : 0;
        const up = hasAbove ? raw[above + i] : 0;
        const corner = hasAbove && i >= 3 ? raw[above + i - 3] : 0;
        raw[start + i] += filter === 1 ? left : filter === 2 ? up : filter === 3 ? (left + up) >> 1 : paeth(left, up, corner);
    }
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
    const w = width >> 1, h = height >> 1, out = new Uint8Array(w * h * 2), line = width * 2;
    for (let y = 0, to = 0; y < h; y++) {
        for (let x = 0, a = y * 2 * line; x < w; x++, a += 4, to += 2) {
            const b = a + 2, c = a + line, d = c + 2;
            const first = full[a], second = full[b], third = full[c], fourth = full[d];
            let best = a;
            // Most fours are of one colour.
            if (first !== second || first !== third || first !== fourth) {
                const ab = first === second ? 1 : 0, ac = first === third ? 1 : 0, ad = first === fourth ? 1 : 0;
                const bc = second === third ? 1 : 0, bd = second === fourth ? 1 : 0, cd = third === fourth ? 1 : 0;
                // How often it is there counts most, then its rank; of two alike the first one stays.
                let worth = (ab + ac + ad) * 512 - RANKS[first];
                const ofB = (ab + bc + bd) * 512 - RANKS[second];
                if (ofB > worth) {
                    best = b;
                    worth = ofB;
                }
                const ofC = (ac + bc + cd) * 512 - RANKS[third];
                if (ofC > worth) {
                    best = c;
                    worth = ofC;
                }
                if ((ad + bd + cd) * 512 - RANKS[fourth] > worth) {
                    best = d;
                }
            }
            out[to] = full[best];
            out[to + 1] = full[best + 1];
        }
    }
    return out;
}
