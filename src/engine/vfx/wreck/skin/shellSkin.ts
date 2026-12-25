import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { RAMP_START } from "@/engine/view3d/model/MasterPalette";
import { MaterialKind } from "@/engine/view3d/model/ModelPack";
import { VfxRandom } from "../../core/VfxRandom";
import type { Steps } from "../art/ArtCache";
import type { Footprint } from "../art/footprint";
import { OPENING_GLOW, type ShellArt, type SpireArt } from "../art/shellArt";
import { shatterSolid } from "../solid/carve";
import type { Core } from "../solid/paints";
import type { Part, Voxels } from "../solid/Solid";
import { METER } from "@/engine/view3d/things/proportions";
import { VOXEL } from "../units";
import { connect, cutSkin, type SkinFrame, type SkinMesh } from "./SkinMesh";
import { findOwner, locatePivot } from "./modelParts";
import { createSkinModel, findArea, findNormal, Surface, type SkinnedSolid } from "./SkinModel";
import { createSkinPart, readSkin, SKIN_PAINTS } from "./skinPart";
const TILE = 256;
/** Longest edge of a triangle in world units: walls break into blocks that small. */
const EDGE = 38;
const TRIANGLES = 6500;
/** Light, sparks and whatever only shows while it works. */
const NO_PARTS = /Spark|^halo|^swell|^pour|^flare$|^welder|^charge/;
/** What stands on a building and can fall as a whole. */
const SPIRE = /^(stacks?|mast|antenna|dish|radar|crane|statue|flag|crown|gantry|sign|sphere|globe|orb|claws|cups|chimney|sender|cooler)\d*$/;
/** Turns towards its target. */
const GUN = /^turret\d?$/;
const MOST_SPIRES = 5;
/** Smaller ones stay with the rest, in voxels. */
const SPIRE_HEIGHT = 7;
/** Level surfaces below this height are the ground around a building, in voxels. */
const GROUND = 2.6;
/** Voxels from floor to floor: three metres. */
const STOREY = (3 * METER) / VOXEL;
/** Squares of a floor, in voxels. */
const SQUARE = 44 / VOXEL;
/** Squares from one wall between two rooms to the next, and how many of them were never built. */
const ROOM = 4;
const NO_WALL = 0.35;
/** Squares from one column to the next, voxels across a column, and how many beams already fell out. */
const BAY = 5;
const POST = 2.2;
const NO_BEAM = 0.12;
/** Colours of glass and of lamps: fire and light shine through such places. */
const isWindow = (color: number) => (color >= RAMP_START.glass && color < RAMP_START.glass + 8) || color >= 240;
/** Voxels of a floor that are missing below a roof, and thickness of floors and inner walls. */
const HEADROOM = 9;
const FLOOR_DEPTH = 2.6;
/** The lowest floor lies so high above the ground. Many models have a plate below them, it covers that. */
const SLAB_HEIGHT = 0.4;
const TOWER_SHAPE = 1.6;
const TOWER_TILES = 4;
export interface ShellSkinOptions {
    footprint: Pick<Footprint, "width" | "depth">;
    core: Core;
    isPlain: boolean;
}
/** A building of the 3D view that can be taken to pieces, cut out of its own model. Its space is that of `ShellArt`. */
export function* skinShell(model: LoadedModel, { footprint: { width, depth }, core, isPlain }: ShellSkinOptions): Steps<ShellArt> {
    const mesh = yield* cutSkin(model, {
        frame: placeModel(width, depth), state: "damaged", isPlain, edge: EDGE, most: TRIANGLES, pick: (part) => !NO_PARTS.test(part),
    });
    if (!mesh) {
        return undefined;
    }
    yield;
    const voxels = readSkin(mesh, core);
    voxels.glow = mesh.colors.map((color) => isWindow(color) ? OPENING_GLOW : 0);
    yield;
    const { parts: names } = model.def;
    const spireOf = names.map((_, i) => findOwner(names, i, SPIRE));
    const gunOf = names.map((_, i) => findOwner(names, i, GUN));
    const groups = new Map<number, number[]>([[-1, []]]);
    const ground: number[] = [];
    const guns: number[] = [];
    for (let i = 0; i < mesh.count; i++) {
        const spire = spireOf[mesh.parts[i]];
        if (gunOf[mesh.parts[i]] >= 0) {
            guns.push(i);
        }
        else if (isGround(mesh, voxels, i)) {
            ground.push(i);
        }
        else if (groups.has(spire)) {
            groups.get(spire)!.push(i);
        }
        else {
            groups.set(spire, [i]);
        }
    }
    const mount = gunOf.find((part) => part >= 0);
    const gun = guns.length ? { part: createSkinPart(voxels, guns), foot: locatePivot(names, mount!, mesh.frame) } : undefined;
    const rest = groups.get(-1)!;
    groups.delete(-1);
    const spires: SpireArt[] = [];
    for (const [, group] of [...groups].sort(([, a], [, b]) => b.length - a.length)) {
        yield;
        const part = createSkinPart(voxels, group);
        const lowest = findLowest(part);
        if (rest.length && spires.length < MOST_SPIRES && part.solid.half[2] * 2 > SPIRE_HEIGHT) {
            spires.push({ part, foot: { x: part.center.x, y: part.center.y, z: lowest } });
        }
        else {
            rest.push(...group);
        }
    }
    if (!rest.length) {
        return undefined;
    }
    yield;
    const whole = createSkinPart(voxels, rest);
    const height = whole.center.z + findHighest(whole);
    const isTower = width * depth <= TOWER_TILES * TILE * TILE && height > TOWER_SHAPE * 2 * Math.max(whole.solid.half[0], whole.solid.half[1]);
    yield;
    const room = isTower ? undefined : new Room(mesh, whole);
    const inside = room && createFloors(mesh, room, height, core);
    yield;
    yield* rehearse(whole);
    yield;
    const frame = room && createFrame(mesh, room, height);
    yield;
    const floor = room && createSlab(mesh, room, core);
    yield;
    return {
        openings: Uint32Array.from(rest.keys()).filter((voxel) => whole.solid.glow[voxel] === OPENING_GLOW),
        whole, spires, paints: SKIN_PAINTS[core], height, isTower, inside, frame, floor,
        ground: ground.length ? createSkinPart(voxels, ground) : undefined, gun,
    };
}
let isRehearsed = false;
/** Breaks the first one for nobody. Browsers are slow at whatever they do for the first time, and that must not be in the moment in which a building falls. */
function* rehearse({ solid }: Part): Generator<undefined, void, undefined> {
    if (!isRehearsed) {
        isRehearsed = true;
        const pieces = shatterSolid(solid, 9, VfxRandom.fromName("rehearsal")).map((part) => part.solid as SkinnedSolid);
        yield;
        createSkinModel(pieces);
        yield;
    }
}
/** Models of buildings begin at the north corner of their footprint, x and z along the axes of the map. */
function placeModel(width: number, depth: number): SkinFrame {
    return { axes: [0, 0, -1, -1, 0, 0, 0, 1, 0], offset: [depth / 2 / VOXEL, width / 2 / VOXEL, 0], scale: 1 };
}
function isGround({ corners, points }: SkinMesh, { places }: Voxels, triangle: number): boolean {
    if (places[triangle * 3 + 2] > GROUND) {
        return false;
    }
    for (let k = 0; k < 3; k++) {
        if (points[corners[triangle * 3 + k] * 3 + 2] > GROUND) {
            return false;
        }
    }
    return true;
}
function findLowest({ solid: { support }, center }: Part): number {
    let lowest = Infinity;
    for (let i = 2; i < support.length; i += 3) {
        lowest = Math.min(lowest, support[i]);
    }
    return center.z + lowest;
}
function findHighest({ solid: { support } }: Part): number {
    let highest = 0;
    for (let i = 2; i < support.length; i += 3) {
        highest = Math.max(highest, support[i]);
    }
    return highest;
}
/** How high a building is above every square of its floor. */
class Room {
    readonly columns: number;
    readonly rows: number;
    /** Its corner, in voxels. */
    readonly back: number;
    readonly right: number;
    private readonly tops: Float32Array;
    constructor({ corners, points }: SkinMesh, { solid: { half, skin }, center }: Part) {
        this.columns = Math.ceil((half[0] * 2) / SQUARE) + 2;
        this.rows = Math.ceil((half[1] * 2) / SQUARE) + 2;
        this.back = center.x - (this.columns / 2) * SQUARE;
        this.right = center.y - (this.rows / 2) * SQUARE;
        const tops = (this.tops = new Float32Array(this.columns * this.rows));
        for (const triangle of skin!.triangles) {
            // The corners of the triangles and the middles of their edges are close enough to each other to find every square.
            for (let k = 0; k < 6; k++) {
                const a = corners[triangle * 3 + (k % 3)] * 3, b = corners[triangle * 3 + ((k < 3 ? k : k + 1) % 3)] * 3;
                const column = Math.floor(((points[a] + points[b]) / 2 - this.back) / SQUARE), row = Math.floor(((points[a + 1] + points[b + 1]) / 2 - this.right) / SQUARE);
                const square = row * this.columns + column;
                tops[square] = Math.max(tops[square], (points[a + 2] + points[b + 2]) / 2);
            }
        }
    }
    /** Is there still a roof above this place, here and all around? */
    isInside(column: number, row: number, level: number): boolean {
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const x = column + dx, y = row + dy;
                if (x < 0 || y < 0 || x >= this.columns || y >= this.rows || this.tops[y * this.columns + x] < level + HEADROOM) {
                    return false;
                }
            }
        }
        return true;
    }
}
/** Floors and walls between the rooms, wherever the building is high enough. One sees them as soon as it breaks open. */
function createFloors(shell: SkinMesh, room: Room, height: number, core: Core): Part | undefined {
    const { columns, rows, back, right } = room;
    const floors = new Sheets();
    const random = VfxRandom.fromName(shell.model.name + ":floors");
    const walls = new Set(Array.from({ length: 64 }, (_, i) => i).filter(() => random.chance(NO_WALL)));
    for (let storey = 0; storey * STOREY < height - HEADROOM; storey++) {
        const level = storey * STOREY, ceiling = Math.min(level + STOREY, height);
        for (let row = 0; row < rows; row++) {
            for (let column = 0; column < columns; column++) {
                if (!room.isInside(column, row, level)) {
                    continue;
                }
                const x = back + column * SQUARE, y = right + row * SQUARE;
                if (storey) {
                    floors.add([x, y, level], [x + SQUARE, y, level], [x + SQUARE, y + SQUARE, level], [x, y + SQUARE, level]);
                }
                const top = room.isInside(column, row, ceiling) ? ceiling : level + HEADROOM;
                const number = Math.floor(column / ROOM) * 7 + Math.floor(row / ROOM) * 13 + storey * 5;
                // Whether there is a wall between two rooms is the same all along it, and it has a door.
                if (column % ROOM === 0 && row % ROOM !== 1 && !walls.has(number % 64)) {
                    floors.add([x, y, level], [x, y + SQUARE, level], [x, y + SQUARE, top], [x, y, top]);
                }
                if (row % ROOM === 0 && column % ROOM !== 2 && !walls.has((number + 31) % 64)) {
                    floors.add([x + SQUARE, y, level], [x, y, level], [x, y, top], [x + SQUARE, y, top]);
                }
            }
        }
    }
    return finishInside(floors.finish(shell, MaterialKind.Masonry, FLOOR_DEPTH), core);
}
/** The floor on the ground, all that is left of its rooms. */
function createSlab(shell: SkinMesh, room: Room, core: Core): Part | undefined {
    const { columns, rows, back, right } = room, slab = new Sheets();
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            if (room.isInside(column, row, 0)) {
                const x = back + column * SQUARE, y = right + row * SQUARE, z = SLAB_HEIGHT;
                slab.add([x, y, z], [x + SQUARE, y, z], [x + SQUARE, y + SQUARE, z], [x, y + SQUARE, z]);
            }
        }
    }
    return finishInside(slab.finish(shell, MaterialKind.Masonry, 0), core);
}
/** Columns and beams along its floors. */
function createFrame(shell: SkinMesh, room: Room, height: number): Part | undefined {
    const { columns, rows, back, right } = room;
    const beams = new Sheets();
    const random = VfxRandom.fromName(shell.model.name + ":frame");
    const isPost = (column: number, row: number, level: number) => room.isInside(column, row, level);
    for (let storey = 0; storey * STOREY < height - HEADROOM; storey++) {
        const level = storey * STOREY, top = Math.min(level + STOREY, height * 0.96);
        for (let row = 1; row < rows; row += BAY) {
            for (let column = 1; column < columns; column += BAY) {
                if (!isPost(column, row, level)) {
                    continue;
                }
                const x = back + column * SQUARE, y = right + row * SQUARE;
                beams.addBeam([x, y, level], [x, y, top], POST);
                if (isPost(column + BAY, row, level) && !random.chance(NO_BEAM)) {
                    beams.addBeam([x, y, top], [x + BAY * SQUARE, y, top], POST * 0.8);
                }
                if (isPost(column, row + BAY, level) && !random.chance(NO_BEAM)) {
                    beams.addBeam([x, y, top], [x, y + BAY * SQUARE, top], POST * 0.8);
                }
            }
        }
    }
    return finishInside(beams.finish(shell, MaterialKind.Metal, 0), "metal");
}
function finishInside(mesh: SkinMesh | undefined, core: Core): Part | undefined {
    if (!mesh) {
        return undefined;
    }
    const voxels = readSkin(mesh, core);
    voxels.skin!.surfaces = new Uint8Array(mesh.count).fill(Surface.Broken);
    return createSkinPart(voxels);
}
type Point = [number, number, number];
/** Squares that hang together where they touch. */
class Sheets {
    private places: number[] = [];
    private corners: number[] = [];
    private known = new Map<string, number>();
    /** Four sides around a line, one piece after the other so that it can break. */
    addBeam(from: Point, to: Point, width: number): void {
        const along = to.map((end, axis) => end - from[axis]), length = Math.hypot(...along);
        const pieces = Math.max(1, Math.round(length / SQUARE)), axis = along.findIndex((way) => Math.abs(way) > length * 0.9);
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
        const corner = (share: number, side: number): Point => {
            const place = from.map((start, i) => start + along[i] * share) as Point;
            place[u] += side === 0 || side === 3 ? -width / 2 : width / 2;
            place[v] += side < 2 ? -width / 2 : width / 2;
            return place;
        };
        for (let i = 0; i < pieces; i++) {
            for (let side = 0; side < 4; side++) {
                const next = (side + 1) % 4;
                this.add(corner(i / pieces, side), corner(i / pieces, next), corner((i + 1) / pieces, next), corner((i + 1) / pieces, side));
            }
        }
    }
    /** Anticlockwise as seen from its front. */
    add(...square: Point[]): void {
        const [a, b, c, d] = square.map((place) => this.weld(place));
        // Every other one is cut the other way, or cracks would all run in the same direction.
        this.corners.push(...(a + c) % 2 ? [a, b, c, a, c, d] : [a, b, d, b, c, d]);
    }
    /** @param depth How thick they are, in voxels */
    finish({ model, frame, texels, materials, colors }: SkinMesh, kind: MaterialKind, depth: number): SkinMesh | undefined {
        const { corners, places } = this;
        const count = corners.length / 3;
        if (!count) {
            return undefined;
        }
        // Raw material needs no picture, but the shader looks for one.
        const sample = Math.max(0, materials.findIndex((kind) => kind === MaterialKind.Masonry || kind === MaterialKind.Metal));
        const mesh: SkinMesh = {
            model, frame, count, points: Float32Array.from(places), corners: Uint32Array.from(corners), beside: new Int32Array(count * 3).fill(-1),
            normals: new Int8Array(count * 9), texels: new Float32Array(count * 6), kinds: new Uint8Array(count).fill(kind),
            materials: new Uint8Array(count).fill(kind), colors: new Uint8Array(count).fill(colors[sample]), parts: new Uint8Array(count),
            areas: new Float32Array(count), depths: new Float32Array(count).fill(depth),
        };
        const { axes } = frame;
        for (let i = 0; i < count; i++) {
            const [x, y, z] = findNormal(mesh, i);
            mesh.areas[i] = findArea(mesh, i);
            for (let k = 0; k < 3; k++) {
                mesh.normals.set([0, 1, 2].map((axis) => (axes[axis] * x + axes[axis + 3] * y + axes[axis + 6] * z) * 127), (i * 3 + k) * 3);
                mesh.texels.set([texels[sample * 6], texels[sample * 6 + 1]], (i * 3 + k) * 2);
            }
        }
        connect(mesh.corners, mesh.beside);
        return mesh;
    }
    private weld(place: Point): number {
        const key = place.map((value) => Math.round(value * 20)).join();
        let corner = this.known.get(key);
        if (corner === undefined) {
            corner = this.places.length / 3;
            this.places.push(...place);
            this.known.set(key, corner);
        }
        return corner;
    }
}
