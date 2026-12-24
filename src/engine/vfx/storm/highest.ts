import { Vector3 } from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { walkHull } from "../chrono/modelCubes";
import type { ModelPlaces } from "../core/ModelPlaces";
import type { VfxContext } from "../core/VfxContext";
const TILE = 256;
/** How far a bolt goes aside for something high, and how much height every unit of that way costs. */
const REACH = 230;
const COST = 0.7;
/** What is lower than this above the ground does not attract it. */
const LEAST = 44;
const STEP = 24;
const foot = new Vector3();
/** Where a bolt goes. */
export interface Goal {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** The ground below it. */
    readonly floor: number;
    /** Half the width of what stands there, 0 = the bare ground, and the middle of that. */
    readonly girth: number;
    readonly footX: number;
    readonly footZ: number;
}
/** The match knows the cell that a bolt hits. In that place it goes into the highest tip, as real ones do. @param y Of the ground */
export function findGoal(ctx: VfxContext, map: any, x: number, y: number, z: number): Goal {
    const { models } = ctx as VfxContext & { models: ModelPlaces }, seen: object[] = [];
    let goal: Goal = { x, y, z, floor: y, girth: 0, footX: x, footZ: z }, best = LEAST;
    for (let i = 0; models.isShown && i < 9; i++) {
        const tile = map.tiles.getByMapCoords(Math.floor(x / TILE) + i % 3 - 1, Math.floor(z / TILE) + Math.floor(i / 3) - 1);
        for (const object of tile ? map.tileOccupation.getObjectsOnTile(tile) : []) {
            const figure: Figure | undefined = seen.includes(object) ? undefined : models.find(object);
            seen.push(object);
            if (!figure?.isInView || !figure.isVisible || figure.built < 1) {
                continue;
            }
            const { bounds } = figure.model.def, girth = Math.max(18, Math.min(bounds[3] - bounds[0], bounds[5] - bounds[2]) / 2 * figure.scale);
            foot.set((bounds[0] + bounds[3]) / 2, 0, (bounds[2] + bounds[5]) / 2).multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place);
            walkHull(figure, STEP, ({ x: tx, y: ty, z: tz }) => {
                const aside = Math.hypot(tx - x, tz - z), worth = ty - y - aside * COST;
                if (worth > best && aside < REACH) {
                    best = worth;
                    goal = { x: tx, y: ty, z: tz, floor: y, girth, footX: foot.x, footZ: foot.z };
                }
            });
        }
    }
    return goal;
}
