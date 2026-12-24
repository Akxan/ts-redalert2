import { Coords } from "@/game/Coords";
import type { GroundModel } from "../core/GroundModel";
import type { HasTree } from "./WindGrid";
const TILE = Coords.LEPTONS_PER_TILE;
const TREE = /^tree/i;
/** The parts of a tree of the match that matter. */
interface Tree {
    name?: string;
    isTerrain?(): boolean;
    position?: { worldPosition?: { x: number; z: number } };
}
/** Where trees stand on the map, for the wind that they slow down. */
export class Woods {
    private readonly trees: Uint8Array;
    /** Whether there is a tree on a tile. */
    readonly has: HasTree;
    constructor(private readonly ground: Pick<GroundModel, "width" | "height">, getAllObjects: () => Tree[]) {
        const { width, height } = ground;
        this.trees = new Uint8Array(width * height);
        for (const tree of getAllObjects()) {
            const at = this.find(tree);
            if (at >= 0) {
                this.trees[at] = 1;
            }
        }
        this.has = (column, row) => column >= 0 && row >= 0 && column < width && row < height && this.trees[row * width + column] > 0;
    }
    /** @returns Whether that makes a difference */
    fell(tree: Tree): boolean {
        const at = this.find(tree), wasThere = at >= 0 && this.trees[at] > 0;
        if (wasThere) {
            this.trees[at] = 0;
        }
        return wasThere;
    }
    private find(tree: Tree): number {
        const place = tree.isTerrain?.() && TREE.test(tree.name ?? "") ? tree.position?.worldPosition : undefined;
        if (!place) {
            return -1;
        }
        const column = Math.floor(place.x / TILE), row = Math.floor(place.z / TILE), { width, height } = this.ground;
        return column >= 0 && row >= 0 && column < width && row < height ? row * width + column : -1;
    }
}
