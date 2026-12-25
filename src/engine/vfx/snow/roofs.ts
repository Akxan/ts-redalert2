import type { VfxContext } from "../core/VfxContext";
import { coverOf, type SnowCover } from "./covers";
/** Where the snow of a building lies: a box in the world, its upper side is the roof. */
export interface Roof {
    x: number;
    z: number;
    halfX: number;
    halfZ: number;
    top: number;
    cover: SnowCover;
}
/** Height of the roof, as a share of the model, where the match does not tell it: masts and chimneys stand higher. */
const USUAL = 0.6;
/** Finds the roof of a building of the match. Writes to `roof`. @returns False without a model, or if less than `least` snow lies there */
export function readRoof(ctx: VfxContext, building: any, least: number, roof: Roof): boolean {
    const cover = building.isSpawned ? coverOf(ctx, building) : undefined, figure = cover && cover.snow > least ? ctx.models.find(building) : undefined;
    if (!figure) {
        return false;
    }
    const { place, scale, model: { def: { bounds } } } = figure, high = place.y + bounds[4] * scale;
    roof.cover = cover!;
    roof.halfX = (bounds[3] - bounds[0]) * scale / 2;
    roof.halfZ = (bounds[5] - bounds[2]) * scale / 2;
    roof.x = place.x + bounds[0] * scale + roof.halfX;
    roof.z = place.z + bounds[2] * scale + roof.halfZ;
    const told = ctx.ground.roofY(roof.x, roof.z);
    roof.top = told > place.y ? Math.min(told, high) : place.y + (high - place.y) * USUAL;
    return true;
}
export function createRoof(): Roof {
    return { x: 0, z: 0, halfX: 0, halfZ: 0, top: 0, cover: { snow: 0, most: 0, shake: () => { } } };
}
