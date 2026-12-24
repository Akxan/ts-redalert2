import { PIXEL_RISE } from "../core/SpriteBatch";
/** World units that move something one pixel to the right, along x and the other way along z. */
export const PIXEL_ASIDE = 128 / 30;
const PIXELS_PER_UNIT = 30 / 256;
export interface Point {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** Way to the right on the screen, in pixels. */
export function screenRight(dx: number, dz: number): number {
    return (dx - dz) * PIXELS_PER_UNIT;
}
/** Way up on the screen, in pixels. */
export function screenUp(dx: number, dy: number, dz: number): number {
    return dy / PIXEL_RISE - ((dx + dz) * PIXELS_PER_UNIT) / 2;
}
/** Straight line between two points of the world that can be left sideways by screen pixels. */
export class ScreenLine {
    /** In screen pixels. */
    length = 0;
    /** Direction on the screen, y points up. */
    dirX = 1;
    dirY = 0;
    /** Result of the last `at()`. */
    x = 0;
    y = 0;
    z = 0;
    private x0 = 0;
    private y0 = 0;
    private z0 = 0;
    private dx = 0;
    private dy = 0;
    private dz = 0;
    set(from: Point, to: Point): this {
        this.x0 = from.x;
        this.y0 = from.y;
        this.z0 = from.z;
        this.dx = to.x - from.x;
        this.dy = to.y - from.y;
        this.dz = to.z - from.z;
        const right = screenRight(this.dx, this.dz);
        const up = screenUp(this.dx, this.dy, this.dz);
        this.length = Math.hypot(right, up);
        this.dirX = this.length ? right / this.length : 1;
        this.dirY = this.length ? up / this.length : 0;
        return this.at(0);
    }
    /**
     * @param t 0 = start, 1 = end
     * @param side Pixels to the left of the direction, seen on the screen
     */
    at(t: number, side: number = 0): this {
        const aside = -this.dirY * side * PIXEL_ASIDE;
        this.x = this.x0 + this.dx * t + aside;
        this.y = this.y0 + this.dy * t + this.dirX * side * PIXEL_RISE;
        this.z = this.z0 + this.dz * t - aside;
        return this;
    }
}
