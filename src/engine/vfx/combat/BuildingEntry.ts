import { PIXEL_RISE } from "../core/SpriteBatch";
import { getBuildingState } from "../life/BuildingLooks";
import type { GameImage } from "../life/ImageOutline";
import type { LifeBuilding } from "../life/matchTypes";
import { Pictures, type PictureSource } from "../life/Pictures";
import { locatePixel } from "../wreck/art/footprint";
import { describeFootprint } from "../wreck/match/describe";
import type { MatchObject } from "./matchTypes";
import type { Point } from "./Shot";
const PIXELS_PER_UNIT = 30 / 256;
/** World units around the foundation where a building still can be hit. */
const MARGIN = 16;
/** A gap in the picture up to this many pixels is a window or a railing and lets no shot through. */
const GAP = 4;
/** Pixels between the edge of the picture and the hit, so that it is on the building and not beside it. */
const INSIDE = 2;
/**
 * The match lets a shot end in the middle of a building, on the ground. The player sees it hit where its way
 * goes into the picture of the building.
 */
export class BuildingEntry {
    private pictures = new Pictures();
    constructor(source: PictureSource) {
        this.pictures.open(source);
    }
    /**
     * @param way Places the shot passed, the latest one last
     * @param end Where the match lets it end
     * @returns The place on the walls and the roof that are seen. Undefined if nothing of the building is drawn along the way
     */
    find(building: MatchObject, way: readonly Readonly<Point>[], end: Readonly<Point>): Point | undefined {
        const seen = building as unknown as LifeBuilding;
        const file = seen.art?.foundation && this.pictures.find(seen.art.imageName, seen.art.useTheaterExtension);
        if (!file?.numImages) {
            return undefined;
        }
        const image = file.getImage(Math.min(getBuildingState(seen), file.numImages - 1));
        const footprint = describeFootprint(building);
        const left = Math.floor(file.width / 2);
        const top = Math.floor(file.height / 2);
        const places: Point[] = [];
        let gap = 0;
        for (const at of walkBack(way, end)) {
            const right = at.x - footprint.x;
            const front = at.z - footprint.z;
            if (right < -MARGIN || front < -MARGIN || right > footprint.width + MARGIN || front > footprint.depth + MARGIN) {
                break;
            }
            const column = Math.round((right - front) * PIXELS_PER_UNIT);
            const row = Math.round(((right + front) * PIXELS_PER_UNIT) / 2 - (at.y - footprint.y) / PIXEL_RISE);
            if (!isDrawn(image, left + column, top + row)) {
                if (places.length && ++gap > GAP) {
                    break;
                }
                continue;
            }
            const surface = locatePixel(footprint, column, row);
            if (places.length && at.x + at.z > surface.x + surface.z + MARGIN) {
                // Here it still was in front of the building.
                break;
            }
            gap = 0;
            places.push(surface);
        }
        return places[Math.max(0, places.length - 1 - INSIDE)];
    }
}
/** The way from its end to its start, in steps of one pixel. */
function* walkBack(way: readonly Readonly<Point>[], end: Readonly<Point>): Generator<Readonly<Point>> {
    let from = end;
    yield end;
    for (let i = way.length - 1; i >= 0; i--) {
        const to = way[i];
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dz = to.z - from.z;
        const steps = Math.ceil(Math.hypot((dx - dz) * PIXELS_PER_UNIT, ((dx + dz) * PIXELS_PER_UNIT) / 2 - dy / PIXEL_RISE));
        for (let step = 1; step <= steps; step++) {
            const share = step / steps;
            yield { x: from.x + dx * share, y: from.y + dy * share, z: from.z + dz * share };
        }
        from = to;
    }
}
function isDrawn({ x, y, width, height, imageData }: GameImage, column: number, row: number): boolean {
    const px = column - x;
    const py = row - y;
    return px >= 0 && py >= 0 && px < width && py < height && imageData[px + py * width] !== 0;
}
