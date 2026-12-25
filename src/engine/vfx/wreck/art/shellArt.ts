import { VfxRandom } from "../../core/VfxRandom";
import type { SourceImage } from "../cut/imageCut";
import { encodeDirection } from "../solid/directions";
import { choosePaints, Shading, type Core, type PaintSet } from "../solid/paints";
import { rehearse } from "../solid/rehearse";
import { createGrain, createPart, range, type Part, type Place } from "../solid/Solid";
import { VOXEL } from "../units";
import type { Steps } from "./ArtCache";
import { locatePixel, type Footprint } from "./footprint";
import { createHeap } from "./heapArt";
import { findSpires, type Spire } from "./spires";
import { LEFT_WALL, RIGHT_WALL, ROOF, VoxelList } from "./VoxelList";
/** Pictures this much higher than wide show a tower. */
const TOWER_SHAPE = 1.3;
/** Towers stand on one or a few tiles. */
const TOWER_TILES = 4;
/** Whatever stands on so few tiles breaks as a whole. */
const SMALL_TILES = 2;
const TILE = 256;
/** Voxels of something upright that cover one pixel. */
const RISE = 2 / Math.sqrt(3);
/** From one voxel to the next along the sides of something round. */
const SIDE_STEP = 1.2;
/** Voxels that something round has for each pixel at most, on both sides. */
const ROUND_VOXELS = 4;
/** A roof is seen at such a flat angle that one pixel covers two voxels of it. */
const ROOF_SAMPLES = [0.3, 0.7];
const WALL_SAMPLES = [0.5];
/** Brightness of the darkest places of a picture. If they are no higher than this many pixels they are windows and doors. */
const DARK = 0.17;
const OPENING_HEIGHT = 10;
/** Too weak to be seen, `Block.lightWindows` finds the openings by it. */
export const OPENING_GLOW = 8;
/** Height of the rubble compared to that of the building, and the most of it in voxels. */
const RUBBLE_SHARE = 0.12;
const MOST_RUBBLE = 15;
/** Parts of the picture lower than this belong to the ground around the building, in world units. */
const GROUND = 4;
/**
 * The picture of a building wrapped around its walls and its roof. In its space the building stands on the middle of its footprint:
 * front is against the z axis of the map, left against the x axis, lengths are voxels.
 */
