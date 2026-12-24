import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { Point } from "../match/matchTypes";
/** World units one pixel to the right along both ground axes. */
const PIXEL_ASIDE = 256 / 60;
const PIXELS_PER_UNIT = 30 / 256;
/** A tree that turns over around its foot: how its picture lies on the screen and where the parts of it are. */
export class TreePose {
    /** Clockwise on the screen, in radians. */
    rotation = 0;
    /** The picture gets shorter when the tree points towards the viewer or away. */
    squash = 1;
    private flatX = 0;
    private flatZ = 0;
    private rise = 1;
    /**
     * @param dirX, dirZ Unit vector along the ground, the way it falls
     * @param lean From upright, in radians
     */
    set(dirX: number, dirZ: number, lean: number): void {
        const flat = Math.sin(lean);
        this.rise = Math.cos(lean);
        this.flatX = dirX * flat;
        this.flatZ = dirZ * flat;
        const right = (this.flatX - this.flatZ) * PIXELS_PER_UNIT;
        const down = ((this.flatX + this.flatZ) * PIXELS_PER_UNIT) / 2 - this.rise / PIXEL_RISE;
        this.rotation = Math.atan2(right, -down);
        this.squash = Math.min(1, Math.hypot(right, down) * PIXEL_RISE);
    }
    /**
     * World offset from the foot of a point of the upright picture.
     * @param right, up In pixels from the foot
     */
    place(right: number, up: number, target: Point): Point {
        const along = up * PIXEL_RISE;
        const aside = Math.cos(this.rotation) * right * PIXEL_ASIDE;
        target.x = this.flatX * along + aside;
        target.y = this.rise * along - Math.sin(this.rotation) * right * PIXEL_RISE;
        target.z = this.flatZ * along - aside;
        return target;
    }
}
