import type { Part } from "./Solid";
import { getColumn, getRow } from "./view";
/** Pixels on each side of the middle that are looked at, larger than any picture of a building. */
const REACH = 512;
/** The pixels that something upright covers. */
export class Silhouette {
    private pixels = new Uint8Array(REACH * REACH * 4);
    constructor({ solid: { places }, center: { x, y, z } }: Part) {
        for (let i = 0; i < places.length; i += 3) {
            this.pixels[getPixel(places[i] + x, places[i + 1] + y, places[i + 2] + z)] = 1;
        }
    }
    /** Whether something at a place behind it cannot be seen. */
    hides(front: number, left: number, up: number): boolean {
        return this.pixels[getPixel(front, left, up)] === 1;
    }
}
function getPixel(front: number, left: number, up: number): number {
    return (getColumn(front, left) + REACH) * REACH * 2 + Math.floor(getRow(front, left, up)) + REACH;
}
