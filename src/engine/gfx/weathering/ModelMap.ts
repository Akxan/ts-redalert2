import type { Section } from "@/data/vxl/Section";
import type { Voxel } from "@/data/vxl/Voxel";
import type { VoxelField } from "@/data/vxl/VoxelField";
import { hash, lumps } from "./noise";
import { SurfaceKind, type PaletteReading } from "./SurfaceKind";
import { BYTES_PER_PLACE, writePlace, type PlaceWear } from "./wearFormat";
import { WearOrder } from "./WearOrder";
/** Voxels that are looked at in one go. */
const PORTION = 900;
/** A plate ends where this many of the eight columns around a voxel are empty. */
const EDGE = 3;
/** Longest way up to the ledge above. */
const REACH = 24;
/** Snow needs so much room above it and behind that. The links of a track and the steps of a steep slope have less. */
const ROOM = 3;
/** Where the engine keeps snow away: share of the length from the rear, and of the width to both sides of the middle. */
const ENGINE = { length: 0.32, width: 0.3 };
/** The map of a model has a part for each side, one above the other. Nobody ever sees the belly. */
export function modelMapSize({ sizeX, sizeY, sizeZ }: Section): { width: number; height: number } {
    return { width: Math.max(sizeX, sizeY), height: sizeY + 4 * sizeZ };
}
interface Place {
    readonly voxel: Voxel;
    readonly isTop: boolean;
    /** Height of the normal, 0 to 1 */
    readonly up: number;
    /** Along the side and up, to be drawn like a picture */
    readonly x: number;
    readonly y: number;
    /** The way that the side looks at */
    readonly outX: number;
    readonly outY: number;
}
/**
 * Draws the wear map of a model, see `PlaceWear`. A voxel belongs to the side that its normal points to most, with
 * all of its faces, so that steps of a slope stay together. The shader finds its place in the same way.
 */
