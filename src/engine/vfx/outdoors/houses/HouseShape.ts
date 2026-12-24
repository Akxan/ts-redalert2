import { SurfaceKind } from "@/engine/gfx/weathering/SurfaceKind";
import { FACES_SKY } from "@/engine/gfx/weathering/SurfaceReader";
import type { FinishedMap } from "@/engine/gfx/weathering/WearAtlas";
import { BYTES_PER_PLACE, readPlace, type PlaceWear } from "@/engine/gfx/weathering/wearFormat";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Facade } from "../../life/Facade";
import type { GameImage } from "../../life/ImageOutline";
/** A place on the canvas of a picture. */
export interface Spot {
    readonly x: number;
    readonly y: number;
}
/** The lower edge of a roof, column by column from the left to the right. */
export interface Eave {
    readonly left: number;
    /** Row of the first wall pixel below the edge */
    readonly rows: readonly number[];
    /** Rows from there down to the ground or to the next roof */
    readonly falls: readonly number[];
}
export interface Window extends Spot {
    /** Somebody has the light on. */
    readonly isLit: boolean;
}
/** What the weather has to know about the picture of a building. */
export interface HouseShape {
    /** The longest first. */
    readonly eaves: readonly Eave[];
    /** Places on the roofs, in no order. */
    readonly roof: readonly Spot[];
    readonly windows: readonly Window[];
    /** Share of the roof that is sheet metal or painted, the rest are tiles, tar and boards. */
    readonly metal: number;
}
/** Shorter edges and lower steps are ornaments. */
const EAVE_LENGTH = 7;
const EAVE_FALL = 9;
const MOST_EAVES = 9;
/** Rows of a cornice or a sill that do not end a wall. */
const SILL = 3;
/** Roofs are at least this high above the ground, in pixels. Lower ones are yards. */
const ROOF_HEIGHT = 9;
const ROOF_SPOTS = 120;
const CELL = 9;
const WINDOW_PIXELS = [6, 44] as const;
const MOST_WINDOWS = 22;
/** Brightness of the darkest walls, a hole in them is darker. 0 to 255 */
const HOLE = 38;
/** Colour of a lamp behind a pane: this bright, and so much more red than blue. */
const LAMP = 150;
const WARMTH = 1.35;
const place: PlaceWear = { wear: 0, snow: 0, kind: 0, run: 0, up: 0, foot: 0 };
/**
 * Finds edges, roofs and windows with the help of the map that tells walls from roofs.
 * @param getColor 0xrrggbb of a colour of the picture
 */
export function readHouse(image: GameImage, map: FinishedMap, facade: Facade, getColor: (index: number) => number, random: VfxRandom): HouseShape {
    const { width, height } = image;
    const read = (column: number, row: number) => readPlace(map.data, map.first + row * map.stride + column * BYTES_PER_PLACE, place);
    const eaves = findEaves(image, facade, read);
    const roof: Spot[] = [];
    let roofs = 0, metals = 0;
    const cells = new Map<number, { x: number; y: number; count: number; lit: number }>();
    for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
            const color = image.imageData[column + row * width];
            if (!color) {
                continue;
            }
            const { up, kind } = read(column, row), x = image.x + column, y = image.y + row;
            if (up >= FACES_SKY) {
                if (kind !== SurfaceKind.None && facade.getLeastHeight(x, y) >= ROOF_HEIGHT) {
                    // Every place has the same chance to be one of them.
                    const slot = roofs < ROOF_SPOTS ? roofs : random.int(0, roofs);
                    if (slot < ROOF_SPOTS) {
                        roof[slot] = { x, y };
                    }
                    roofs++;
                    metals += Number(kind === SurfaceKind.Metal || kind === SurfaceKind.Paint || kind === SurfaceKind.Copper);
                }
            }
            else if (facade.isOnWall(x, y)) {
                const hex = getColor(color), red = hex >> 16, isLit = red > LAMP && red > (hex & 255) * WARMTH && ((hex >> 8) & 255) > red * 0.6;
                if (isLit || kind === SurfaceKind.Glass || Math.max(red, (hex >> 8) & 255, hex & 255) < HOLE) {
                    const key = Math.floor(x / CELL) + Math.floor(y / CELL) * 1000;
                    const cell = cells.get(key) ?? { x: 0, y: 0, count: 0, lit: 0 };
                    cell.x += x;
                    cell.y += y;
                    cell.count++;
                    cell.lit += Number(isLit);
                    cells.set(key, cell);
                }
            }
        }
    }
    return { eaves, roof, windows: chooseWindows([...cells.values()], random), metal: roofs ? metals / roofs : 0 };
}
function chooseWindows(cells: readonly { x: number; y: number; count: number; lit: number }[], random: VfxRandom): Window[] {
    const windows: Window[] = [];
    const candidates = cells.filter(({ count }) => count >= WINDOW_PIXELS[0] && count <= WINDOW_PIXELS[1])
        .map((cell) => ({ cell, order: random.next() })).sort((a, b) => a.order - b.order);
    for (const { cell: { x, y, count, lit } } of candidates) {
        const window = { x: Math.round(x / count), y: Math.round(y / count), isLit: lit > count / 3 };
        if (windows.length < MOST_WINDOWS && windows.every((other) => Math.abs(other.x - window.x) + Math.abs(other.y - window.y) >= CELL)) {
            windows.push(window);
        }
    }
    return windows;
}
function findEaves(image: GameImage, facade: Facade, read: (column: number, row: number) => PlaceWear): Eave[] {
    const { width, height, imageData, x: left, y: top } = image;
    const isSolid = (column: number, row: number) => row < height && imageData[column + row * width] !== 0;
    const open: { left: number; rows: number[]; falls: number[] }[] = [];
    const found: Eave[] = [];
    for (let column = 0; column < width; column++) {
        const x = left + column;
        const free = new Set(open);
        for (let row = 1; row < height; row++) {
            if (!isSolid(column, row) || read(column, row).run !== 1 || facade.getLeastHeight(x, top + row) < ROOF_HEIGHT) {
                continue;
            }
            const fall = measureFall(column, row, isSolid, read);
            if (fall < EAVE_FALL) {
                continue;
            }
            const last = [...free].find(({ rows }) => Math.abs(rows[rows.length - 1] - (top + row)) <= 1);
            if (last) {
                free.delete(last);
                last.rows.push(top + row);
                last.falls.push(fall);
            }
            else {
                open.push({ left: x, rows: [top + row], falls: [fall] });
            }
            row += fall - 1;
        }
        for (const eave of free) {
            open.splice(open.indexOf(eave), 1);
            found.push(eave);
        }
    }
    return [...found, ...open].filter(({ rows }) => rows.length >= EAVE_LENGTH)
        .sort((a, b) => b.rows.length - a.rows.length).slice(0, MOST_EAVES);
}
/** Rows of wall below an edge. */
function measureFall(column: number, row: number, isSolid: (column: number, row: number) => boolean, read: (column: number, row: number) => PlaceWear): number {
    let fall = 0, roofs = 0;
    for (let below = row; isSolid(column, below) && roofs <= SILL; below++) {
        fall++;
        roofs = read(column, below).up >= FACES_SKY ? roofs + 1 : 0;
    }
    return fall - roofs;
}
