import * as THREE from 'three';
import { type GroundModel, Surface } from '@/engine/vfx/core/GroundModel';
import { addBoulder } from './boulder';
import { BURIED, type Column, countLayers, Profile, ROWS_COARSE, ROWS_FINE } from './cliffShape';
import { type CliffSide, CORNER_WAY, End } from './cliffSides';
import { MeshWriter } from './MeshWriter';
import { byte, dice, noiseAt } from './rockNoise';
const TILE = 256;
/** What a vertex belongs to. */
export enum Part {
    Rock,
    /** Earth with roots right below the turf. */
    Edge,
    /** Rubble that has come down. */
    Scree,
    Boulder,
    /** Blades of grass along the edge, standing and hanging. */
    Blades
}
export interface CliffDetail {
    /** Columns along the side of a tile, and around half a corner. */
    columns: number;
    bend: number;
    isFine: boolean;
}
export const FINE_CLIFFS: CliffDetail = { columns: 14, bend: 4, isFine: true };
export const COARSE_CLIFFS: CliffDetail = { columns: 6, bend: 2, isFine: false };
/** World units that the turf reaches back over the land, so that no gap shows. */
const OVERLAP = 3;
/** World units from a corner within which a wall takes the shape of the other wall there. */
const BLEND = 90;
/** How much thinner the rock gets towards an end of each kind: where it stands against another wall it goes into that. */
const THINNER: Record<End, number> = { [End.Free]: 0.75, [End.Against]: 0.45, [End.Straight]: 0, [End.Convex]: 0, [End.Concave]: 0 };
interface Placed {
    column: Column;
    profile: Profile;
    /** World units from the first end of the side. */
    along: number;
    /** World units along the whole rock. */
    way: number;
    /** The rock in a corner at the ends of the side. */
    corners: [Profile | undefined, Profile | undefined];
}
/** Distance from the edge of the tile and height of a row of the mesh. */
type Row = (profile: Profile) => [number, number];
/** Rock, rubble, boulders and the blades of the edge: `normal`, `aSeed` (where its noise is read: on the map, along and up the wall), `aWhere` (layer from the top, above the foot, below the edge, part and kinds). */
export function createRock(ground: GroundModel, sides: CliffSide[], detail: CliffDetail): THREE.BufferGeometry {
    const writer = new MeshWriter(true);
    for (const side of sides) {
        writer.tile = [side.top % ground.width, Math.floor(side.top / ground.width)];
        const columns = placeColumns(side, detail), height = Math.max(side.high[0] - side.low[0], side.high[1] - side.low[1]);
        addFace(writer, side, columns, detail);
        if (side.footKind === Surface.Rock && height > 150) {
            addScree(writer, ground, side, columns);
        }
        if (height > 90) {
            addBoulders(writer, ground, side, columns, detail);
        }
        if (detail.isFine && side.topKind !== Surface.Hard && side.topKind !== Surface.Snow) {
            addBlades(writer, side, columns);
        }
    }
    return writer.finish();
}
/** Rows of the turf from the land to its edge: share of the way, share of what it hangs down. */
const TURF = [[0.3, 0.02], [0.62, 0.09], [0.84, 0.3], [0.95, 0.62], [1, 1]] as const;
/** The turf that reaches over the edge: a piece of the land, drawn by its shader. @param width Tiles in a row of the map */
export function createTurf(sides: CliffSide[], detail: CliffDetail, width: number): THREE.BufferGeometry {
    const writer = new MeshWriter(false);
    for (const side of sides) {
        const columns = placeColumns(side, detail), first = writer.count;
        writer.tile = [side.top % width, Math.floor(side.top / width)];
        for (const placed of columns) {
            const { ox, oz, high } = placed.column, { turf, drop } = placed.profile, inner = at(placed, () => [-OVERLAP, 0]);
            // The first row lies on the edge of the land, which may rise towards a corner.
            writer.addLand(inner.x, high, inner.z, 0, 0);
            for (const [share, hang] of TURF) {
                const { x, y, z } = at(placed, (profile) => [profile.turf * share, profile.column.high - profile.drop * hang]), lean = (-hang * drop) / Math.max(8, turf);
                writer.addLand(x, y, z, ox * lean, oz * lean);
            }
        }
        writer.addGrid(first, columns.length, TURF.length + 1);
    }
    return writer.finish();
}
/** The columns of the mesh along a side. Around a corner that sticks out there are some more. */
function placeColumns(side: CliffSide, detail: CliffDetail): Placed[] {
    const { dx, dz, ends: [first, last] } = side, tx = dz, tz = -dx, placed: Placed[] = [];
    const count = countLayers(Math.max(side.high[0] - side.low[0], side.high[1] - side.low[1]));
    const cornerOf = (end: 0 | 1): Profile | undefined => {
        if (side.ends[end].kind !== End.Concave) {
            return undefined;
        }
        const way = end ? -1 : 1, ox = (dx + tx * way) * Math.SQRT1_2, oz = (dz + tz * way) * Math.SQRT1_2;
        return new Profile({ x: side.x[end], z: side.z[end], ox, oz, high: side.high[end], low: side.low[end], ...side.ends[end], strength: 1, corner: 0 }, count);
    };
    const corners: Placed['corners'] = [cornerOf(0), cornerOf(1)];
    const add = (share: number, ox: number, oz: number, room: number, deeper: number, strength: number, corner: number, turn = 0) => {
        const between = ([from, to]: [number, number]) => from + (to - from) * share, low = between(side.low);
        const column = { x: between(side.x), z: between(side.z), ox, oz, room, strength, corner, high: between(side.high), low, base: low - deeper };
        placed.push({ column, profile: new Profile(column, count), along: share * TILE, way: side.way + share * TILE + turn, corners });
    };
    const deeper = side.ends.map(({ base }, end) => side.low[end] - base);
    const bend = (end: 0 | 1, step: number) => {
        const angle = (Math.PI / 4) * (1 + step / detail.bend), cos = Math.cos(angle) * (end ? 1 : -1), sin = Math.sin(angle);
        add(end, tx * cos + dx * sin, tz * cos + dz * sin, side.ends[end].room, deeper[end], 1, 1, (1 - step / detail.bend) * (end ? 0.5 : -0.5) * CORNER_WAY);
    };
    for (let step = 0; first.kind === End.Convex && step < detail.bend; step++) {
        bend(0, step);
    }
    for (let i = 0; i <= detail.columns; i++) {
        const share = i / detail.columns, along = share * TILE;
        // Towards a corner the room becomes that of both walls, and towards a free end the rock runs out.
        const near = 1 - Math.min(1, along / BLEND), far = 1 - Math.min(1, (TILE - along) / BLEND);
        const strength = (1 - THINNER[first.kind] * near) * (1 - THINNER[last.kind] * far);
        const corner = Math.max(first.kind === End.Convex ? near : 0, last.kind === End.Convex ? far : 0);
        add(share, dx, dz, side.room + (first.room - side.room) * near + (last.room - side.room) * far, deeper[0] * near + deeper[1] * far, strength, corner);
    }
    for (let step = detail.bend - 1; last.kind === End.Convex && step >= 0; step--) {
        bend(1, step);
    }
    return placed;
}
/** Used again by every call of `at`: a place, how far it lies outside the edge, and how far beside its column. */
const spot = { x: 0, y: 0, z: 0, out: 0, beside: 0 };
/** Place of a row of a column. In a corner both walls end at the line where they meet, in the shape that the corner has. */
function at({ column, profile, along, corners }: Placed, row: Row): typeof spot {
    let { x, z } = column, [out, y] = row(profile), beside = 0;
    for (let end = 0; end < 2; end++) {
        const corner = corners[end];
        if (corner) {
            const [own, level] = row(corner), reach = Math.max(0, own), way = end ? TILE - along : along;
            const share = Math.min(1, Math.max(0, way - reach) / BLEND), soft = share * share * (3 - 2 * share);
            // That line goes on behind the edge of the tiles.
            const push = (way < reach ? reach - way : Math.min(0, own + way)) * (end ? -1 : 1);
            x += column.oz * push;
            z -= column.ox * push;
            beside += push;
            out = own + (out - own) * soft;
            y = level + (y - level) * soft;
        }
    }
    spot.x = x + column.ox * out;
    spot.y = y;
    spot.z = z + column.oz * out;
    spot.out = out;
    spot.beside = beside;
    return spot;
}
function codeOf(part: Part, side: CliffSide): number {
    return part + side.topKind * 8 + side.footKind * 64;
}
function addFace(writer: MeshWriter, side: CliffSide, columns: Placed[], detail: CliffDetail): void {
    const rows = detail.isFine ? ROWS_FINE : ROWS_COARSE, first = writer.count, rock = codeOf(Part.Rock, side), edge = codeOf(Part.Edge, side);
    const add = (placed: Placed, row: Row, layer: number, code: number) => {
        const { x, y, z, out, beside } = at(placed, row), { profile, column, way } = placed;
        writer.addRock(x, y, z, profile.seedX, profile.seedZ, layer, y - column.low, column.high - y, code, way + beside, y - out * 0.8);
    };
    for (const placed of columns) {
        const count = placed.profile.outs.length;
        add(placed, ({ column, foot, tops }) => [foot, Math.min(column.low, tops[count]) - BURIED], count, rock);
        for (let layer = count - 1; layer >= 0; layer--) {
            for (const [share, worn] of rows) {
                add(placed, (profile) => {
                    const y = profile.heightAt(layer, share);
                    return [profile.outAt(layer, y, worn), y];
                }, layer + 1 - share, rock);
            }
        }
        // Earth from the top of the rock to the lower side of the turf, and a lid below it.
        add(placed, ({ outs, tops }) => [outs[0] - 5, tops[0] + 0.5], 0, edge);
        add(placed, ({ column, turf, drop, tops }) => [turf - 3.5, column.high - drop - Math.min(6, (column.high - tops[0]) * 0.35)], 0, edge);
        add(placed, ({ column, turf, drop }) => [turf, column.high - drop], 0, edge);
        add(placed, ({ column, turf, drop }) => [turf - 14, column.high - drop - 7], 0, edge);
    }
    writer.addGrid(first, columns.length, rows.length * columns[0].profile.outs.length + 5);
}
/** Rows of the rubble from the wall to the open ground. */
const SCREE = [0, 0.2, 0.42, 0.66, 0.86, 1];
/** How high the rubble lies against a wall. */
function heapAt({ column, seedX, seedZ }: Profile): number {
    return (14 + 105 * Math.pow(noiseAt(seedX + 3907, seedZ + 811, 2900, 0), 1.7)) * Math.min(1, (column.high - column.low) / 300);
}
function addScree(writer: MeshWriter, ground: GroundModel, side: CliffSide, columns: Placed[]): void {
    const first = writer.count, code = codeOf(Part.Scree, side);
    for (const placed of columns) {
        const { high, low } = placed.column;
        for (const share of SCREE) {
            const { x, y: heap, z } = at(placed, (profile) => {
                const height = heapAt(profile), inner = profile.faceAt(profile.column.low + height) - 14;
                const end = Math.min(profile.column.room + 24, profile.foot + height * 1.15 + 16);
                return [inner + (end - inner) * share, height * Math.pow(1 - share, 1.65)];
            });
            const y = groundAt(ground, x, z, low) + heap + (noiseAt(x, z, 900, 1) - 0.5) * 9 * (1 - share) - 1.5 * share;
            writer.addRock(x, y, z, x, z, share, y - low, high - y, code);
        }
    }
    writer.addGrid(first, columns.length, SCREE.length, true);
}
/** The ground in front of a wall. Not the one on its top, which a rounding error may find. */
function groundAt(ground: GroundModel, x: number, z: number, low: number): number {
    const y = ground.mapY(x, z);
    return Math.abs(y - low) < 130 ? y : low;
}
function addBoulders(writer: MeshWriter, ground: GroundModel, side: CliffSide, columns: Placed[], detail: CliffDetail): void {
    const seed = dice(side.top * 7 + side.dx, side.foot * 13 + side.dz), isRocky = side.footKind === Surface.Rock, isWater = side.footKind === Surface.Water;
    const count = Math.round((isRocky ? 2 + 4 * byte(seed, 0) : isWater ? 3 * byte(seed, 0) : 1.6 * byte(seed, 0)) * (detail.isFine ? 1 : 0.5));
    for (let i = 0; i < count; i++) {
        const own = dice(seed & 0xffff, i * 31 + 7), placed = columns[Math.min(columns.length - 1, Math.floor(byte(own, 0) * columns.length))], { high, low } = placed.column;
        if (high - low < 90) {
            continue;
        }
        const radius = isRocky ? 9 + 36 * Math.pow(byte(own, 1), 2.4) : 6 + 11 * byte(own, 1);
        // The big ones came to rest at the foot, small ones rolled on.
        const roll = radius * 0.35 + (isRocky ? 62 : 9) * Math.pow(byte(own, 2), 1.6) * (1.3 - radius / 45);
        const { x, z } = at(placed, ({ foot, column }) => [Math.min(column.room, foot + roll), 0]);
        const y = groundAt(ground, x, z, low) - (isWater ? 20 : 0) + radius * 0.22;
        addBoulder(writer, x, y, z, radius, dice(own & 0xffff, 77), detail.isFine && radius > 22, y - low, codeOf(Part.Boulder, side));
    }
}
/** How high the blades at the edge stand, and how deep they hang. */
const STAND = 30, HANG = 27;
/** A ledge narrower than this carries no grass, one that is this much wider is full of it. */
const LEDGE = 5, WIDE_LEDGE = 14;
/** Strips for tufts of grass along the edge and on the ledges below it. */
function addBlades(writer: MeshWriter, side: CliffSide, columns: Placed[]): void {
    const code = codeOf(Part.Blades, side), layers = columns[0].profile.outs.length;
    // On a ledge the strip needs fewer columns.
    const few = columns.filter((_, i) => i % 2 === 0 || i === columns.length - 1);
    for (let layer = -1; layer < layers - 2; layer++) {
        const first = writer.count, isEdge = layer < 0, own = isEdge ? columns : few;
        if (!isEdge && !few.some(({ profile }) => profile.ledgeBelow(layer) > LEDGE + 2)) {
            continue;
        }
        const rows: [number, number][] = isEdge ? [[-0.6, STAND], [-0.6, 0], [3.5, -HANG]] : [[-3, STAND], [-3, 0], [0.5, -HANG * 0.5]];
        let way = (side.top % 997) * 91.7 + (side.dx + 2 * side.dz) * 33.1 + layer * 517, lastX = NaN, lastZ = NaN;
        for (const placed of own) {
            const { profile, column } = placed;
            const size = Math.min(1, (column.high - column.low) / 90) * (isEdge ? 1 : 0.75 * Math.min(1, Math.max(0, (profile.ledgeBelow(layer) - LEDGE) / WIDE_LEDGE)));
            rows.forEach(([beyond, up], row) => {
                const { x, y, z } = at(placed, (rock) => isEdge ? [rock.turf + beyond, rock.column.high - rock.drop + up * size]
                    : [rock.outAt(layer + 1, rock.heightAt(layer + 1, 0.965), 6) + beyond, rock.tops[layer + 1] - 1 + up * size]);
                if (!row) {
                    way += Number.isNaN(lastX) ? 0 : Math.hypot(x - lastX, z - lastZ);
                    [lastX, lastZ] = [x, z];
                }
                writer.addRock(x, y, z, way, isEdge ? 1 : 0, up, size, -up, code);
            });
        }
        writer.addGrid(first, own.length, rows.length, true);
    }
}
