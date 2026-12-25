import { BufferAttribute } from 'three';
import { LAMP_INDEX, RAMP_START } from '../model/MasterPalette';
import type { LoadedModel, Paint } from '../model/ModelLibrary';
import { KIND_MASK, MaterialKind, POSITION_STEP } from '../model/ModelPack';
import { ModelSurface } from '../model/ModelSurface';
/** A hole in a wall of a model, everything at rest, in world units from the origin of the model. */
export interface Opening {
    /** Middle of the pane or of the leaf. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Out of the wall, a level unit vector. */
    readonly nx: number;
    readonly nz: number;
    readonly width: number;
    readonly height: number;
    /** How far the front of the wall lies before the pane. Less than 0 for what is put upon a wall. */
    readonly depth: number;
    /** Part of the model that carries it. */
    readonly part: number;
    /** Nothing closes it: one looks into the dark. */
    readonly isOpen: boolean;
}
/** What stands around a house: the windows of a car are none to shoot from. */
const YARD = /^(yard|garden|lot|base|sign|pumps|rocks|mast|dish|lantern|beam|burger|cooler|fan|vane|jib|stacks|monument|searchlight|garrison)/i;
/** Something is upright if its normal rises less than this. */
const UPRIGHT = 0.2;
/** World units between two panes of one window, and how much two walls of one plane may differ. */
const BAR = 6;
const PLANE = 2.5;
/** Size of windows that somebody fits in. */
const NARROWEST = 14;
const LOWEST = 13;
const TALLEST = 125;
/** Size of doors, and how high they may be above the ground. */
const DOOR = { narrowest: 30, widest: 92, lowest: 52, tallest: 106, highest: 40 };
/** Leaves are nailed upon the wall, this far before it. */
const LEAF = { least: 2.2, most: 4.8 };
/** World units per texel that nothing but a bar or a beam exceeds. */
const COARSE_TEXEL = 5;
/** How far a wall may lie before its panes, or behind them. */
const RECESS = 40;
/** An upright rectangle of a model, in the frame of its wall: along it (to the right of who looks at it), up, and out of it. */
interface Sheet {
    part: number;
    nx: number;
    nz: number;
    /** Distance of its plane from the origin. */
    off: number;
    left: number;
    right: number;
    low: number;
    high: number;
    isOpen: boolean;
    /** World units to the wall behind it, if that has been measured. */
    behind?: number;
}
/** A model at rest, for whoever measures it. */
export class HouseShape {
    /** x, y, z of the pivot of every part. */
    readonly origins: Float32Array;
    readonly surface: ModelSurface;
    /** The same walls seen from inside. */
    readonly inside: ModelSurface;
    /** Parts that are walls and roofs. */
    readonly isHouse: readonly boolean[];
    private readonly places: ArrayLike<number>;
    private readonly parts: ArrayLike<number>;
    /** @param paint What is painted on it: the picture itself lies on the graphics card alone as soon as it was drawn */
    constructor(readonly model: LoadedModel, readonly paint: Paint) {
        const { def, source: { attributes } } = model;
        this.places = attributes.position.array;
        this.parts = attributes.aPart.array;
        this.origins = new Float32Array(def.parts.length * 3);
        def.parts.forEach(({ parent, pivot }, i) => pivot.forEach((way, axis) => (this.origins[i * 3 + axis] = way + (parent < 0 ? 0 : this.origins[parent * 3 + axis]))));
        this.surface = new ModelSurface(model, '', false);
        this.inside = new ModelSurface(turnInsideOut(model), '', false);
        this.isHouse = def.parts.map(({ name }) => !YARD.test(name));
    }
    part(vertex: number): number {
        return this.parts[vertex * 4];
    }
    kind(vertex: number): MaterialKind {
        return this.parts[vertex * 4 + 1] & KIND_MASK;
    }
    get(vertex: number, axis: number): number {
        return this.places[vertex * 4 + axis] * POSITION_STEP + this.origins[this.parts[vertex * 4] * 3 + axis];
    }
    /** World units from a place out of a wall, or into it, to the first surface that looks towards it. */
    measure(x: number, y: number, z: number, nx: number, nz: number, reach: number, surface = this.surface): number | undefined {
        const hit = surface.cast({ x, y, z }, { x: nx, y: 0, z: nz }, { reach });
        return hit && Math.hypot(hit.x - x, hit.z - z);
    }
}
/** Every triangle looks the other way. */
function turnInsideOut(model: LoadedModel): LoadedModel {
    const range = model.range('', 'detail'), list = model.source.index.array.slice(range[0], range[0] + range[1]);
    for (let i = 0; i < list.length; i += 3) {
        const second = list[i + 1];
        list[i + 1] = list[i + 2];
        list[i + 2] = second;
    }
    return { ...model, tops: new Float32Array(0), source: { ...model.source, index: new BufferAttribute(list, 1) }, range: () => [0, list.length] };
}
/** Corners that are looked at in one go. */
const STRETCH = 2400;
/** Windows of a house, the largest first: panes of glass, lit ones, and holes that one looks into. */
export function* findWindows(shape: HouseShape, doors: readonly Opening[] = []): Generator<void, Opening[]> {
    const { model, isHouse } = shape, list = model.source.index.array, [first, count] = model.range('', 'detail'), sheets: Sheet[] = [];
    for (let i = first; i < first + count; i += 3) {
        if ((i - first) % STRETCH === STRETCH - 3) {
            yield;
        }
        const pane = isHouse[shape.part(list[i])] ? readPane(shape, i) : undefined;
        const sheet = pane && readSheet(shape, [list[i], list[i + 1], list[i + 2]], pane === 'hole');
        if (sheet) {
            join(sheets, sheet);
        }
    }
    // What came late may close the gap between two others.
    for (let before = 0; before !== sheets.length;) {
        before = sheets.length;
        sheets.splice(0).forEach((sheet) => join(sheets, sheet));
    }
    const windows: Opening[] = [];
    for (const sheet of sheets) {
        const { left, right, low, high } = sheet;
        if (right - left >= NARROWEST && high - low >= LOWEST && high - low <= TALLEST) {
            yield;
            const window = describe(sheet, findRecess(shape, sheet));
            if (!doors.some((door) => isWithin(window, door))) {
                windows.push(window);
            }
        }
    }
    return windows.sort((a, b) => b.width * b.height - a.width * a.height);
}
/** Doors of a house that its model does not name: leaves that hang upon a wall near the ground, and gates that stand open. */
export function* findDoors(shape: HouseShape): Generator<void, Opening[]> {
    const { model, isHouse } = shape, list = model.source.index.array, [first, count] = model.range('', 'detail'), sheets: Sheet[] = [];
    for (let i = first, seen = 0; i + 5 < first + count; i += 3) {
        if (++seen % (STRETCH / 6) === 0) {
            yield;
        }
        const corners = [...new Set([list[i], list[i + 1], list[i + 2], list[i + 3], list[i + 4], list[i + 5]])];
        if (corners.length !== 4) {
            continue;
        }
        const isOpen = readPane(shape, i) === 'hole', sheet = readSheet(shape, corners, isOpen);
        i += 3;
        if (!sheet || !(isHouse[sheet.part] || isBunkerDoor(shape, sheet))) {
            continue;
        }
        const { nx, nz, off, left, right, low, high } = sheet, width = right - left, height = high - low, along = (left + right) / 2;
        if (width < DOOR.narrowest || width > DOOR.widest || height < DOOR.lowest || height > DOOR.tallest || low > DOOR.highest) {
            continue;
        }
        // A little above its middle, there is nothing upon the leaf.
        const behind = shape.measure(nx * (off - 0.3) + nz * along, low + height * 0.8, nz * (off - 0.3) - nx * along, -nx, -nz, LEAF.most);
        if (behind === undefined || (!isOpen && (behind < LEAF.least - 0.3 || countTexels(shape, corners) * COARSE_TEXEL ** 2 < width * height))) {
            continue;
        }
        sheets.push({ ...sheet, behind });
    }
    const doors = sheets.filter((sheet) => !sheets.some((other) => other !== sheet && covers(other, sheet)));
    return pair(doors).map((sheet) => describe(sheet, -sheet.behind!));
}
/** The steel door of a bunker belongs to what stands around it. */
function isBunkerDoor({ model: { def } }: HouseShape, { part }: Sheet): boolean {
    return /^yard$/.test(def.parts[part].name) && /^bunker$/.test(def.parts[0].name);
}
/** What most of a triangle shows: glass, dark or lit, or a hole that is painted black. */
function readPane({ paint: { data, width, height, shrink }, model: { source: { attributes: { aTexel, aPart }, index: { array: list } } } }: HouseShape, at: number): 'glass' | 'hole' | undefined {
    const texel = aTexel.array;
    let glass = 0, holes = 0;
    for (const [a, b, c] of PROBES) {
        const u = texel[list[at] * 2] * a + texel[list[at + 1] * 2] * b + texel[list[at + 2] * 2] * c;
        const v = texel[list[at] * 2 + 1] * a + texel[list[at + 1] * 2 + 1] * b + texel[list[at + 2] * 2 + 1] * c;
        const tone = data[(Math.min(height - 1, Math.floor(v * shrink)) * width + Math.min(width - 1, Math.floor(u * shrink))) * 2];
        glass += tone >= RAMP_START.glass && tone < RAMP_START.glass + 8 || tone >= LAMP_INDEX.window && tone <= LAMP_INDEX.cool ? 1 : 0;
        holes += tone > 0 && tone <= DARKEST ? 1 : 0;
    }
    return glass * 2 >= PROBES.length ? 'glass' : holes * 2 >= PROBES.length && (aPart.array[list[at] * 4 + 1] & KIND_MASK) === MaterialKind.None ? 'hole' : undefined;
}
/** Tones up to this one show nothing but the dark. */
const DARKEST = 4;
const PROBES = [[0.34, 0.33, 0.33], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]] as const;
/** How many texels of the picture lie on a rectangle. */
function countTexels({ model: { source: { attributes: { aTexel: { array } } } } }: HouseShape, corners: readonly number[]): number {
    const u = corners.map((corner) => array[corner * 2]), v = corners.map((corner) => array[corner * 2 + 1]);
    return (Math.max(...u) - Math.min(...u)) * (Math.max(...v) - Math.min(...v));
}
/** Undefined if it is not upright. */
function readSheet(shape: HouseShape, corners: readonly number[], isOpen: boolean): Sheet | undefined {
    const [a, b, c] = corners, x = shape.get(a, 0), y = shape.get(a, 1), z = shape.get(a, 2);
    const ux = shape.get(b, 0) - x, uy = shape.get(b, 1) - y, uz = shape.get(b, 2) - z;
    const vx = shape.get(c, 0) - x, vy = shape.get(c, 1) - y, vz = shape.get(c, 2) - z;
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, flat = Math.hypot(fx, fz);
    if (Math.abs(fy) > UPRIGHT * Math.hypot(flat, fy) || flat < 1) {
        return undefined;
    }
    const nx = fx / flat, nz = fz / flat, sheet: Sheet = { part: shape.part(a), nx, nz, off: 0, left: Infinity, right: -Infinity, low: Infinity, high: -Infinity, isOpen };
    for (const vertex of corners) {
        const px = shape.get(vertex, 0), py = shape.get(vertex, 1), pz = shape.get(vertex, 2), along = px * nz - pz * nx;
        sheet.off += (px * nx + pz * nz) / corners.length;
        sheet.left = Math.min(sheet.left, along);
        sheet.right = Math.max(sheet.right, along);
        sheet.low = Math.min(sheet.low, py);
        sheet.high = Math.max(sheet.high, py);
    }
    return sheet;
}
/** Adds a pane to the window that it belongs to. */
function join(sheets: Sheet[], sheet: Sheet): void {
    const other = sheets.find((other) => isBeside(other, sheet, BAR));
    if (!other) {
        sheets.push({ ...sheet });
        return;
    }
    other.left = Math.min(other.left, sheet.left);
    other.right = Math.max(other.right, sheet.right);
    other.low = Math.min(other.low, sheet.low);
    other.high = Math.max(other.high, sheet.high);
}
/** Do two of them lie in one plane, no further apart than this? */
function isBeside(a: Sheet, b: Sheet, gap: number): boolean {
    return a.nx * b.nx + a.nz * b.nz > 0.995 && Math.abs(a.off - b.off) < PLANE && a.part === b.part && a.isOpen === b.isOpen
        && b.left < a.right + gap && b.right > a.left - gap && b.low < a.high + gap && b.high > a.low - gap;
}
/** Two leaves side by side are one door. */
function pair(doors: Sheet[]): Sheet[] {
    const pairs: Sheet[] = [];
    for (const door of doors) {
        const other = pairs.find((other) => isBeside(other, door, BAR) && Math.abs(other.low - door.low) < 2 && other.right - other.left < DOOR.widest);
        if (other) {
            other.left = Math.min(other.left, door.left);
            other.right = Math.max(other.right, door.right);
        }
        else {
            pairs.push({ ...door });
        }
    }
    return pairs;
}
/** Does something in the same wall hide it? */
function covers(large: Sheet, small: Sheet): boolean {
    return large.nx * small.nx + large.nz * small.nz > 0.995 && Math.abs(large.off - small.off) < 12 && small.left > large.left - 3 && small.right < large.right + 3
        && small.low > large.low - 3 && small.high < large.high + 3 && (large.right - large.left) * (large.high - large.low) > (small.right - small.left) * (small.high - small.low);
}
/** Is the middle of a window in a door? */
function isWithin(window: Opening, door: Opening): boolean {
    const x = window.x - door.x, z = window.z - door.z;
    return door.nx * window.nx + door.nz * window.nz > 0.9 && Math.abs(x * door.nx + z * door.nz) < 14 && Math.abs(x * door.nz - z * door.nx) < door.width / 2 && Math.abs(window.y - door.y) < door.height / 2;
}
/** How far the wall lies before a pane: next to it there may be shutters and eaves, but nothing lies deeper than the wall. */
function findRecess(shape: HouseShape, { nx, nz, off, left, right, low, high }: Sheet): number {
    const found: number[] = [], middle = (low + high) / 2, centre = (left + right) / 2, out = off + RECESS;
    for (const [along, y] of [[left - 7, middle], [right + 7, middle], [left - 28, middle], [right + 28, middle], [centre, high + 7], [centre, low - 7], [centre, high + 16], [centre, low - 14]] as const) {
        const way = shape.measure(nx * out + nz * along, y, nz * out - nx * along, -nx, -nz, RECESS + 12);
        if (way !== undefined) {
            found.push(RECESS - way);
        }
    }
    found.sort((a, b) => a - b);
    // A single one may have looked past a corner of the house.
    return found.find((way, i) => found[i + 1] - way < 1.5) ?? found[0] ?? 0;
}
function describe({ part, nx, nz, off, left, right, low, high, isOpen }: Sheet, depth: number): Opening {
    const along = (left + right) / 2;
    return { x: nx * off + nz * along, y: (low + high) / 2, z: nz * off - nx * along, nx, nz, width: right - left, height: high - low, depth, part, isOpen };
}
