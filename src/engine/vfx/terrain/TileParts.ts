import { TmpDrawable } from "@/engine/gfx/drawable/TmpDrawable";
import { TerrainType } from "@/engine/type/TerrainType";
import { rampHeights } from "@/game/theater/rampHeights";
import { Surface, type GroundModel } from "../core/GroundModel";
import { GroundColors, KINDS } from "./GroundColors";
/** Cells along one side of a tile. On the screen one is about one pixel high and two wide. */
export const PART_CELLS = 32;
/** Masks next to each other in the texture. */
export const PART_COLUMNS = 32;
const MAX_MASKS = 1024;
const TILE = 256;
const WIDTH = 60;
const HEIGHT = 30;
/** Rows of a picture for one level of height. */
const LEVEL = 15;
/** How likely ground of every `Surface` is somewhere in a tile, without knowing anything about it. */
const COMMON = [0.12, 0.12, 0.04, 0.02, 0.1, 0.1, 0.004];
const EXPECTED = 0.7;
const ROAD = 2;
/** A kind that covers less of a picture than this is noise in it. */
const LEAST_SHARE = 0.02;
/**
 * Names of tile sets, the first match counts. Rubble, bridges and tunnels are pictures of something:
 * like roads they must stay visible.
 */
const NAMES: [RegExp, Surface][] = [
    [/rubble|bridge|tunnel|arizona|plane|ruin|wreck|washington|liberty|breakers|pav|rail/i, Surface.Hard],
    [/dirt/i, Surface.Soil],
    [/grass/i, Surface.Grass],
    [/sand|beach/i, Surface.Sand],
    [/rock/i, Surface.Rock],
    [/snow/i, Surface.Snow],
];
/** What the name of a tile set says, `null` if nothing. */
const kindByName = new Map<string, Surface | null>();
interface MapTile {
    rx: number;
    ry: number;
    tileNum: number;
    subTile: number;
    terrainType?: number;
}
interface TilePictures {
    getTile(tileNum: number): { files: { images: any[] }[]; owner?: { setName: string } } | undefined;
}
interface Colors {
    getColor(index: number): { r: number; g: number; b: number };
}
export interface TileParts {
    /** What most of every tile is. */
    kinds: Uint8Array;
    /** Mask of every tile as low and high byte, 0 = the whole tile is of one kind, and water only if the map says so too. */
    numbers: Uint8Array;
    /** One `Surface` per cell, the first mask has number 1. */
    masks: Uint8Array;
    height: number;
}
/** What the picture of a tile shows at a place, undefined where the whole tile is what the map says. */
export function getPartKind({ numbers, masks }: TileParts, index: number, x: number, z: number): Surface | undefined {
    const mask = numbers[index * 2] + numbers[index * 2 + 1] * 256 - 1;
    if (mask < 0) {
        return undefined;
    }
    const column = Math.floor((x / TILE - Math.floor(x / TILE)) * PART_CELLS) + (mask % PART_COLUMNS) * PART_CELLS;
    const row = Math.floor((z / TILE - Math.floor(z / TILE)) * PART_CELLS) + Math.floor(mask / PART_COLUMNS) * PART_CELLS;
    return masks[column + row * PART_COLUMNS * PART_CELLS];
}
/** The same for a place of the map, undefined as long as nobody has read the pictures of the tiles. */
export function kindShownAt(ground: GroundModel, x: number, z: number): Surface | undefined {
    const parts = byGround.get(ground), index = Math.floor(x / TILE) + Math.floor(z / TILE) * ground.width;
    return parts && (getPartKind(parts, index, x, z) ?? parts.kinds[index]);
}
/**
 * Where a picture shows the ground of its tile. A slope rises above the diamond, or it covers only the upper part.
 * Below it is the side of the hill then, which the next tile hides.
 */
interface Shape {
    /** Rows above the diamond. */
    rise: number;
    /** The pixel under every cell of a mask. */
    places: Uint16Array;
}
const SHAPES = rampHeights.map(createShape);
const byGround = new WeakMap<GroundModel, TileParts>();
interface Picture {
    pixels: Uint8Array;
    places: Uint16Array;
    counts: Float64Array;
    colors: number[];
    expected: Float64Array;
    isWet: boolean;
    kind: Surface;
    mask: number;
}
/** Reads the pictures of the map tiles, once for every match. */
export function getTileParts(...sources: Parameters<typeof readTileParts>): TileParts {
    const [ground] = sources;
    let parts = byGround.get(ground);
    if (!parts) {
        byGround.set(ground, (parts = readTileParts(...sources)));
    }
    return parts;
}
/**
 * Ground that has broken shows nothing of the old picture any more. Rock, roads and water have become bare earth. A meadow and a beach
 * stay what they are, with nothing left of their cover where the ground has moved, see `RoadBed`: its border is no border of tiles.
 */
