import { MATERIAL_KINDS } from "@/engine/view3d/material/PaletteTexture";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { LAMP_INDEX, RAMP_START } from "@/engine/view3d/model/MasterPalette";
import { KIND_MASK, MaterialKind, POSITION_STEP, type ModelDef } from "@/engine/view3d/model/ModelPack";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import { VfxRandom } from "../../core/VfxRandom";
import { PIXEL_STEP, type Point } from "../../life/Facade";
import type { Eave, HouseShape, Window } from "./HouseShape";
/** The edge of a roof of a model, in the space of the model. */
export interface ModelEave extends Eave {
    /** x, y, z of every column. */
    readonly places: readonly number[];
    /** Unit vector away from the house. */
    readonly outX: number;
    readonly outZ: number;
    /** World units that the roof goes on behind the edge, `DEEPEST` at most, and how much it rises there per unit. */
    readonly depth: number;
    readonly slope: number;
    /** Share of the water of a sloping roof that runs over it. */
    readonly water: number;
}
/** The same for a window. */
interface ModelWindow extends Window {
    readonly z: number;
}
/** What the weather finds on a model, where `HouseShape` has the pixels of a picture. All sides of it, for one can walk around it. */
export interface ModelShape extends HouseShape {
    readonly eaves: readonly ModelEave[];
    readonly roof: readonly Point[];
    readonly windows: readonly ModelWindow[];
    /** The tip of whatever is highest. */
    readonly top: Readonly<Point>;
}
/** World units between two looks from above. Two of them make a column, so that no narrow parapet is missed. */
const FINE = PIXEL_STEP / 2;
/** World units: lower ones are yards, a smaller step is a cornice or a bench. */
const ROOF_HEIGHT = 9 * PIXEL_RISE;
const EAVE_FALL = 9 * PIXEL_RISE;
/** Columns of the shortest edge, of all edges of a house together, and the most of one. */
const SHORTEST = 7;
const MOST_COLUMNS = 460;
const LONGEST = 48;
/** World units from one column to the next by which an edge may rise. The water of a steeper one runs along it and not over it. */
const LEVEL = 3.2;
/** Columns behind an edge where the roof tells which way its water runs, and the slope from which on all of it comes here. */
const BEHIND = 4;
const STEEP = 0.12;
/** Share of the water that runs over the edge of a flat roof, and over a parapet. */
const FLAT = 0.6;
const WALLED = 0.3;
/** Columns behind an edge up to which the roof is followed, and the steepest one from one to the next. Beyond that a wall begins. */
const FOLLOWED = 3;
export const DEEPEST = FOLLOWED * PIXEL_STEP;
const STEEPEST = 1.4 * PIXEL_STEP;
const ROOF_SPOTS = 120;
/** World units of wall for one look at its picture, the most looks at one triangle, and how far apart windows are at least. */
const WALL_LOOK = 1100;
const MOST_LOOKS = 24;
const WINDOW_GAP = 75;
const MOST_WINDOWS = 22;
/** Parts that turn or swing: what drips from them drips somewhere else in the next moment. */
const MOVING = /turret|barrel|crane|boom|jib|rotor|blades|flag|garrison/i;
/** Colours of a ramp of the palette. */
const TONES = 8;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const shapes = new WeakMap<LoadedModel, Map<string, ModelShape>>();
/** Whether it is known already, so that `readModel` takes no time. */
export function isModelRead({ model, state }: { readonly model: LoadedModel; readonly state: string }): boolean {
    return !!shapes.get(model)?.has(state);
}
/** @param state As in `Figure.state` */
export function readModel(model: LoadedModel, state: string): ModelShape {
    let known = shapes.get(model);
    if (!known) {
        shapes.set(model, known = new Map());
    }
    const key = model.def.states?.[state] ? state : "";
    let shape = known.get(key);
    if (!shape) {
        known.set(key, shape = readRoofs(model, key));
    }
    return shape;
}
export function isModelShape(shape: HouseShape | undefined): shape is ModelShape {
    return !!shape && "top" in shape;
}
/** How high a model is where one looks at it from above, and what it is made of there. */
class Relief {
    /** Columns of a picture along both axes, one free column around all of it. */
    readonly width: number;
    readonly depth: number;
    private readonly heights: Float32Array;
    private readonly kinds: Uint8Array;
    constructor(private readonly minX: number, private readonly minZ: number, maxX: number, maxZ: number) {
        this.minX -= PIXEL_STEP;
        this.minZ -= PIXEL_STEP;
        this.width = Math.ceil((maxX - this.minX) / PIXEL_STEP) + 1;
        this.depth = Math.ceil((maxZ - this.minZ) / PIXEL_STEP) + 1;
        this.heights = new Float32Array(this.width * this.depth * 4);
        this.kinds = new Uint8Array(this.width * this.depth * 4);
    }
    /** Adds a triangle that looks up. Its corners are x, y, z in world units. */
    add([ax, ay, az, bx, by, bz, cx, cy, cz]: readonly number[], kind: number): void {
        const { heights, kinds, minX, minZ, width, depth } = this;
        const size = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        if (Math.abs(size) < 1e-6) {
            return;
        }
        const firstX = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - minX) / FINE - 0.5)), lastX = Math.min(width * 2 - 1, Math.floor((Math.max(ax, bx, cx) - minX) / FINE - 0.5));
        const firstZ = Math.max(0, Math.ceil((Math.min(az, bz, cz) - minZ) / FINE - 0.5)), lastZ = Math.min(depth * 2 - 1, Math.floor((Math.max(az, bz, cz) - minZ) / FINE - 0.5));
        for (let j = firstZ; j <= lastZ; j++) {
            const z = minZ + (j + 0.5) * FINE;
            for (let i = firstX; i <= lastX; i++) {
                const x = minX + (i + 0.5) * FINE;
                const b = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / size, c = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / size;
                if (b >= -0.001 && c >= -0.001 && b + c <= 1.001) {
                    const height = ay + b * (by - ay) + c * (cy - ay), at = j * width * 2 + i;
                    if (height > heights[at]) {
                        heights[at] = height;
                        kinds[at] = kind;
                    }
                }
            }
        }
    }
    /** 0 where there is nothing. */
    heightAt(column: number, row: number): number {
        const { width, depth, heights } = this, at = row * 2 * width * 2 + column * 2;
        return column < 0 || row < 0 || column >= width || row >= depth ? 0
            : Math.max(heights[at], heights[at + 1], heights[at + width * 2], heights[at + width * 2 + 1]);
    }
    kindAt(column: number, row: number): number {
        return this.kinds[row * 2 * this.width * 2 + column * 2];
    }
    /** Sets x and z of a place to where the roof ends on one side of it, and y to how high it is there. */
    findRim(column: number, row: number, outX: number, outZ: number, target: Point): void {
        const { width, heights } = this, first = row * 2 * width * 2 + column * 2;
        // Two looks lie on the far side, and the other two are the ones before them.
        const far = first + Math.max(0, outX) + Math.max(0, outZ) * width * 2, next = outX ? width * 2 : 1, back = outX + outZ * width * 2;
        const outer = Math.max(heights[far], heights[far + next]), inner = Math.max(heights[far - back], heights[far - back + next]);
        const reaches = outer > inner - STEEPEST;
        target.x = this.placeX(column) + (reaches ? outX * FINE : 0);
        target.y = reaches ? outer : inner;
        target.z = this.placeZ(row) + (reaches ? outZ * FINE : 0);
    }
    placeX(column: number): number {
        return this.minX + (column + 0.5) * PIXEL_STEP;
    }
    placeZ(row: number): number {
        return this.minZ + (row + 0.5) * PIXEL_STEP;
    }
}
function readRoofs(model: LoadedModel, state: string): ModelShape {
    const random = VfxRandom.fromName(model.name), top = { x: 0, y: 0, z: 0 }, windows: ModelWindow[] = [], relief = look(model, state, top, windows, random);
    const roof: Point[] = [];
    let roofs = 0, metals = 0;
    for (let row = 0; row < relief.depth; row++) {
        for (let column = 0; column < relief.width; column++) {
            const height = relief.heightAt(column, row);
            if (height < ROOF_HEIGHT) {
                continue;
            }
            // Every place has the same chance to be one of them.
            const slot = roofs < ROOF_SPOTS ? roofs : random.int(0, roofs), kind = relief.kindAt(column, row);
            if (slot < ROOF_SPOTS) {
                roof[slot] = { x: relief.placeX(column), y: height, z: relief.placeZ(row) };
            }
            roofs++;
            metals += Number(kind === MaterialKind.Metal || kind === MaterialKind.Copper || kind === MaterialKind.Burnt);
        }
    }
    return { eaves: findEaves(relief), roof, top, windows: thin(windows, random), metal: roofs ? metals / roofs : 0 };
}
function thin(candidates: readonly ModelWindow[], random: VfxRandom): ModelWindow[] {
    const windows: ModelWindow[] = [];
    for (const { window } of candidates.map((window) => ({ window, order: random.next() })).sort((a, b) => a.order - b.order)) {
        if (windows.length < MOST_WINDOWS && windows.every(({ x, y, z }) => Math.abs(x - window.x) + Math.abs(y - window.y) + Math.abs(z - window.z) >= WINDOW_GAP)) {
            windows.push(window);
        }
    }
    return windows;
}
/** The way from the origin of the model to the pivot of each part, everything at rest. */
function findOrigins({ parts }: ModelDef): Float32Array {
    const origins = new Float32Array(parts.length * 3);
    parts.forEach(({ parent, pivot }, i) => pivot.forEach((way, axis) => origins[i * 3 + axis] = way + (parent < 0 ? 0 : origins[parent * 3 + axis])));
    return origins;
}
/** Which parts stay where they are. */
function findStill({ parts, anims = {} }: ModelDef): boolean[] {
    const moving = new Set(Object.values(anims).flatMap((anim) => anim.kind === "slide" ? [] : "parts" in anim ? anim.parts : [anim.part])), still: boolean[] = [];
    parts.forEach(({ name, parent }, i) => still.push(!moving.has(i) && !MOVING.test(name) && (parent < 0 || still[parent])));
    return still;
}
/** Goes through all triangles once. @param windows Gets glass and lit panes in the walls, more than are needed */
function look(model: LoadedModel, state: string, top: Point, windows: ModelWindow[], random: VfxRandom): Relief {
    const { def, source: { index: { array: corners }, picture, attributes: { position: { array: p }, aPart: { array: marks }, aTexel: { array: texels } } } } = model;
    const origins = findOrigins(def), still = findStill(def), [minX, , minZ, maxX, , maxZ] = def.bounds, relief = new Relief(minX, minZ, maxX, maxZ);
    const { data, width } = picture.image as { data: Uint8Array; width: number };
    // An antenna is no roof, but the first one to shed its ice. Bolts and handles are only drawn close up.
    const [first, count] = model.range(state, "core"), places = new Array<number>(9);
    for (let i = first; i < first + count; i += 3) {
        const own = corners[i] * 4, part = marks[own];
        // What sways in the wind is a flag or a tree.
        if (!still[part] || marks[own + 2] > 0) {
            continue;
        }
        for (let k = 0; k < 3; k++) {
            const at = corners[i + k] * 4;
            for (let axis = 0; axis < 3; axis++) {
                places[k * 3 + axis] = p[at + axis] * POSITION_STEP + origins[part * 3 + axis];
            }
            if (places[k * 3 + 1] > top.y) {
                [top.x, top.y, top.z] = [places[k * 3], places[k * 3 + 1], places[k * 3 + 2]];
            }
        }
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = places;
        const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        const size = Math.hypot(nx, ny, nz), a = corners[i] * 2, b = corners[i + 1] * 2, c = corners[i + 2] * 2;
        if (ny > 0.15 * size) {
            relief.add(places, marks[own + 1] & KIND_MASK || MATERIAL_KINDS[data[(texels[a + 1] * width + texels[a]) * 2]]);
        }
        else if (ny > -0.3 * size && Math.max(ay, by, cy) >= ROOF_HEIGHT) {
            for (let looks = Math.min(MOST_LOOKS, random.round(size / 2 / WALL_LOOK)); looks > 0; looks--) {
                let u = random.next(), v = random.next();
                if (u + v > 1) {
                    [u, v] = [1 - u, 1 - v];
                }
                const across = Math.floor(texels[a] + u * (texels[b] - texels[a]) + v * (texels[c] - texels[a])), down = Math.floor(texels[a + 1] + u * (texels[b + 1] - texels[a + 1]) + v * (texels[c + 1] - texels[a + 1]));
                const color = data[(down * width + across) * 2], isLit = color >= LAMP_INDEX.window && color <= LAMP_INDEX.cool;
                if (isLit || (color >= RAMP_START.glass && color < RAMP_START.glass + TONES)) {
                    windows.push({ x: ax + u * (bx - ax) + v * (cx - ax), y: ay + u * (by - ay) + v * (cy - ay), z: az + u * (bz - az) + v * (cz - az), isLit });
                }
            }
        }
    }
    return relief;
}
interface OpenEave {
    readonly places: number[];
    readonly falls: number[];
    /** Where its last column is, across its own direction. */
    across: number;
    height: number;
    /** Sums over all columns, see `ModelEave`. */
    water: number;
    depth: number;
    slope: number;
}
const rim: Point = { x: 0, y: 0, z: 0 };
/** Runs of places from where it goes down at least `EAVE_FALL`, for each of the four directions. */
function findEaves(relief: Relief): ModelEave[] {
    const found: ModelEave[] = [];
    for (const [outX, outZ] of SIDES) {
        const lengths = outX ? relief.depth : relief.width, crosses = outX ? relief.width : relief.depth;
        let open: OpenEave[] = [];
        const close = (eaves: readonly OpenEave[]): void => {
            for (const { places, falls, water, depth, slope } of eaves) {
                const { length } = falls;
                if (length >= SHORTEST) {
                    found.push({ places, falls, rows: falls, left: 0, outX, outZ, depth: depth / length, slope: slope / length, water: water / length });
                }
            }
        };
        for (let along = 0; along < lengths; along++) {
            const free = new Set(open);
            for (let across = 0; across < crosses; across++) {
                const column = outX ? across : along, row = outX ? along : across, height = relief.heightAt(column, row);
                const fall = height < ROOF_HEIGHT ? 0 : height - relief.heightAt(column + outX, row + outZ);
                if (fall < EAVE_FALL) {
                    continue;
                }
                const behind = relief.heightAt(column - outX * BEHIND, row - outZ * BEHIND), slope = (behind - height) / (BEHIND * PIXEL_STEP);
                const water = slope > STEEP ? 1 : slope > -0.02 ? FLAT : WALLED;
                let last = [...free].find((eave) => Math.abs(eave.across - across) <= 1 && Math.abs(eave.height - height) <= LEVEL);
                if (last && last.falls.length < LONGEST) {
                    free.delete(last);
                }
                else {
                    open.push(last = { places: [], falls: [], across, height, water: 0, depth: 0, slope: 0 });
                }
                relief.findRim(column, row, outX, outZ, rim);
                last.places.push(rim.x, rim.y, rim.z);
                last.falls.push(fall / PIXEL_RISE);
                let depth = 0, top = height;
                for (let step = 1; step <= FOLLOWED; step++) {
                    const next = relief.heightAt(column - outX * step, row - outZ * step);
                    if (Math.abs(next - top) > STEEPEST) {
                        break;
                    }
                    top = next;
                    depth += PIXEL_STEP;
                }
                last.depth += Math.max(depth, FINE);
                last.slope += depth ? Math.max(0, (top - height) / depth) : 0;
                last.across = across;
                last.height = height;
                last.water += water;
            }
            close([...free]);
            open = open.filter((eave) => !free.has(eave));
        }
        close(open);
    }
    let left = MOST_COLUMNS;
    return found.sort((a, b) => b.falls.length * b.water - a.falls.length * a.water).filter(({ falls }) => (left -= falls.length) >= 0);
}
