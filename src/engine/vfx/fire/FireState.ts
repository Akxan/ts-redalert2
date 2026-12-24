import type { GrassField, GrassState } from "./grass/GrassField";
import type { TreeFires } from "./tree/TreeFires";
/** How a tree of the match looks right now. Trees that nothing has happened to have no state. */
export interface TreeState {
    /** Cell of the map. */
    readonly rx: number;
    readonly ry: number;
    /** 0 to 1, how much of it is in flames. */
    readonly burning: number;
    /** 0 = green, 1 = black without leaves. */
    readonly charred: number;
    /** 0 to 1, embers in what is left when the flames are out. */
    readonly glow: number;
    /** Unit vector along the axes of the map, the way it falls. 0, 0 while it stands. */
    readonly fallX: number;
    readonly fallZ: number;
    /** 0 = upright, 1 = lies on the ground. */
    readonly fall: number;
    /** What lay on the ground has gone to dust, the stump is still there. */
    readonly isStump: boolean;
}
/** What fire and shells have done to the trees and the grass, for everyone who draws them. Nobody outside may change it. */
export class FireState {
    /** Two bytes for each of the 4 x 4 cells of a tile: flames and burnt ground. */
    readonly grass: GrassState;
    constructor(private trees: TreeFires, grass: GrassField) {
        this.grass = grass;
    }
    /** @returns Undefined for a tree that is as it was at the start of the match, or where none ever was */
    treeAt(rx: number, ry: number): TreeState | undefined {
        return this.trees.at(rx, ry)?.tree;
    }
    /** All trees that burn, fall or have left a stump. */
    *changedTrees(): Iterable<TreeState> {
        for (const { tree } of this.trees.all) {
            yield tree;
        }
    }
}
