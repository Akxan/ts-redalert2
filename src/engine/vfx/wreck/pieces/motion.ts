import type { GroundModel } from "../../core/GroundModel";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import { NEARER_PER_DEPTH, type SpriteBatch } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
const TURN_STEPS = 16 / (Math.PI * 2);
/** Height of whatever stops a fall at this place: a roof, a bridge or the ground. */
export function floorBelow(ground: GroundModel, x: number, y: number, z: number): number {
    const roof = ground.roofY(x, z);
    const floor = ground.floorY(x, z, y);
    return y > roof - 20 ? Math.max(roof, floor) : floor;
}
/** True where a building or wall stands in the way at this height. */
export function hitsWall(ground: GroundModel, x: number, y: number, z: number): boolean {
    return ground.roofY(x, z) > y + 20;
}
/** Added to `nearer` of a sprite. The flat picture of the map would cover it in a crater. */
export function liftOverMap(ground: GroundModel, x: number, y: number, z: number): number {
    return ground.depthBelow(x, y, z) * NEARER_PER_DEPTH;
}
/** Rotated pixels look calm only in a few fixed angles. */
export function snapTurn(turn: number): number {
    return Math.round(turn * TURN_STEPS) / TURN_STEPS;
}
/** @param width Of the thing in the air, in pixels */
export function drawShadow(batch: SpriteBatch, ctx: VfxContext, x: number, y: number, z: number, width: number): void {
    const { shadow } = ctx.kit;
    const floor = floorBelow(ctx.ground, x, y, z);
    if (y - floor > 12) {
        const image = Math.min(shadow.frames - 1, Math.floor(width / 6 + (y - floor) / 400));
        batch.add(shadow, image, ctx.palette.row("master"), x, floor, z, 1, 0, 0.55, NEUTRAL_TINT, 3 + liftOverMap(ctx.ground, x, floor, z));
    }
}