export interface ShellArt {
    /** All of it but the spires, every voxel exactly behind its pixel of the picture. */
    whole: Part;
    /** Chimneys, masts and statues on its roof, they can fall as a whole. */
    spires: SpireArt[];
    paints: PaintSet;
    /** Height of the highest voxel of the whole. */
    height: number;
    /** Slender and closed on all sides. */
    isTower: boolean;
    /** Voxels of the whole that are windows or doors. */
    openings: Uint32Array;
    /** Rubble that covers its footprint in the end. Models leave heaps that are models themselves. */
    heap?: Part;
    /** Only of models: floors and walls between the rooms. */
    inside?: Part;
    /** Only of models: columns and beams, all that a fire leaves standing. */
    frame?: Part;
    /** Only of models: the yard around it, that stays when everything else has come down. */
    ground?: Part;
    /** Only of models: the floor inside, on the ground. It stays with the yard. */
    floor?: Part;
    /** Only of models: the gun on top. */
    gun?: SpireArt;
}
export interface SpireArt {
    part: Part;
    /** Where it stands on the building. */
    foot: Place;
}
export interface PlacedImage extends SourceImage {
    /** Its corner in pixels from the north corner of the footprint. */
    right: number;
    down: number;
}
export function* cutShell(name: string, image: PlacedImage, footprint: Footprint, core: Core, getColor: (index: number) => number): Steps<ShellArt> {
    const { width, depth } = footprint;
    const isTower = isSlender(image, footprint);
    const list = new VoxelList(image.imageData.length * ROUND_VOXELS);
    const dark = findOpenings(image, getColor);
    const rest = Uint8Array.from(image.imageData);
    const spires = isTower || width * depth <= SMALL_TILES * TILE * TILE ? [] : findSpires(image).map((spire) => takeOut(image, spire, rest));
    yield;
    if (isTower) {
        inflate(image, dark, ((width - depth) / TILE) * 15, ((width + depth) / TILE) * 7.5, list);
    }
    else {
        wrap({ ...image, imageData: rest }, dark, footprint, list);
    }
    if (!list.count) {
        return undefined;
    }
    yield;
    const paints = choosePaints(image.imageData, getColor, Shading.Picture, core);
    yield;
    const whole = createWhole(list, paints, name);
    yield* rehearse();
    yield;
    const height = Math.min(MOST_RUBBLE, 4 + list.height * RUBBLE_SHARE);
    const heap = createHeap(image, paints, (depth / VOXEL) * 0.98, (width / VOXEL) * 0.98, height, VfxRandom.fromName(name + ":heap"));
    const columns: SpireArt[] = [];
    for (const spire of spires) {
        yield;
        columns.push(createSpire(spire, footprint, paints, `${name}:${columns.length}`));
    }
    yield;
    return {
        whole, spires: columns, paints, isTower, height: list.height, heap,
        openings: range(list.count).filter((voxel) => whole.solid.glow[voxel] === OPENING_GLOW),
    };
}
function createWhole(list: VoxelList, paints: PaintSet, name: string): Part {
    const places = list.places.subarray(0, list.count * 3);
    return createPart({
        places, facings: list.facings, paints: list.colors.map((color) => paints.tones[color]), grain: createGrain(places, VfxRandom.fromName(name)),
        glow: list.glow, set: paints,
    }, range(list.count));
}
/**
 * The picture of a spire alone.
 * @param rest Pixels of the building, the spire is gone from them afterwards
 */
function takeOut({ width: columns, right, down }: PlacedImage, { left, right: last, top, foot }: Spire, rest: Uint8Array): PlacedImage {
    const width = last - left + 1;
    const height = foot - top + 1;
    const own = new Uint8Array(width * height);
    for (let row = 0; row < height; row++) {
        const start = left + (top + row) * columns;
        own.set(rest.subarray(start, start + width), row * width);
        rest.fill(0, start, start + width);
    }
    return { width, height, imageData: own, right: right + left, down: down + top };
}
function createSpire(image: PlacedImage, footprint: Footprint, paints: PaintSet, name: string): SpireArt {
    const { width, height, imageData, right, down } = image;
    const list = new VoxelList(imageData.length * ROUND_VOXELS);
    const axis = right + width / 2;
    const bottom = down + height;
    inflate(image, new Uint8Array(imageData.length), axis, bottom, list);
    const { solid, center } = createWhole(list, paints, name);
    const { x, y, z } = locatePixel({ ...footprint, x: 0, y: 0, z: 0 }, axis, bottom);
    const foot = { x: (footprint.depth / 2 - z) / VOXEL, y: (footprint.width / 2 - x) / VOXEL, z: y / VOXEL };
    return { part: { solid, center: { x: foot.x + center.x, y: foot.y + center.y, z: foot.z + center.z } }, foot };
}
/**
 * Puts every pixel on the front walls and the roof of a box.
 * @param openings For every pixel whether it is part of a window or a door
 */
