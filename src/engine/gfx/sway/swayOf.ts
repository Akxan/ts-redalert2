import { TREE_GIVE } from "./sway";
/** How something gives way to the wind. */
export interface Sway {
    /** World place of its foot */
    readonly x: number;
    readonly z: number;
    /** Between 0 and 1: the share of its height that the top of a tree moves in a gale. Below 0: something stiff that only shakes, by so many pixels. */
    readonly give: number;
    /** Only for the shadow of a tree: rows of the tree itself. */
    readonly height?: number;
}
interface MapThing {
    readonly name?: string;
    readonly rules: { readonly name: string };
    readonly tile: { readonly rx: number; readonly ry: number };
}
const TILE = 256;
/** The first pattern that fits counts. Walls, rocks and everything else stand firm. */
const GIVES: readonly (readonly [pattern: RegExp, give: number])[] = [
    [/^TREE/i, TREE_GIVE],
    [/BUSH|CACT|PLANT/i, 0.12],
    [/^(POLE|TRFF|SIGN|LT\d)/i, -1.6],
    [/^(CAFNC|FENCE)/i, -1.3],
    [/^(BOXES|CAMISC|CRAT|PALET)/i, -0.7],
];
/** @returns `undefined` for what no wind can move */
export function swayOf({ rules: { name }, tile }: MapThing): Sway | undefined {
    const found = GIVES.find(([pattern]) => pattern.test(name));
    return found && { x: (tile.rx + 0.5) * TILE, z: (tile.ry + 0.5) * TILE, give: found[1] };
}
