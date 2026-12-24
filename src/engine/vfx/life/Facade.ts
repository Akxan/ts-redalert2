import { PIXEL_RISE } from "../core/SpriteBatch";
import type { ImageOutline } from "./ImageOutline";
export interface Point {
    x: number;
    y: number;
    z: number;
}
/** World units along a ground axis that move something one pixel sideways and half a pixel down. */
export const PIXEL_STEP = 256 / 30;
const TILE = 256;
/** Half a tile along a ground axis in pixels. */
const HALF_TILE = 15;
/** Pixels between a window and the edges of its wall. */
const WALL_MARGIN = 7;
/** How far inside the foundation the walls of a picture may start, in pixels. */
const MAX_INSET = 14;
/** Where a building stands: the middle of its foundation in the world and its size in tiles. */
export class BuildingSite {
    /** The corner towards the viewer. */
    readonly frontX: number;
    readonly frontZ: number;
    constructor(readonly x: number, readonly y: number, readonly z: number, readonly tilesX: number, readonly tilesY: number) {
        this.frontX = x + (tilesX / 2) * TILE;
        this.frontZ = z + (tilesY / 2) * TILE;
    }
    /** A place on the two edges of the foundation towards the viewer. `along` runs from 0, left, to 1, right. */
    placeOnEdge(along: number, outside: number, target: Point): Point {
        const step = along * (this.tilesX + this.tilesY);
        target.y = this.y;
        if (step < this.tilesX) {
            target.x = this.frontX - (this.tilesX - step) * TILE;
            target.z = this.frontZ + outside;
        }
        else {
            target.x = this.frontX + outside;
            target.z = this.frontZ - (step - this.tilesX) * TILE;
        }
        return target;
    }
}
/**
 * The picture of a building where it stands: turns its pixels into places in the world.
 * Everything is put on the two front walls, there the building never covers it.
 */
export class Facade {
    private backX: number;
    private backY: number;
    private cornerX: number;
    private cornerY: number;
    private gateInset?: number;
    /** @param canvasWidth Size of the canvas of the picture; its middle is the back corner of the foundation */
    constructor(readonly site: BuildingSite, readonly outline: ImageOutline, canvasWidth: number, canvasHeight: number) {
        this.backX = Math.floor(canvasWidth / 2);
        this.backY = Math.floor(canvasHeight / 2);
        this.cornerX = this.backX + (site.tilesX - site.tilesY) * 30;
        this.cornerY = this.backY + (site.tilesX + site.tilesY) * 15;
    }
    /** True for the front wall that faces left. */
    isLeft(column: number): boolean {
        return column < this.cornerX;
    }
    /** Height in pixels above the foot of the front walls. */
    getRise(column: number, row: number): number {
        return this.cornerY - Math.abs(column - this.cornerX) / 2 - row;
    }
    /** Height that a pixel has at least: that of a thing which stands on the far edge of the foundation. */
    getLeastHeight(column: number, row: number): number {
        return this.backY + Math.abs(column - this.backX) / 2 - row;
    }
    /** False for the ground plate and for the roof: the back edge of a roof tells how high the walls are. */
    isOnWall(column: number, row: number): boolean {
        const { outline } = this;
        const rise = this.getRise(column, row);
        return outline.has(column) && rise >= WALL_MARGIN && rise <= this.getLeastHeight(column, outline.topAt(column)) - WALL_MARGIN;
    }
    place(column: number, row: number, target: Point): Point {
        const side = column - this.cornerX;
        target.x = this.site.frontX + Math.min(0, side) * PIXEL_STEP;
        target.z = this.site.frontZ - Math.max(0, side) * PIXEL_STEP;
        target.y = this.site.y + Math.max(0, this.getRise(column, row)) * PIXEL_RISE;
        return target;
    }
    /** The place on the ground where the drawn wall of a column starts. */
    placeAtFoot(column: number, target: Point): Point {
        const edge = this.cornerY - Math.abs(column - this.cornerX) / 2;
        const row = Math.min(edge, Math.max(edge - MAX_INSET, this.outline.bottomAt(column)));
        const side = (column - this.cornerX) / 2;
        const down = row - this.cornerY;
        target.x = this.site.frontX + (down + side) * PIXEL_STEP;
        target.z = this.site.frontZ + (down - side) * PIXEL_STEP;
        target.y = this.site.y;
        return target;
    }
    /**
     * A place on the wall around the gate of a factory, where vehicles leave the building.
     * @param across From -1 to 1, the gate is one tile wide
     * @param rise Pixels above the ground
     */
    placeOnGate(across: number, rise: number, target: Point): Point {
        const side = this.getGateSide() - across * HALF_TILE;
        const inset = this.getGateInset();
        return this.place(this.cornerX + side - inset, this.cornerY - side / 2 - inset / 2 - rise, target);
    }
    /** The ground in front of the gate, `outside` in world units from the wall. */
    placeBeforeGate(across: number, outside: number, target: Point): Point {
        const { site } = this;
        target.x = site.frontX - this.getGateInset() * PIXEL_STEP + outside;
        target.y = site.y;
        target.z = site.frontZ - (this.getGateSide() - across * HALF_TILE) * PIXEL_STEP;
        return target;
    }
    /** Pixels from the front corner to the middle of the gate, along the right wall. */
    private getGateSide(): number {
        const { tilesY } = this.site;
        return (tilesY - Math.floor(tilesY / 2) - 0.5) * 30;
    }
    /** Pixels between the edge of the foundation and the drawn wall: often there is an apron in front of the gate. */
    private getGateInset(): number {
        this.gateInset ??= this.findGateInset();
        return this.gateInset;
    }
    private findGateInset(): number {
        const { outline, site } = this;
        const side = this.getGateSide();
        for (let inset = 0; inset < site.tilesX * 15; inset++) {
            const column = Math.round(this.cornerX + side - inset);
            if (outline.has(column) && outline.bottomAt(column) >= this.cornerY - side / 2 - inset / 2 - 1) {
                return inset;
            }
        }
        return 0;
    }
}