export function wrap({ width: columns, imageData, right, down }: PlacedImage, openings: Uint8Array, footprint: Footprint, list: VoxelList): void {
    const { width, depth } = footprint;
    const box = { ...footprint, x: 0, y: 0, z: 0 };
    for (let i = 0; i < imageData.length; i++) {
        if (!imageData[i]) {
            continue;
        }
        const column = right + (i % columns) + 0.5;
        const row = down + Math.floor(i / columns);
        const facing = getFacing(locatePixel(box, column, row + 0.5), footprint);
        for (const share of facing === ROOF ? ROOF_SAMPLES : WALL_SAMPLES) {
            const { x, y, z } = locatePixel(box, column, row + share);
            const glow = facing !== ROOF && openings[i] ? OPENING_GLOW : 0;
            list.add((depth / 2 - z) / VOXEL, (width / 2 - x) / VOXEL, y / VOXEL, facing, imageData[i], glow);
        }
    }
}
/** Side of the building that shows a place found by `locatePixel`. */
function getFacing({ x, y, z }: { x: number; y: number; z: number }, { width, depth }: Footprint): number {
    if (y <= GROUND) {
        return ROOF;
    }
    if (z >= depth - 1) {
        return LEFT_WALL;
    }
    if (x >= width - 1) {
        return RIGHT_WALL;
    }
    // Whatever is higher than the box stands along its rear edges.
    return x <= 1 ? RIGHT_WALL : z <= 1 ? LEFT_WALL : ROOF;
}
/**
 * Makes every row of the picture round, with the same colours on the back.
 * @param axis, foot Pixel at which it stands
 */
function inflate({ width: columns, height: rows, imageData, right, down }: PlacedImage, openings: Uint8Array, axis: number, foot: number, list: VoxelList): void {
    /** Filled pixels above the present one in each column. */
    const above = new Uint16Array(columns);
    for (let row = 0; row < rows; row++) {
        for (let start = 0; start < columns; start++) {
            if (!imageData[start + row * columns]) {
                above[start] = 0;
                continue;
            }
            let end = start;
            while (end + 1 < columns && imageData[end + 1 + row * columns]) {
                end++;
            }
            const half = (end - start + 1) / 2;
            const getDepth = (aside: number) => Math.sqrt(Math.max(0, half * half - aside * aside));
            for (let column = start; column <= end; column++) {
                const aside = column + 0.5 - start - half;
                const round = getDepth(aside);
                // It closes towards the top like a dome, or its back would look out over it.
                const nearest = Math.min(round, above[column]++);
                const across = right + column + 0.5 - axis;
                const pixel = column + row * columns;
                const color = imageData[pixel];
                const glow = openings[pixel] ? OPENING_GLOW : 0;
                const steep = nearest < round ? half : 0;
                // Its sides are so steep that one voxel for each pixel would leave gaps.
                for (let toward = nearest; toward >= Math.min(nearest, getDepth(Math.abs(aside) + 1)); toward -= SIDE_STEP) {
                    const up = (foot - down - row - 0.5 + toward * 0.5) * RISE;
                    list.add((across - toward) * Math.SQRT1_2, (-across - toward) * Math.SQRT1_2, up, encodeDirection(aside - round, -aside - round, steep), color, glow);
                    list.add((across + toward) * Math.SQRT1_2, (-across + toward) * Math.SQRT1_2, up, encodeDirection(aside + round, -aside + round, steep), color, glow);
                }
            }
            start = end;
        }
    }
}
/** Dark places with something brighter above and below them. */
function findOpenings({ width, height, imageData }: SourceImage, getColor: (index: number) => number): Uint8Array {
    const dark = Uint8Array.from({ length: 256 }, (_, index) => index && getBrightness(getColor(index)) < DARK ? 1 : 0);
    const openings = new Uint8Array(imageData.length);
    for (let column = 0; column < width; column++) {
        for (let row = 1; row < height; row++) {
            const start = row;
            while (row < height && dark[imageData[column + row * width]]) {
                row++;
            }
            const isFramed = row < height && imageData[column + (start - 1) * width] && imageData[column + row * width];
            if (isFramed && row - start > 1 && row - start <= OPENING_HEIGHT) {
                for (let y = start; y < row; y++) {
                    openings[column + y * width] = 1;
                }
            }
        }
    }
    return openings;
}
function getBrightness(color: number): number {
    return ((color >> 16) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11) / 255;
}
function isSlender(image: SourceImage, { width, depth }: Footprint): boolean {
    return (width * depth) / (TILE * TILE) <= TOWER_TILES && image.height > image.width * TOWER_SHAPE;
}
