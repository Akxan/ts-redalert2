import { DIRECTIONS, directions } from "./directions";
import { CHAR, CHAR_TONES, GLOW, GLOW_TONES, OUTLINE, PAINT, PICTURE_STEP, Shading, SNOW, SNOW_TONES } from "./paints";
import { fromDirection } from "./rotation";
import type { Solid } from "./Solid";
import { readAxes, type Axes } from "./view";
/** Largest picture that can be drawn, in pixels. */
export const MAX_PICTURE = 256;
/** Where the light of the match comes from on the screen: right, down, towards the viewer. */
const LIGHT = [-0.675, -0.469, 0.57];
/** Half the width a voxel covers on the screen beyond its own pixel, so that no holes show between voxels. */
const REACH = 0.24;
/** The voxels of pictures lie farther apart, which shows as soon as they are turned. */
const PICTURE_REACH = 0.44;
/** Steps of depth per pixel. */
const DEPTH_SCALE = 16;
const EMPTY = -32768;
/** Whatever lies this far behind the pixel beside it is in its shade, in steps of depth. */
const CREASE = 3 * DEPTH_SCALE;
/** Light on the middle of broken pieces that lie on the ground. */
const LEVEL_LIGHT = 0.62;
const INSIDE = 8;
const TOP = 16;
/** Voxels from one rib on the inside to the next, of machines and of buildings. */
const RIBS = 6;
const BEAMS = 13;
/** Share of the inner side of a wall where the plaster came off, of 255. */
const BARE = 70;
/** Whatever the fire eats glows this far around its holes, of 255. */
const RIM = 15;
/** What happened to the surface of a solid, each from 0 to 255. */
export interface Wear {
    soot: number;
    heat: number;
    snow: number;
    /** Share that has crumbled away. */
    gone: number;
}
/** Where to draw a solid in the picture. */
export interface Placement {
    /** Size of the picture in pixels. */
    width: number;
    height: number;
    /** Centre of the solid in the picture, in pixels. */
    right: number;
    down: number;
    depth: number;
    /** Whatever is lower than this is below the ground, in voxels from the centre of the solid. */
    floor: number;
}
const depths = new Int16Array(MAX_PICTURE * MAX_PICTURE);
const pixels = new Uint8Array(MAX_PICTURE * MAX_PICTURE);
const looks = new Uint8Array(DIRECTIONS);
const light = new Float32Array(DIRECTIONS);
/** The axes for whatever stands as the match drew it, and the light its picture was painted with. */
const upright = readAxes(fromDirection(0));
const painted = new Float32Array(DIRECTIONS);
measureLight(upright, painted);
let darker: Uint8Array = new Uint8Array(0);
/** Light on whatever faces this direction as long as it stands as it was drawn, -1 to 1. */
export function getPaintedLight(facing: number): number {
    return painted[facing];
}
export function clearPicture(width: number, height: number): void {
    depths.fill(EMPTY, 0, width * height);
    pixels.fill(0, 0, width * height);
}
/** True for a picture that shows the same as in the match. */
export function isUpright(axes: Axes): boolean {
    return axes.every((value, i) => Math.abs(value - upright[i]) < 0.002);
}
/** Adds a solid to the picture that is being drawn. Several of them hide each other pixel by pixel. The axes are in its space. */
export function drawSolid(solid: Solid, axes: Axes, placement: Placement, wear: Wear): void {
    const { width, height, depth: centerDepth, floor } = placement;
    let { right: centerX, down: centerY } = placement;
    const { count, places, facings, paints, grain, glow, set } = solid;
    const { charred, shading } = set;
    const { soot, heat, snow, gone } = wear;
    const [rx, ry, rz, dx, dy, dz, nx, ny, nz, ux, uy, uz] = axes;
    const isModel = shading === Shading.Model;
    const isCopy = shading === Shading.Picture && isUpright(axes);
    const reach = isCopy ? 0 : isModel || shading === Shading.Carved ? REACH : PICTURE_REACH;
    // Few tones for what is dark, whatever the number of steps.
    const dim = isModel ? 2 : 1;
    const ribs = isModel ? RIBS : BEAMS;
    // What no fire can eat has the highest grain of all and stays dark.
    const rim = gone > 0 && heat > 0 ? Math.min(255, gone + RIM) : 0;
    darker = set.darker;
    lookAtDirections(axes, set.steps, shading);
    if (isCopy && count) {
        // Every voxel is a pixel of the picture, so they have to fall into the middle of the pixels here.
        centerX += toMiddle(centerX + rx * places[0] + ry * places[1] + rz * places[2]);
        centerY += toMiddle(centerY + dx * places[0] + dy * places[1] + dz * places[2]);
    }
    const lastColumn = width - 2;
    const lastRow = height - 2;
    for (let i = 0, p = 0; i < count; i++, p += 3) {
        const rough = grain[i];
        if (rough < gone) {
            continue;
        }
        const x = places[p];
        const y = places[p + 1];
        const z = places[p + 2];
        const look = looks[facings[i]];
        if (ux * x + uy * y + uz * z < floor || (isCopy && look & INSIDE)) {
            continue;
        }
        const right = centerX + rx * x + ry * y + rz * z;
        const down = centerY + dx * x + dy * y + dz * z;
        const depth = ((centerDepth + nx * x + ny * y + nz * z) * DEPTH_SCALE) | 0;
        const step = look & 7;
        let color: number;
        const hot = rough < rim ? heat - (rough - gone) * 9 : (glow[i] * heat) >> 8;
        if (hot > 24) {
            color = GLOW + Math.min(GLOW_TONES - 1, (hot * GLOW_TONES) >> 8);
        }
        else if (look & TOP && rough < snow) {
            color = SNOW + Math.min(SNOW_TONES - 1, step >> (dim - 1));
        }
        else if (look & INSIDE) {
            const rib = ((x + 600) | 0) % ribs === 0 || ((y + 600) | 0) % ribs === 0 || ((z + 600) | 0) % ribs === 0;
            color = isModel ? CHAR + (step >> dim) + (rib ? 2 : 0) : CHAR + Math.min(CHAR_TONES - 1, step + (rib ? 1 : rough < BARE ? -1 : 0) + 1);
        }
        else {
            color = paints[i] < PAINT ? paints[i] + (step >> dim) : rough < soot ? charred[paints[i] + step] : paints[i] + step;
        }
        const left = Math.max(1, (right - reach) | 0);
        const end = Math.min(lastColumn, (right + reach) | 0);
        const bottom = Math.min(lastRow, (down + reach) | 0);
        for (let row = Math.max(1, (down - reach) | 0); row <= bottom; row++) {
            for (let at = left + row * width, stop = end + row * width; at <= stop; at++) {
                if (depth > depths[at]) {
                    depths[at] = depth;
                    pixels[at] = color;
                }
            }
        }
    }
}
/**
 * Copies the picture to its place. Returns the number of rows below its middle that it covers.
 * @param isLined Whether it gets a dark line around it and shade in its creases, which painted pictures have already
 */