export class ModelMapPainter {
    private readonly order = new WearOrder();
    private readonly state: PlaceWear = { wear: 0, snow: 0, kind: SurfaceKind.None, run: 0, up: 0, foot: 0 };
    /** @param hasEngine Its deck stays warm. The front of a model is where x is highest. */
    *paint(section: Section, palette: PaletteReading, hasEngine: boolean, target: Uint8Array, targetWidth: number, left: number, top: number): Generator<void> {
        const { voxels, voxelField } = section.getAllVoxels();
        yield;
        const places = this.sortBySide(section, voxels);
        const offsets = [...places.keys()], count = offsets.length;
        const wear = new Float32Array(count);
        yield;
        for (let i = 0; i < count; i++) {
            const place = places.get(offsets[i])!;
            wear[i] = this.wearAt(place, voxelField, palette);
            if (i % PORTION === PORTION - 1) {
                yield;
            }
        }
        const { width } = modelMapSize(section), { state } = this;
        soften(wear, offsets, width);
        this.order.count(wear, count);
        for (let i = 0; i < count; i++) {
            const offset = offsets[i], place = places.get(offset)!, { voxel } = place;
            state.kind = kindAt(voxel, voxelField, palette);
            state.wear = this.order.of(wear[i]);
            state.run = place.isTop ? 0 : runAt(voxel, voxelField);
            state.up = place.up;
            state.foot = Math.min(15, voxel.z);
            state.snow = snowAt(place, state, section, voxelField, hasEngine);
            writePlace(target, ((top + Math.floor(offset / width)) * targetWidth + left + (offset % width)) * BYTES_PER_PLACE, state);
            if (i % PORTION === PORTION - 1) {
                yield;
            }
        }
    }
    /** The outermost voxels by their place in the map. */
    private sortBySide(section: Section, voxels: readonly Voxel[]): Map<number, Place> {
        const { sizeY, sizeZ } = section, { width } = modelMapSize(section), normals = section.getNormals();
        const places = new Map<number, Place>(), heights = new Map<number, number>();
        for (const voxel of voxels) {
            const { x, y, z } = voxel, normal = normals[Math.min(voxel.normalIndex ?? 0, normals.length - 1)];
            const nx = Math.fround(normal.x), ny = Math.fround(normal.y), nz = Math.fround(normal.z);
            const steepX = Math.abs(nx), steepY = Math.abs(ny);
            const isTop = Math.abs(nz) >= Math.max(steepX, steepY), isSide = steepY >= steepX;
            const column = isTop || isSide ? x : y;
            const row = isTop ? y : sizeY + (isSide ? (ny > 0 ? 0 : sizeZ) : (nx > 0 ? 2 : 3) * sizeZ) + z;
            const height = isTop ? z : isSide ? (ny > 0 ? y : -y) : nx > 0 ? x : -x;
            const offset = row * width + column;
            if (!(heights.get(offset)! >= height)) {
                heights.set(offset, height);
                places.set(offset, {
                    voxel, isTop, up: Math.max(0, nz), x: column, y: isTop ? y : -z,
                    outX: isSide ? 0 : Math.sign(nx), outY: isSide ? Math.sign(ny) : 0,
                });
            }
        }
        return places;
    }
    /** Edges and joints first, then streaks and spots, at last the open plates. */
    private wearAt({ voxel, isTop, x, y, outY }: Place, field: VoxelField, palette: PaletteReading): number {
        const kind = kindAt(voxel, field, palette);
        if (kind === SurfaceKind.None || kind === SurfaceKind.Glass) {
            return 0;
        }
        // Models are hollow: only what is missing along the plate counts, not what is missing behind it.
        let sum = 0, count = 0, columns = 0;
        for (let dz = -1; dz <= 1; dz++) {
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const neighbour = field.get(voxel.x + dx, voxel.y + dy, voxel.z + dz);
                    if (neighbour) {
                        sum += palette.tones[neighbour.colorIndex];
                        count++;
                        columns |= 1 << (isTop ? 3 * dy + dx : 3 * dz + (outY ? dx : dy)) + 4;
                    }
                }
            }
        }
        let missing = 9;
        for (; columns; columns &= columns - 1) {
            missing--;
        }
        const step = palette.tones[voxel.colorIndex] - sum / count;
        const joint = Math.min(1, Math.abs(step) * 5 + Math.max(0, -step) * 5);
        const edge = Math.min(1, missing / EDGE);
        const spots = isTop
            ? 0.65 * lumps(x / 7, y / 7, 3) + 0.35 * lumps(x / 3, y / 3, 4)
            : 0.5 * lumps(x / 2.6, y / 9, 1) + 0.5 * lumps(x / 7, y / 6, 2);
        const run = isTop ? REACH : runAt(voxel, field);
        const streak = run < 3 + 14 * lumps(x / 1.6, 7, 5) ** 2 ? 0.75 * Math.exp(-run / 7) : 0;
        return 0.02 + 0.52 * spots + 0.44 * Math.max(0.6 * joint, 0.75 * edge, streak) + 0.04 * hash(x, y, 6);
    }
}
/** Rust comes in stains, not in single dots. */
function soften(wear: Float32Array, offsets: readonly number[], width: number): void {
    const sharp = new Map(offsets.map((offset, i) => [offset, wear[i]]));
    offsets.forEach((offset, i) => {
        if (!wear[i]) {
            return;
        }
        let sum = 2 * wear[i], weight = 2;
        for (const next of [offset - 1, offset + 1, offset - width, offset + width]) {
            const neighbour = sharp.get(next);
            if (neighbour) {
                sum += neighbour;
                weight++;
            }
        }
        wear[i] = sum / weight;
    });
}
/** On a vehicle everything is painted metal that is not bare metal, glass or a lamp. */
function kindAt(voxel: Voxel, field: VoxelField, { kinds }: PaletteReading): SurfaceKind {
    let kind = kinds[voxel.colorIndex];
    for (let step = 1; kind < 0 && step <= 2; step++) {
        kind = kinds[(field.get(voxel.x, voxel.y, voxel.z + step) ?? field.get(voxel.x + step, voxel.y, voxel.z) ?? voxel).colorIndex];
    }
    if (kind < 0) {
        return SurfaceKind.Metal;
    }
    return kind === SurfaceKind.Masonry || kind === SurfaceKind.Wood ? SurfaceKind.Paint : kind;
}
function runAt({ x, y, z }: Voxel, field: VoxelField): number {
    let run = 0;
    while (run < REACH && field.get(x, y, z + run + 1)) {
        run++;
    }
    return run;
}
function snowAt(place: Place, { kind, run }: PlaceWear, { sizeX, sizeY }: Section, field: VoxelField, hasEngine: boolean): number {
    if (kind === SurfaceKind.None) {
        return 0;
    }
    const { voxel, isTop, x, y } = place;
    const lump = 0.6 * lumps(x / 5, y / 4, 8) + 0.4 * lumps(x / 2, y / 2, 9);
    if (!isTop) {
        return run < 2 && hasRoom(place, run, field) ? (run ? 0.03 : 0.14) + 0.2 * lump : 0;
    }
    const isWarm = hasEngine && voxel.x < sizeX * ENGINE.length - 3 * lump && Math.abs(voxel.y - sizeY / 2) < sizeY * ENGINE.width;
    return isWarm ? 0 : 0.42 + 0.58 * lump;
}
function hasRoom({ voxel: { x, y, z }, outX, outY }: Place, run: number, field: VoxelField): boolean {
    for (let step = 1; step <= ROOM; step++) {
        if (field.get(x, y, z + run + step) || field.get(x - step * outX, y - step * outY, z + run + 1)) {
            return false;
        }
    }
    return true;
}
