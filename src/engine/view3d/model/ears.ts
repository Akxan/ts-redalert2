import { isAround, type Piece, type PieceCutter } from './pieces';
/** By skeleton: a place in the middle of the right ear, in steps of a stored position from the joint of the head. */
const EARS: Readonly<Record<string, readonly [x: number, y: number, z: number]>> = {
    dog: [-6, 34, 13], cow: [-6, 6, 38], camel: [-10, 30, 18], bear: [-3, 33, 28], monkey: [3, 13, 32],
};
const SIDES = [['earL', -1], ['earR', 1]] as const;
/**
 * Makes the ears of animals parts of their own, so that they can lay them back. In the packs they belong to the head. A model
 * whose ears are not found keeps its head as it is.
 */
export function giveEars(cutter: PieceCutter): void {
    for (const def of Object.values(cutter.pack.index.models)) {
        const place = def.rig && EARS[def.rig], head = def.parts.findIndex(({ name }) => name === 'head');
        if (!place || head < 0) {
            continue;
        }
        const [x, y, z] = place, pieces = cutter.find(def, head);
        // The skull has them inside as well, but it reaches to the other side.
        const ears = SIDES.map(([, side]) => pieces.find((piece) => piece.low[2] * piece.high[2] > 0 && isAround(piece, [x, y, z * side])));
        if (ears.every((ear) => ear)) {
            SIDES.forEach(([name], i) => cutter.hang(def, ears[i]!.vertices, name, findRoot(ears[i]!), head));
        }
    }
}
/** The middle of where an ear grows out of the head. */
function findRoot({ low, high }: Piece): number[] {
    const isWide = high[2] - low[2] > high[1] - low[1], isRight = low[2] > 0;
    return [(low[0] + high[0]) / 2, isWide ? (low[1] + high[1]) / 2 : low[1], isWide ? isRight ? low[2] : high[2] : (low[2] + high[2]) / 2];
}
