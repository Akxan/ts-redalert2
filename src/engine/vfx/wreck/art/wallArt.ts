import { wallTypes } from "@/game/map/wallTypes";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { Core } from "../solid/paints";
import { VOXEL } from "../units";
import type { Steps } from "./ArtCache";
import type { ImageFile } from "./ArtSource";
import { countClosing, type Box } from "./boxes";
import { UNITS_ASIDE, UNITS_DOWN } from "./footprint";
import { finishMassive, type MassiveArt } from "./massiveArt";
import { BACK_OF_LEFT, BACK_OF_RIGHT, LEFT_WALL, RIGHT_WALL, ROOF, VoxelList } from "./VoxelList";
const TILE = 256;
const MIDDLE = TILE / 2;
/** Half the thickness of a wall in world units, whatever its picture says. */
const MIN_HALF = 14;
const MAX_HALF = 100;
/** One pixel of the top covers two voxels, as the roof of a building. */
const SAMPLES = [0.3, 0.7];
/**
 * Wraps the picture of a wall, a fence or sandbags around a post in the middle of its tile and an arm towards each neighbour.
 * @param links Number of the neighbours it is connected to, as in `wallTypes`
 */
export function* cutWall(name: string, file: ImageFile, links: number, core: Core, getColor: (index: number) => number): Steps<MassiveArt> {
    const left = -Math.floor(file.width / 2);
    const top = -Math.floor(file.height / 2);
    const boxes = createBoxes(measurePost(file, top), links);
    const image = file.getImage(getDamagedFrame(file, links));
    const { width: columns, imageData } = image;
    const list = new VoxelList(imageData.length * 4 + countClosing(boxes));
    for (let i = 0; i < imageData.length; i++) {
        if (!imageData[i]) {
            continue;
        }
        const aside = (image.x + left + (i % columns) + 0.5) * UNITS_ASIDE;
        const down = image.y + top + Math.floor(i / columns);
        for (const share of SAMPLES) {
            const { box, facing, sum, up } = findSurface(boxes, aside, down + share);
            const x = (sum + aside) / 2;
            const z = (sum - aside) / 2;
            list.add((MIDDLE - z) / VOXEL, (MIDDLE - x) / VOXEL, up / VOXEL, facing, imageData[i]);
            // The side that nobody sees looks the same.
            if (facing === LEFT_WALL) {
                list.add((MIDDLE - box.z0) / VOXEL, (MIDDLE - x) / VOXEL, up / VOXEL, BACK_OF_LEFT, imageData[i]);
            }
            else if (facing === RIGHT_WALL) {
                list.add((MIDDLE - z) / VOXEL, (MIDDLE - box.x0) / VOXEL, up / VOXEL, BACK_OF_RIGHT, imageData[i]);
            }
        }
    }
    if (!list.count) {
        return undefined;
    }
    yield;
    return finishMassive(name, list, boxes, { x: MIDDLE, z: MIDDLE }, collectPixels(file), core, getColor);
}
/** Thickness and height as the first picture shows them, a post without neighbours. */
function measurePost(file: ImageFile, top: number): { half: number; height: number } {
    const { y, width, imageData } = file.getImage(0);
    let first = Infinity;
    let last = -Infinity;
    let highest = Infinity;
    for (let i = 0; i < imageData.length; i++) {
        if (imageData[i]) {
            first = Math.min(first, i % width);
            last = Math.max(last, i % width);
            highest = Math.min(highest, Math.floor(i / width));
        }
    }
    if (last < first) {
        return { half: MIN_HALF, height: 0 };
    }
    const half = Math.min(MAX_HALF, Math.max(MIN_HALF, ((last - first + 1) * UNITS_ASIDE) / 4));
    // The top of the picture is the rear corner of the post.
    return { half, height: Math.max(0, ((TILE - half * 2) / UNITS_DOWN - (y + top + highest)) * PIXEL_RISE) };
}
/** All pictures of a wall share one row of colours, whatever their neighbours are. */
function collectPixels(file: ImageFile): Uint8Array {
    const pictures = wallTypes.map((_, links) => file.getImage(getDamagedFrame(file, links)).imageData);
    const pixels = new Uint8Array(pictures.reduce((sum, { length }) => sum + length, 0));
    let next = 0;
    for (const picture of pictures) {
        pixels.set(picture, next);
        next += picture.length;
    }
    return pixels;
}
function getDamagedFrame({ numImages }: ImageFile, links: number): number {
    const damaged = links + wallTypes.length;
    // The other half of a file are shadows.
    return Math.min(numImages - 1, damaged < numImages / 2 ? damaged : links);
}
function createBoxes({ half, height }: { half: number; height: number }, links: number): Box[] {
    const near = MIDDLE - half;
    const far = MIDDLE + half;
    const [north, east, south, west] = wallTypes[links] ?? wallTypes[0];
    const heights = { y0: 0, y1: height };
    return [
        { ...heights, x0: west ? 0 : near, x1: east ? TILE : far, z0: near, z1: far },
        { ...heights, x0: near, x1: far, z0: north ? 0 : near, z1: south ? TILE : far },
    ];
}
/**
 * The nearest surface of the wall that a pixel shows. Lengths are world units from the north corner of the tile.
 * @param aside x - z of everything behind the pixel
 * @param down Pixels below the north corner
 */
function findSurface(boxes: readonly Box[], aside: number, down: number): { box: Box; facing: number; sum: number; up: number } {
    let found: { box: Box; facing: number; sum: number } | undefined;
    for (const box of boxes) {
        const right = 2 * box.x1 - aside;
        const front = 2 * box.z1 + aside;
        const roof = (down + box.y1 / PIXEL_RISE) * UNITS_DOWN;
        const sum = Math.min(right, front, roof);
        const least = Math.max(2 * box.x0 - aside, 2 * box.z0 + aside, down * UNITS_DOWN);
        if (sum >= least && (!found || sum > found.sum)) {
            found = { box, sum, facing: sum === roof ? ROOF : sum === right ? RIGHT_WALL : LEFT_WALL };
        }
    }
    // Whatever sticks out stands in the middle of the wall.
    const { box, facing, sum } = found ?? { box: boxes[0], facing: ROOF, sum: Math.max(TILE, down * UNITS_DOWN) };
    return { box, facing, sum, up: (sum / UNITS_DOWN - down) * PIXEL_RISE };
}
