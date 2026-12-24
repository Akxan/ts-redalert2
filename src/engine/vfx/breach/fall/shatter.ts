import type { VfxRandom } from '../../core/VfxRandom';
import { splitStone, type Stone, weighStone } from './Stone';
/** Smaller splinters than this are not worth a stone, in cubic world units. A cube of a metre has 134,000. */
const LEAST = 5200;
/** Share of the blocks without a flaw, which stay whole unless they are huge, and of those that are full of fissures. */
const SOUND = 0.24, ROTTEN = 0.34;
/** Largest pieces of each kind, as shares of the largest one of a usual block. */
const SOUND_SIZE = [2.2, 3.4] as const, USUAL_SIZE = [0.3, 1.1] as const, ROTTEN_SIZE = [0.05, 0.22] as const;
/** How unlike the pieces of a single block are: factor on the size at which one of them does not break any more. */
const UNLIKE = 1.15;
/** How far beside the middle a block breaks, as a share of its half length: one large piece and some small ones, seldom two halves. */
const ASIDE = 0.62;
/** Pieces of a usual block and of one full of fissures, at most. */
const PIECES = 4, ROTTEN_PIECES = 8;
/** What is left of the length of such a piece: the rest is ground to grit, which the heap is made of. */
const LEFT = [0.86, 1] as const, ROTTEN_LEFT = [0.4, 0.86] as const;
/**
 * Fissures right through a block, so that it falls apart when it hits the ground. Rock does not break into equal pieces:
 * one block stays whole, its neighbour is nothing but splinters, and every size between them is there.
 * @param largest Volume of the largest pieces of a usual block
 */
export function shatter(block: Stone, random: VfxRandom, largest: number): Stone[] {
    const luck = random.next(), isRotten = luck > 1 - ROTTEN, most = isRotten ? ROTTEN_PIECES : PIECES;
    const [least, greatest] = luck < SOUND ? SOUND_SIZE : isRotten ? ROTTEN_SIZE : USUAL_SIZE, limit = largest * random.range(least, greatest), [smaller, larger] = isRotten ? ROTTEN_LEFT : LEFT;
    const parts: Stone[] = [], open = [block];
    for (let part = open.shift(); part; part = open.shift()) {
        const { volume, x, y, z } = weighStone(part);
        if (parts.length + open.length + 1 >= most || volume < limit * Math.exp(random.spread(UNLIKE))) {
            const left = block === part ? 1 : random.range(smaller, larger);
            volume * left ** 3 > LEAST && parts.push(left < 1 ? shrink(part, left, x, y, z) : part);
            continue;
        }
        const [nx, ny, nz, half] = findLength(part, x, y, z, random), aside = random.spread(ASIDE) * half;
        open.push(...splitStone(part, nx, ny, nz, nx * x + ny * y + nz * z + aside));
    }
    return parts;
}
/** Across which way a stone breaks: it is the longest one, or a little aslant to it. */
function findLength(stone: Stone, x: number, y: number, z: number, random: VfxRandom): [nx: number, ny: number, nz: number, half: number] {
    let far = 0, nx = 1, ny = 0, nz = 0;
    for (const { points } of stone) {
        for (let i = 0; i < points.length; i += 3) {
            const dx = points[i] - x, dy = points[i + 1] - y, dz = points[i + 2] - z, way = Math.hypot(dx, dy, dz);
            if (way > far) {
                far = way;
                nx = dx;
                ny = dy;
                nz = dz;
            }
        }
    }
    // The furthest corner lies in the diagonal, but fissures follow the sides.
    const bent = [nx / far + random.spread(0.45), ny / far * 0.7 + random.spread(0.35), nz / far + random.spread(0.45)], size = Math.hypot(...bent) || 1;
    return [bent[0] / size, bent[1] / size, bent[2] / size, far * 0.6];
}
function shrink(stone: Stone, share: number, x: number, y: number, z: number): Stone {
    const middle = [x, y, z];
    return stone.map((facet) => ({ ...facet, points: facet.points.map((value, i) => middle[i % 3] + (value - middle[i % 3]) * share) }));
}
