import { getDrawnPlace } from "../../core/drawnPlace";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { VfxWorld } from "../../core/VfxContext";
import { PIXEL_ASIDE } from "../ScreenLine";
import { getObjectShape } from "../weaponEnergy";
import type { VoltContext } from "./tools";
/** Where a thing is on the screen and how large it is, in world units. */
export interface Build {
    x: number;
    y: number;
    z: number;
    /** Radians, see `Figure.face`. */
    angle: number;
    halfLength: number;
    halfWidth: number;
    height: number;
    /** A model shows it. */
    isSolid: boolean;
}
export function createBuild(): Build {
    return { x: 0, y: 0, z: 0, angle: 0, halfLength: 0, halfWidth: 0, height: 0, isSolid: false };
}
/** @returns False if nothing shows it */
export function measure(ctx: VoltContext, world: VfxWorld, thing: any, build: Build): boolean {
    if (!thing.isSpawned) {
        return false;
    }
    const figure = ctx.models.find(thing), bounds = figure?.model.def.bounds;
    if (figure && bounds) {
        if (!figure.isVisible) {
            return false;
        }
        const { place, scale } = figure, [left, , back, right, top, front] = bounds;
        build.x = place.x;
        build.y = place.y;
        build.z = place.z;
        build.angle = figure.angle;
        build.halfLength = Math.max(-left, right) * scale;
        build.halfWidth = Math.max(-back, front) * scale;
        build.height = top * scale;
        build.isSolid = true;
        return true;
    }
    const { x, y, z } = getDrawnPlace(world, thing), { width, height } = getObjectShape(thing);
    build.x = x;
    build.y = y;
    build.z = z;
    build.angle = 0;
    build.halfLength = build.halfWidth = width * 0.5 * PIXEL_ASIDE * Math.SQRT2;
    build.height = height * PIXEL_RISE;
    build.isSolid = false;
    return true;
}
