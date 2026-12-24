import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Facade } from "../../life/Facade";
import type { GameImage } from "../../life/ImageOutline";
import { locatePixel, type Footprint } from "../../wreck/art/footprint";
import { Part, type SurfacePoint } from "../HitState";
import type { Way } from "../HitSurfaces";
/** The two walls towards the viewer and everything that looks up. */
export enum Face {
    Left = 0,
    Right = 1,
    Roof = 2
}
/** Rows by which a level line goes down for each column to the right. */
export const SLOPE: Record<Face, number> = { [Face.Left]: 0.5, [Face.Right]: -0.5, [Face.Roof]: 0 };
/** Pixels that a mark needs to all sides of its middle. */
export interface Room {
    readonly side: number;
    readonly above: number;
    readonly below: number;
}
const LEAST_ROOM: Room = { side: 2, above: 2, below: 2 };
const PIXELS_PER_UNIT = 30 / 256;
/** The first half of them wants a front wall, the others take whatever is there. */
const TRIES = 14;
/** Pixels that a hit on a front wall keeps away from its edges. */
const WALL_MARGIN = 3;
/** Pixels above the foot of the front walls, and above the ground at the far edge: less is the ground plate. */
const LOWEST_WALL = 4;
const LOWEST_ROOF = 8;
/** Shares of the height of a wall between which it is hit. */
const LOW = 0.16;
const HIGH = 0.78;
/** Rows below the upper edge of the picture that shots from behind and from above still reach. */
const EDGE_ROWS = 4;
/** The picture of a building in one state, as a surface that can be hit. Columns and rows count on its canvas. */
export class WallModel {
    private backX: number;
    private backY: number;
    private cornerX: number;
    /** Pixels from the front corner of the foundation up to that of the picture: slim things stand in the middle of their place. */
    private inset: number;
    constructor(readonly facade: Facade, private image: GameImage, private footprint: Footprint, canvasWidth: number, canvasHeight: number) {
        this.backX = Math.floor(canvasWidth / 2);
        this.backY = Math.floor(canvasHeight / 2);
        this.cornerX = this.backX + ((footprint.width - footprint.depth) / 256) * 30;
        const { outline } = facade;
        this.inset = outline.has(this.cornerX) ? Math.max(0, facade.getRise(this.cornerX, outline.bottomAt(this.cornerX))) : 0;
    }
    /** Whether a wall or a roof of the picture fills the room around a place. */
    isCovered(column: number, row: number, { side, above, below }: Room): boolean {
        for (const dy of [-above, -above / 2, 0, below]) {
            for (const dx of [-side, 0, side]) {
                if (!this.isSolid(Math.round(column + dx), Math.round(row + dy))) {
                    return false;
                }
            }
        }
        return true;
    }
    /**
     * Where a shot hits, undefined if it does not hit what is seen.
     * @param shift World units beside the place that it would hit otherwise
     */
    strike({ dx, dz, fromAbove }: Way, random: VfxRandom, shift: number = 0): SurfacePoint | undefined {
        const { facade: { outline }, cornerX } = this;
        const toLeft = Math.max(0, -dz);
        const toRight = Math.max(0, -dx);
        for (let i = 0; i < TRIES; i++) {
            const isTop = fromAbove || toLeft + toRight < 0.05;
            const isLeft = random.next() * (toLeft + toRight) < toLeft;
            const [from, to] = isTop ? [outline.left, outline.right] : isLeft ? [outline.left, cornerX] : [cornerX, outline.right];
            const column = Math.round(from + (to - from) * (0.5 + random.spread(0.4)) + shift * PIXELS_PER_UNIT);
            if (!outline.has(column)) {
                continue;
            }
            const top = outline.topAt(column);
            const foot = Math.min(outline.bottomAt(column), top + Math.max(6, this.getRise(column, top)));
            const row = Math.round(isTop ? top + EDGE_ROWS + (fromAbove ? random.next() * 0.45 * (foot - top) : 0)
                : foot - random.range(LOW, HIGH) * (foot - top));
            if (this.isCovered(column, row, LEAST_ROOM) && (isTop || i >= TRIES / 2 || this.isOnWall(column, row))) {
                return this.locate(column, row);
            }
        }
        return undefined;
    }
    /**
     * The wall at a place where a shot is seen to hit, or next to it.
     * @param shift World units along the wall
     * @param spread 0 = exactly there, 1 = anywhere
     */
    strikeAt(place: Readonly<{ x: number; y: number; z: number }>, random: VfxRandom, shift: number, spread: number): SurfacePoint {
        const { column, row } = this.getPixel(place);
        const { width, height } = this.image;
        const slope = SLOPE[this.getFaceAt(column, row)];
        for (let i = 0; i < TRIES; i++) {
            // A burst that would leave the wall goes on to the other side.
            const aside = Math.round((i % 2 ? -shift : shift) * PIXELS_PER_UNIT);
            const x = Math.round(column + aside + random.spread(0.5) * spread * width);
            const y = Math.round(row + aside * slope + random.spread(0.5) * spread * height);
            if (this.isCovered(x, y, LEAST_ROOM)) {
                return this.locate(x, y);
            }
        }
        return this.locate(column, row);
    }
    /** The place in the space of the building that a pixel shows. */
    locate(column: number, row: number): SurfacePoint {
        const { footprint } = this;
        const { x, y, z } = locatePixel(footprint, column - this.backX, row - this.backY);
        const face = this.getFaceAt(column, row);
        return {
            part: Part.Body, x: x - footprint.x, y: y - footprint.y, z: z - footprint.z,
            nx: face === Face.Right ? 1 : 0, ny: face === Face.Roof ? 1 : 0, nz: face === Face.Left ? 1 : 0,
        };
    }
    /** The pixel that shows a place. */
    getPixel({ x, y, z }: Readonly<{ x: number; y: number; z: number }>): { column: number; row: number } {
        return {
            column: this.backX + Math.round((x - z) * PIXELS_PER_UNIT),
            row: this.backY + Math.round(((x + z) * PIXELS_PER_UNIT) / 2 - y / PIXEL_RISE),
        };
    }
    /** False beside the picture and on its ground plate. */
    private isSolid(column: number, row: number): boolean {
        const { image: { x, y, width, height, imageData }, facade } = this;
        const px = column - x;
        const py = row - y;
        return px >= 0 && py >= 0 && px < width && py < height && !!imageData[px + py * width] &&
            (facade.getRise(column, row) >= LOWEST_WALL || facade.getLeastHeight(column, row) >= LOWEST_ROOF);
    }
    private getFaceAt(column: number, row: number): Face {
        return this.getRise(column, row) > this.getWallHeight(column) + 2 ? Face.Roof : this.facade.isLeft(column) ? Face.Left : Face.Right;
    }
    private isOnWall(column: number, row: number): boolean {
        const rise = this.getRise(column, row);
        return rise >= WALL_MARGIN && rise <= this.getWallHeight(column) - WALL_MARGIN;
    }
    /** Pixels above the foot of the front walls. */
    private getRise(column: number, row: number): number {
        return this.facade.getRise(column, row) - this.inset;
    }
    /** The back edge of the roof tells how high the walls are. */
    private getWallHeight(column: number): number {
        const { facade } = this;
        return facade.getLeastHeight(column, facade.outline.topAt(column)) + this.inset;
    }
}
export function getFace({ nx, ny }: SurfacePoint): Face {
    return ny > 0.5 ? Face.Roof : nx > 0.5 ? Face.Right : Face.Left;
}
