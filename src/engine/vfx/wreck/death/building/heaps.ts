import { VOXEL } from "../../units";
import { burnt } from "../../../core/pieces/LoosePiece";
import { HEAP_MODELS } from "../../pieces/DebrisTypes";
import type { WreckTools } from "../../WreckTools";
import { getSinge } from "../blow";
import type { BuildingDeath } from "../BuildingCollapse";
const TILE = 256;
const KEEP_SECONDS = 172;
/** Rubble is about so high compared to the building it is from, and the highest models of it in world units. */
const RUBBLE_SHARE = 0.2;
const FULL_HEIGHT = 150;
/** Share of a heap that is in the ground at most. */
const DEEPEST = 0.55;
/** Things lie between its stones and not on the highest of them. */
const MOUND_SHARE = 0.62;
/** Of what the game itself shows as a ruin, in world units. */
const RUIN_HEIGHT = 34;
/**
 * Rubble that covers the ground where a building stood.
 * @param height Of the building, in voxels
 * @param seconds In which it grows, while the building comes down on it
 */
export function pileUp(tools: WreckTools, death: BuildingDeath, height: number, seconds: number): void {
    const { solids } = tools, { x, z, width, depth, leavesRuin, load } = death;
    if (load) {
        return;
    }
    const middle = { x: x + width / 2, z: z + depth / 2, halfX: width / 2, halfZ: depth / 2, seconds, keep: KEEP_SECONDS };
    if (leavesRuin) {
        solids.raiseMound({ ...middle, height: RUIN_HEIGHT });
        return;
    }
    const share = Math.max(1 - DEEPEST, Math.min(1, (height * VOXEL * RUBBLE_SHARE) / FULL_HEIGHT));
    leaveHeaps(tools, death, TILE / 2, 1, { rise: seconds, deep: 1 - share });
    // A second layer closes the gaps between four tiles and makes the middle higher.
    leaveHeaps(tools, death, TILE, tools.ctx.amount(1), { rise: seconds, deep: (1 - share) * 0.6 });
    solids.raiseMound({ ...middle, height: FULL_HEIGHT * share * MOUND_SHARE });
}
/**
 * One heap per tile.
 * @param start Distance of the first ones from the edge
 * @param share Of the tiles that get one
 */
export function leaveHeaps({ ctx: { random, decals, ground, palette }, rubble }: WreckTools, death: BuildingDeath, start: number, share: number,
    { rise = 0, deep = 0 } = {}): void {
    const { x: left, z: top, width, depth, fabric } = death, singe = getSinge(death);
    const sprite = rubble.heaps[fabric], models = singe ? burnt(HEAP_MODELS[fabric], singe) : HEAP_MODELS[fabric];
    for (let dx = start; dx < width; dx += TILE) {
        for (let dz = start; dz < depth; dz += TILE) {
            const x = left + dx + random.spread(26);
            const z = top + dz + random.spread(26);
            if (random.chance(share) && !ground.isWater(x, z)) {
                decals.add({
                    sprite, image: random.int(0, sprite.variants - 1), palette: palette.row("master"),
                    x, y: ground.groundY(x, z), z, seconds: KEEP_SECONDS + random.spread(24), models, rise, deep,
                });
            }
        }
    }
}
