import { Coords } from "@/game/Coords";
import { viewFrame } from "../core/ViewFrame";
import type { ViewWindow } from "../core/ViewWindow";
import type { VfxRandom } from "../core/VfxRandom";
export interface Place {
    x: number;
    z: number;
}
const UNITS_PER_PIXEL = Coords.LEPTONS_PER_TILE / Coords.ISO_TILE_SIZE;
/** What lies at a point of the view, on the plane of height 0. Points are given in screen pixels at zoom 1. */
export function toPlace(mapX: number, mapY: number, place: Place = { x: 0, z: 0 }): Place {
    return viewFrame.toPlace(mapX, mapY, place);
}
/**
 * What lies at a point of the classic view, for tables that are stored along its axes. They stay as they are when the
 * camera turns.
 */
export function toClassicPlace(mapX: number, mapY: number, place: Place = { x: 0, z: 0 }): Place {
    place.x = (mapY + mapX / 2) * UNITS_PER_PIXEL;
    place.z = (mapY - mapX / 2) * UNITS_PER_PIXEL;
    return place;
}
/**
 * A way over the ground in pixels, seen from straight above with the classic view's right to the right. Patterns that lie
 * on the ground are made of it (`toPlane` in the shaders), so that they turn with the ground and not with the screen.
 */
export function toGroundPixels(x: number, z: number): { x: number; y: number } {
    return { x: (x - z) / UNITS_PER_PIXEL, y: (x + z) / UNITS_PER_PIXEL };
}
/** A way over the ground as it is seen now, in pixels of the screen at zoom 1, y down. */
export function toViewPixels(x: number, z: number): { x: number; y: number } {
    return { x: viewFrame.toScreenX(x, z), y: viewFrame.toScreenY(x, 0, z) };
}
/** The direction of a wind in the same picture, with length 1. @param direction Radians in the world */
export function toGroundAxis(direction: number): { x: number; y: number } {
    const { x, y } = toGroundPixels(Math.cos(direction), Math.sin(direction));
    const length = Math.hypot(x, y);
    return { x: x / length, y: y / length };
}
/** Somewhere on the screen. @param reach 1 = up to the edge of the view */
export function pickPlace(view: ViewWindow, random: VfxRandom, reach: number): Place {
    return toPlace(view.centerX + random.spread(view.halfWidth * reach), view.centerY + random.spread(view.halfHeight * reach));
}
/** True for a tank that poses as a tree. No effect may give it away. */
export function isPosing(unit: any): boolean {
    return !!unit.disguiseTrait?.hasTerrainDisguise();
}