export function breakParts({ kinds, numbers }: TileParts, ground: GroundModel, cells: Iterable<number>): void {
    for (const index of cells) {
        if (ground.looseOf(index)) {
            const kind = kinds[index];
            kinds[index] = kind === Surface.Grass || kind === Surface.Sand ? kind : ground.isSnowy ? Surface.Snow : Surface.Soil;
            numbers[index * 2] = numbers[index * 2 + 1] = 0;
        }
    }
}
/**
 * A tile is only one thing for the map, but its picture may show a road between meadows, a coast or
 * a dirt patch. This sorts the pixels of all pictures by their colours, see `GroundColors`.
 */
export function readTileParts(ground: GroundModel, tiles: readonly MapTile[], pictures: TilePictures, palette: Colors): TileParts {
    const { width, height } = ground;
    const usual = findUsual(ground, tiles, pictures);
    const byImage = new Map<any, (Picture | undefined)[]>();
    const byTile = new Map<number, Picture>();
    const kinds = new Uint8Array(width * height).fill(Surface.Rock);
    for (const { rx, ry, tileNum, subTile, terrainType } of tiles) {
        const index = rx + ry * width;
        const entry = pictures.getTile(tileNum);
        const image = entry?.files[0]?.images[subTile];
        const surface = terrainType === undefined ? ground.surfaceOf(index) : expect(terrainType, entry?.owner?.setName ?? "", usual);
        kinds[index] = surface;
        if (!image?.tileData) {
            continue;
        }
        const isWet = terrainType === undefined ? surface === Surface.Water : terrainType === TerrainType.Water;
        const isBroken = isWet || surface === Surface.Rock || terrainType === TerrainType.Shore || (terrainType === undefined && surface === Surface.Sand);
        const key = surface * 2 + Number(isBroken);
        let known = byImage.get(image);
        if (!known) {
            byImage.set(image, (known = []));
        }
        const picture = known[key] ??= readPicture(image, getExpectation(surface, isBroken, ground.isSnowy), isWet);
        byTile.set(index, picture);
    }
    const all = [...new Set(byTile.values())];
    const colors = new GroundColors(palette, all);
    const masks: Uint8Array[] = [];
    const known = new Map<string, number>();
    for (const picture of all) {
        const mask = createMask(picture, colors.judge(picture));
        if (mask) {
            const key = String.fromCharCode(...mask);
            let number = known.get(key);
            if (number === undefined) {
                number = masks.length < MAX_MASKS ? masks.push(mask) : 0;
                known.set(key, number);
            }
            picture.mask = number;
        }
    }
    const numbers = new Uint8Array(width * height * 2);
    byTile.forEach(({ kind, mask }, index) => {
        kinds[index] = kind;
        numbers[index * 2] = mask;
        numbers[index * 2 + 1] = mask >> 8;
    });
    const parts = { kinds, numbers, ...join(masks) };
    breakParts(parts, ground, kinds.keys());
    return parts;
}
/** What plain ground is on this map. Sand is open ground like a meadow for the map, only the name of the set tells: in a desert the slopes are sand too. */
function findUsual(ground: GroundModel, tiles: readonly MapTile[], pictures: TilePictures): Surface {
    const counts = new Array<number>(KINDS).fill(0);
    for (const { rx, ry, tileNum, terrainType } of tiles) {
        if (terrainType === undefined || terrainType === TerrainType.Clear || terrainType === TerrainType.Default || terrainType === TerrainType.Rough) {
            const surface = ground.surfaceOf(rx + ry * ground.width);
            const isSand = surface === Surface.Grass && findNamed(pictures.getTile(tileNum)?.owner?.setName ?? "") === Surface.Sand;
            counts[isSand ? Surface.Sand : surface]++;
        }
    }
    return counts.indexOf(Math.max(...counts));
}
function findNamed(setName: string): Surface | undefined {
    let named = kindByName.get(setName);
    if (named === undefined) {
        named = NAMES.find(([pattern]) => pattern.test(setName))?.[1] ?? null;
        kindByName.set(setName, named);
    }
    return named ?? undefined;
}
function expect(terrainType: number, setName: string, usual: Surface): Surface {
    switch (terrainType) {
        case TerrainType.Water:
            return Surface.Water;
        case TerrainType.Shore:
            return Surface.Sand;
        case TerrainType.Rock1:
        case TerrainType.Rock2:
        case TerrainType.Cliff:
        case TerrainType.Tunnel:
            return Surface.Rock;
    }
    const named = findNamed(setName);
    if (named !== undefined) {
        return named;
    }
    return terrainType === TerrainType.Pavement || terrainType === TerrainType.Railroad ? Surface.Hard
        : terrainType === TerrainType.Dirt ? Surface.Soil : usual;
}
/** @param isBroken Coasts and cliffs, where water and rock are to be expected */
function getExpectation(surface: Surface, isBroken: boolean, isSnowy: boolean): Float64Array {
    const expected = Float64Array.from(COMMON);
    if (!isSnowy) {
        expected[Surface.Snow] = 0;
    }
    if (isBroken) {
        expected[Surface.Hard] = 0;
        expected[Surface.Rock] = 0.1;
        expected[Surface.Water] = 0.25;
    }
    expected[surface] += surface === Surface.Hard ? ROAD : EXPECTED;
    const sum = expected.reduce((all, part) => all + part, 0);
    return expected.map((part) => part / sum);
}
/** @param heights Levels of the corners, see `GroundModel.corners` */
function createShape([near, back, right, front]: number[]): Shape {
    const rise = Math.max(0, back * LEVEL, (Math.max(near, right) - 1) * LEVEL);
    const places = new Uint16Array(PART_CELLS * PART_CELLS).map((_, cell) => {
        const x = ((cell % PART_CELLS) + 0.5) / PART_CELLS;
        const z = (Math.floor(cell / PART_CELLS) + 0.5) / PART_CELLS;
        const level = back + (x > z ? (right - back) * x + (front - right) * z : (front - near) * x + (near - back) * z);
        const row = Math.floor(rise + (x + z - level) * LEVEL);
        return Math.floor(((1 + x - z) * WIDTH) / 2) + Math.max(0, row) * WIDTH;
    });
    return { rise, places };
}
function readPicture(image: any, expected: Float64Array, isWet: boolean): Picture {
    // What stands up from the tile, like the face of a cliff, may cover a part of its ground.
    const { data, width, height } = new TmpDrawable().draw(image, WIDTH, HEIGHT);
    const { rise, places } = SHAPES[image.rampType] ?? SHAPES[0];
    const top = height - HEIGHT - rise;
    const pixels = new Uint8Array(WIDTH * (HEIGHT + rise));
    const counts = new Float64Array(256);
    for (const place of places) {
        const row = top + Math.floor(place / WIDTH);
        const color = row < 0 ? 0 : data[width - WIDTH + (place % WIDTH) + row * width];
        pixels[place] = color;
        counts[color]++;
    }
    const colors: number[] = [];
    for (let color = 1; color < 256; color++) {
        if (counts[color]) {
            colors.push(color);
        }
    }
    return { pixels, places, counts, colors, expected, isWet, kind: Surface.Rock, mask: 0 };
}
/** Finds the kind of ground of a picture, and the mask if there is more than one. */
function createMask(picture: Picture, judged: Float64Array): Uint8Array | undefined {
    const { counts, colors, expected, isWet } = picture;
    const found = new Float64Array(KINDS);
    for (const color of colors) {
        for (let kind = 0; kind < KINDS; kind++) {
            found[kind] += judged[color * KINDS + kind] * counts[color];
        }
    }
    const total = found.reduce((sum, part) => sum + part, 0);
    if (!total) {
        picture.kind = expected.indexOf(Math.max(...expected));
        return undefined;
    }
    const present = [...found.keys()].filter((kind) => found[kind] > total * LEAST_SHARE);
    picture.kind = found.indexOf(Math.max(...found));
    let mask: Uint8Array | undefined;
    if (present.length > 1) {
        mask = smooth(vote(picture, judged, present));
        const sizes = new Uint32Array(KINDS);
        mask.forEach((kind) => sizes[kind]++);
        picture.kind = sizes.indexOf(Math.max(...sizes));
        if (sizes[picture.kind] === mask.length) {
            mask = undefined;
        }
    }
    // The map and the picture disagree about the water.
    return mask ?? ((picture.kind === Surface.Water) === isWet ? undefined : new Uint8Array(PART_CELLS * PART_CELLS).fill(picture.kind));
}
/** Every cell of the mask goes to the kind that has the most votes around it. */
function vote({ pixels, places }: Picture, judged: Float64Array, kinds: number[]): Uint8Array {
    const mask = new Uint8Array(places.length);
    const best = new Float32Array(places.length).fill(-1);
    const votes = new Float32Array(pixels.length), spare = new Float32Array(pixels.length);
    for (const kind of kinds) {
        for (let i = 0; i < pixels.length; i++) {
            votes[i] = pixels[i] ? judged[pixels[i] * KINDS + kind] : 0;
        }
        for (let pass = 0; pass < 2; pass++) {
            blurRows(votes, spare);
            blurColumns(spare, votes);
        }
        for (let cell = 0; cell < places.length; cell++) {
            const found = votes[places[cell]];
            if (found > best[cell]) {
                best[cell] = found;
                mask[cell] = kind;
            }
        }
    }
    return mask;
}
/** Sum over the pixels up to two steps to the left and right. Outside of the picture there is nothing to add. */
function blurRows(from: Float32Array, to: Float32Array): void {
    for (let start = 0; start < from.length; start += WIDTH) {
        const last = start + WIDTH - 1;
        to[start] = from[start] + from[start + 1] + from[start + 2];
        to[start + 1] = from[start] + from[start + 1] + from[start + 2] + from[start + 3];
        for (let i = start + 2; i < last - 1; i++) {
            to[i] = from[i - 2] + from[i - 1] + from[i] + from[i + 1] + from[i + 2];
        }
        to[last - 1] = from[last - 3] + from[last - 2] + from[last - 1] + from[last];
        to[last] = from[last - 2] + from[last - 1] + from[last];
    }
}
/** The same for one step up and down. */
function blurColumns(from: Float32Array, to: Float32Array): void {
    const below = from.length - WIDTH;
    for (let i = 0; i < WIDTH; i++) {
        to[i] = from[i] + from[i + WIDTH];
        to[below + i] = from[below + i - WIDTH] + from[below + i];
    }
    for (let i = WIDTH; i < below; i++) {
        to[i] = from[i - WIDTH] + from[i] + from[i + WIDTH];
    }
}
/** Single cells go with their neighbours. */
function smooth(rough: Uint8Array): Uint8Array {
    const votes = new Uint8Array(KINDS), result = rough.slice();
    for (let row = 0, index = 0; row < PART_CELLS; row++) {
        const top = Math.max(0, row - 1), bottom = Math.min(PART_CELLS - 1, row + 1);
        for (let column = 0; column < PART_CELLS; column++, index++) {
            const left = Math.max(0, column - 1), right = Math.min(PART_CELLS - 1, column + 1);
            if (isAlike(rough, left, right, top, bottom)) {
                continue;
            }
            votes.fill(0);
            let best = rough[index];
            for (let r = top; r <= bottom; r++) {
                for (let c = left; c <= right; c++) {
                    const other = rough[c + r * PART_CELLS];
                    if (++votes[other] > votes[best]) {
                        best = other;
                    }
                }
            }
            result[index] = best;
        }
    }
    return result;
}
function isAlike(cells: Uint8Array, left: number, right: number, top: number, bottom: number): boolean {
    const first = cells[left + top * PART_CELLS];
    for (let r = top; r <= bottom; r++) {
        for (let c = left; c <= right; c++) {
            if (cells[c + r * PART_CELLS] !== first) {
                return false;
            }
        }
    }
    return true;
}
function join(masks: Uint8Array[]): { masks: Uint8Array; height: number } {
    const height = Math.max(1, Math.ceil(masks.length / PART_COLUMNS)) * PART_CELLS;
    const stride = PART_COLUMNS * PART_CELLS;
    const all = new Uint8Array(stride * height);
    masks.forEach((mask, n) => {
        const start = (n % PART_COLUMNS) * PART_CELLS + Math.floor(n / PART_COLUMNS) * PART_CELLS * stride;
        for (let row = 0; row < PART_CELLS; row++) {
            all.set(mask.subarray(row * PART_CELLS, (row + 1) * PART_CELLS), start + row * stride);
        }
    });
    return { masks: all, height };
}