export function finishPicture(width: number, height: number, target: Uint8Array, start: number, stride: number, isLined: boolean): number {
    let lowest = height - 1;
    while (lowest > 0 && !pixels.subarray(lowest * width, (lowest + 1) * width).some((color) => color)) {
        lowest--;
    }
    for (let row = 0; row < height; row++) {
        const to = start + row * stride;
        if (!isLined) {
            target.set(pixels.subarray(row * width, (row + 1) * width), to);
            continue;
        }
        for (let column = 0; column < width; column++) {
            const at = column + row * width;
            const depth = depths[at];
            // Nothing is drawn into the outermost pixels, so all others have four neighbours.
            if (depth === EMPTY) {
                target[to + column] = isBeside(at, column, row, width, height) ? OUTLINE : 0;
                continue;
            }
            const isCrease = depths[at - width] - depth > CREASE || depths[at - 1] - depth > CREASE;
            target[to + column] = isCrease ? darker[pixels[at]] : pixels[at];
        }
    }
    return lowest - height / 2;
}
function isBeside(at: number, column: number, row: number, width: number, height: number): boolean {
    return (column > 0 && depths[at - 1] !== EMPTY) || (column < width - 1 && depths[at + 1] !== EMPTY) ||
        (row > 0 && depths[at - width] !== EMPTY) || (row < height - 1 && depths[at + width] !== EMPTY);
}
function lookAtDirections(axes: Axes, steps: number, shading: Shading): void {
    const [, , , , , , nx, ny, nz, ux, uy, uz] = axes;
    measureLight(axes, light);
    for (let i = 0; i < DIRECTIONS; i++) {
        const x = directions[i * 3];
        const y = directions[i * 3 + 1];
        const z = directions[i * 3 + 2];
        // Carved things are closed and some of their parts are only one voxel thick.
        const isInside = shading !== Shading.Carved && nx * x + ny * y + nz * z < -0.06;
        const facing = isInside ? -light[i] : light[i];
        const up = ux * x + uy * y + uz * z;
        const step = isInside || shading === Shading.Model ? facing * steps
            : PICTURE_STEP + (shading === Shading.Rubble ? (facing - LEVEL_LIGHT) * 4 : (facing - painted[i]) * 2);
        looks[i] = Math.min(steps - 1, Math.max(0, Math.round(step))) + (isInside ? INSIDE : 0) + ((isInside ? -up : up) > 0.45 ? TOP : 0);
    }
}
/** How directly the light falls on something that faces each of the directions, -1 to 1. */
function measureLight([rx, ry, rz, dx, dy, dz, nx, ny, nz]: Axes, target: Float32Array): void {
    const x = rx * LIGHT[0] + dx * LIGHT[1] + nx * LIGHT[2];
    const y = ry * LIGHT[0] + dy * LIGHT[1] + ny * LIGHT[2];
    const z = rz * LIGHT[0] + dz * LIGHT[1] + nz * LIGHT[2];
    for (let i = 0; i < DIRECTIONS; i++) {
        target[i] = x * directions[i * 3] + y * directions[i * 3 + 1] + z * directions[i * 3 + 2];
    }
}
/** Way to the middle of the pixel. */
function toMiddle(value: number): number {
    return Math.floor(value) + 0.5 - value;
}
