/** The two channels of a pack picture that the renderer needs, in several sizes. */
export interface PackPicture {
    /** Of the first size. */
    width: number;
    height: number;
    /** Palette index and order of wear with open sky, two bytes per texel. Each size is half as large as the one before. */
    levels: Uint8Array[];
}
const TEAM_FIRST = 16;
const TEAM_LAST = 31;
/**
 * @param full Two bytes per texel
 * @param count Number of sizes in which the pictures of the models do not run into each other
 * @param skip So many of the largest sizes are left out
 */
export function createSizes(full: Uint8Array, width: number, height: number, count: number, skip = 0): PackPicture {
    const levels = [full];
    for (let i = 1; i < count; i++) {
        levels.push(halve(levels[i - 1], width >> i - 1, height >> i - 1));
    }
    const left = Math.min(skip, count - 1);
    return { width: width >> left, height: height >> left, levels: levels.slice(left) };
}
/**
 * Takes the most common index of every four texels. Of two equally common ones a solid one beats a hole and the darker
 * one the lighter, so that thin bars and seams stay.
 */
export function halve(full: Uint8Array, width: number, height: number): Uint8Array {
    const w = width >> 1, h = height >> 1, out = new Uint8Array(w * h * 2);
    for (let y = 0, to = 0; y < h; y++) {
        for (let x = 0, a = y * width * 4; x < w; x++, a += 4, to += 2) {
            const b = a + 2, c = a + width * 2, d = c + 2, first = full[a];
            // Most of them are of one colour.
            const best = first === full[b] && first === full[c] && first === full[d] ? a : findBest(full, a, b, c, d);
            out[to] = full[best];
            out[to + 1] = full[best + 1];
        }
    }
    return out;
}
function findBest(full: Uint8Array, a: number, b: number, c: number, d: number): number {
    const ia = full[a], ib = full[b], ic = full[c], id = full[d];
    let best = a, count = 1 + Number(ib === ia) + Number(ic === ia) + Number(id === ia);
    const look = (at: number, index: number, own: number): void => {
        if (own > count || own === count && rank(index) < rank(full[best])) {
            best = at;
            count = own;
        }
    };
    look(b, ib, 1 + Number(ia === ib) + Number(ic === ib) + Number(id === ib));
    look(c, ic, 1 + Number(ia === ic) + Number(ib === ic) + Number(id === ic));
    look(d, id, 1 + Number(ia === id) + Number(ib === id) + Number(ic === id));
    return best;
}
function rank(index: number): number {
    return index === 0 ? 256 : index >= TEAM_FIRST && index <= TEAM_LAST ? TEAM_FIRST + TEAM_LAST - index : index;
}
