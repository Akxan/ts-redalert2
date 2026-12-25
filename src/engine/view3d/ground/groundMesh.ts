import * as THREE from 'three';
import { sendVertices } from '@/engine/gfx/sendVertices';
import { type GroundModel, Surface } from '@/engine/vfx/core/GroundModel';
import { Loose } from '@/game/breach/GroundPlan';
import { FrayedCells } from './rock/FrayedCells';
import type { RockRim } from './rock/RockRim';
const TILE = 256;
/** How far the edge of the map goes down into the dark. */
const SKIRT = 420;
/** Corners in the order of `GroundModel.corners`: near (x, z+1), back (x, z), right (x+1, z), front (x+1, z+1). */
const CORNERS = [[0, 1], [0, 0], [1, 0], [1, 1]] as const;
/** Side of a tile: the neighbour, its two corners in the order in which the wall is seen from outside, and the same two of the neighbour. */
const SIDES = [
    { dx: -1, dz: 0, from: 1, to: 0, otherFrom: 2, otherTo: 3 },
    { dx: 1, dz: 0, from: 3, to: 2, otherFrom: 0, otherTo: 1 },
    { dx: 0, dz: -1, from: 2, to: 1, otherFrom: 3, otherTo: 0 },
    { dx: 0, dz: 1, from: 0, to: 3, otherFrom: 1, otherTo: 2 },
] as const;
/** World units between two heights that nobody sees. */
const LEAST_STEP = 1;
/** Tops of the tiles in a square of the map. */
export interface LandGeometry {
    /** `position`, `aTile`, `aSlope`, and `aRim` if there are ragged edges */
    readonly geometry: THREE.BufferGeometry;
    /** Number of the first of the four corners that belong to a cell of the map, for all cells of the square. */
    readonly corners: ReadonlyMap<number, number>;
    /** Cells with a ragged edge have more vertices after their corners. */
    readonly frayed?: FrayedCells;
    /** The same tops, but only those that the player cannot see at all, see `coverLand`. */
    readonly covered: THREE.BufferGeometry;
    /** The indices in the order of the cells, and where those of a cell begin and how many there are. */
    readonly triangles: ArrayLike<number>;
    readonly spans: ReadonlyMap<number, readonly [number, number]>;
    /** Cells below the shroud right now. */
    readonly hidden: Set<number>;
}
/**
 * Tops of the tiles in a square of the map, as high as they are shown right now.
 * @param size Tiles along one side of the square
 * @param rim Where the ground breaks off. Without it all edges are straight
 */
export function createLandGeometry(ground: GroundModel, left: number, top: number, size: number, rim?: RockRim): LandGeometry {
    const tiles: number[] = [], indices: number[] = [], corners = new Map<number, number>(), frayed = rim && new FrayedCells(rim);
    const spans = new Map<number, readonly [number, number]>();
    for (let ry = top; ry < Math.min(top + size, ground.height); ry++) {
        for (let rx = left; rx < Math.min(left + size, ground.width); rx++) {
            const index = rx + ry * ground.width, first = tiles.length / 2, start = indices.length;
            if (!ground.contains(index)) {
                continue;
            }
            corners.set(index, first);
            CORNERS.forEach(() => tiles.push(rx, ry));
            if (!frayed?.add(index, tiles, indices)) {
                // The same diagonal as the game: from the back corner to the front one.
                indices.push(first + 1, first, first + 3, first + 1, first + 3, first + 2);
            }
            spans.set(index, [start, indices.length - start]);
        }
    }
    const count = tiles.length / 2, geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aTile', new THREE.Float32BufferAttribute(tiles, 2));
    geometry.setAttribute('aSlope', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    geometry.setIndex(indices);
    frayed?.finish(geometry);
    const covered = new THREE.BufferGeometry();
    covered.setAttribute('position', geometry.getAttribute('position'));
    covered.setIndex(geometry.index);
    covered.setDrawRange(0, 0);
    const land: LandGeometry = { geometry, corners, frayed, covered, triangles: indices, spans, hidden: new Set() };
    moveLand(land, ground, corners.keys());
    return land;
}
/**
 * Sorts the triangles: first the cells that are painted, then those that nobody can see. Painting the ground is the dearest part
 * of the picture, and what is dark in the end needs none of it.
 */
export function coverLand({ geometry, covered, triangles, spans, hidden }: LandGeometry, isHidden: (index: number) => boolean): void {
    let hasChanged = false;
    for (const index of spans.keys()) {
        if (isHidden(index) !== hidden.has(index)) {
            hasChanged = true;
            hidden.has(index) ? hidden.delete(index) : hidden.add(index);
        }
    }
    if (!hasChanged) {
        return;
    }
    const index = geometry.index!, { array } = index;
    let open = 0, dark = triangles.length;
    for (const [cell, [start, count]] of spans) {
        const to = hidden.has(cell) ? dark -= count : (open += count) - count;
        for (let i = 0; i < count; i++) {
            array[to + i] = triangles[start + i];
        }
    }
    index.needsUpdate = true;
    geometry.setDrawRange(0, open);
    covered.setDrawRange(open, triangles.length - open);
}
const heights = [0, 0, 0, 0], slope = { x: 0, y: 0 };
/** Puts the tops of some cells where the ground is shown now. Their number and their triangles never change, only so much is sent to the graphics card. */
export function moveLand({ geometry, corners, frayed }: LandGeometry, ground: GroundModel, cells: Iterable<number>): void {
    const { position, aSlope, aRim } = geometry.attributes as Record<string, THREE.BufferAttribute>;
    let from = Infinity, to = 0;
    for (const index of cells) {
        const first = corners.get(index);
        if (first === undefined) {
            continue;
        }
        const rx = index % ground.width, ry = Math.floor(index / ground.width);
        ground.shownCorners(index, heights);
        for (let corner = 0; corner < 4; corner++) {
            const [dx, dz] = CORNERS[corner];
            position.setXYZ(first + corner, (rx + dx) * TILE, heights[corner], (ry + dz) * TILE);
            findCornerSlope(ground, rx + dx, ry + dz, heights[corner], slope);
            aSlope.setXY(first + corner, slope.x, slope.y);
        }
        from = Math.min(from, first);
        to = Math.max(to, first + 4 + (frayed?.move(ground, index, heights, first, position, aSlope) ?? 0));
    }
    if (from < to) {
        sendVertices(position, from, to);
        sendVertices(aSlope, from, to);
        // The turf is torn while the step beside it opens.
        frayed && sendVertices(aRim, from, to);
    }
}
/** Squares along the side of a tile of water at a beach. */
const BEACH_PARTS = 8;
/** World units from a flat bank to the place where the water has its full depth below the land, and where it begins to fall. */
const SLOPE_END = 120;
const SLOPE_START = 30;
/** What is this far away from the bank has no bank within its tile. */
const OPEN = SLOPE_END + TILE / 2;
/** The land lies right on top of the beach that goes on below it. */
const LEAST_DROP = 0.6;
/** What the water at a place knows about its bank. */
export interface NearBank {
    /** World units to it, positive on the water. */
    distance: number;
    /** How flat it is, 0..1. */
    softness: number;
    /** How much lower than elsewhere the water lies in front of it. */
    below: number;
}
/** Land that rises by more than this beside water is a high bank and no slope into it, in world units. */
const HIGH_BANK = 150;
/**
 * World units from the level of the land down to the water. Open water lies `drop` below it. Along a flat bank the bottom
 * rises to the land, so that the waves can run up there, and at a wall or cliff the water stays below.
 */
export function waterDrop({ distance, softness, below }: NearBank, drop: number): number {
    const way = Math.min(1, Math.max(0, (distance - SLOPE_START) / (SLOPE_END - SLOPE_START)));
    return LEAST_DROP + (drop - LEAST_DROP) * (1 - softness * (1 - way * way * (3 - 2 * way))) + below;
}
/** The water in a square of the map: `position`. */
export function createWaterGeometry(ground: GroundModel, left: number, top: number, size: number, isWater: (index: number) => boolean, drop: number,
    bankAt: (x: number, z: number) => NearBank): THREE.BufferGeometry {
    const positions: number[] = [], indices: number[] = [];
    const heights = [0, 0, 0, 0];
    for (let ry = top; ry < Math.min(top + size, ground.height); ry++) {
        for (let rx = left; rx < Math.min(left + size, ground.width); rx++) {
            const index = rx + ry * ground.width;
            if (!ground.contains(index) || !findWaterCorners(ground, rx, ry, isWater, heights)) {
                continue;
            }
            const [near, back, right, front] = heights;
            const isOpen = CORNERS.every(([dx, dz]) => bankAt((rx + dx) * TILE, (ry + dz) * TILE).distance > OPEN);
            const parts = isOpen ? 1 : BEACH_PARTS, first = positions.length / 3;
            for (let row = 0; row <= parts; row++) {
                for (let column = 0; column <= parts; column++) {
                    const u = column / parts, v = row / parts, x = (rx + u) * TILE, z = (ry + v) * TILE;
                    const level = v >= u ? back + (front - near) * u + (near - back) * v : back + (right - back) * u + (front - right) * v;
                    positions.push(x, level - waterDrop(bankAt(x, z), drop), z);
                }
            }
            for (let row = 0; row < parts; row++) {
                for (let column = 0; column < parts; column++) {
                    const at = first + row * (parts + 1) + column, below = at + parts + 1;
                    indices.push(at, below, below + 1, at, below + 1, at + 1);
                }
            }
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    return geometry;
}
/**
 * Heights at which water would lie at the corners of a cell if it were as high as the land. Rubble that has fallen into the water has slopes
 * of its own: the water goes on below it as level as beside it, or one would look through between them, where it lies lower than the land.
 * The same below a high bank, whose edge is too ragged to hide water that lies up there.
 * @returns false where no water is near
 */
function findWaterCorners(ground: GroundModel, rx: number, ry: number, isWater: (index: number) => boolean, target: number[]): boolean {
    const own = rx + ry * ground.width, isWet = isWater(own);
    if (!isWet && ground.looseOf(own) === Loose.None) {
        return false;
    }
    ground.corners(own, target);
    if (isWet && ground.surfaceOf(own) === Surface.Water) {
        return true;
    }
    const highest = Math.max(...target);
    let level = Infinity;
    for (let z = Math.max(0, ry - 1); z <= Math.min(ground.height - 1, ry + 1); z++) {
        for (let x = Math.max(0, rx - 1); x <= Math.min(ground.width - 1, rx + 1); x++) {
            const index = x + z * ground.width;
            if (ground.contains(index) && isWater(index)) {
                ground.corners(index, target);
                level = Math.min(level, ...target);
            }
        }
    }
    if (isWet && highest - level < HIGH_BANK) {
        ground.corners(own, target);
        return true;
    }
    target.fill(level);
    return level < Infinity;
}
/**
 * Upright sides where the ground breaks off, in a square of the map:
 * `position` where they are when all ground lies still,
 * `aOut` the way out of the wall,
 * `aCell` the cell above it,
 * `aHigh` 1 at the upper edge and 0 at the foot.
 * While the ground moves the upper edge goes with the cell above and the foot with the one below, see `LAG_SHADER`. For that long the walls
 * that are about to vanish are there as well: they have no height any more in the end.
 * @param size Tiles along one side of the square
 * @param hasInner False: only those at the end of the map, `RockFaces` makes the others
 */
export function createWallGeometry(ground: GroundModel, left: number, top: number, size: number, hasInner = true): THREE.BufferGeometry {
    const positions: number[] = [], outs: number[] = [], cells: number[] = [], highs: number[] = [], indices: number[] = [];
    const heights = [0, 0, 0, 0], others = [0, 0, 0, 0], shown = [0, 0, 0, 0], othersShown = [0, 0, 0, 0];
    for (let ry = top; ry < Math.min(top + size, ground.height); ry++) {
        for (let rx = left; rx < Math.min(left + size, ground.width); rx++) {
            const index = rx + ry * ground.width;
            if (!ground.contains(index)) {
                continue;
            }
            ground.corners(index, heights);
            ground.shownCorners(index, shown);
            for (const { dx, dz, from, to, otherFrom, otherTo } of SIDES) {
                const x = rx + dx, z = ry + dz, other = x + z * ground.width;
                const isInside = x >= 0 && z >= 0 && x < ground.width && z < ground.height && ground.contains(other);
                if (isInside && !hasInner) {
                    continue;
                }
                if (isInside) {
                    ground.corners(other, others);
                    ground.shownCorners(other, othersShown);
                    if (heights[from] - others[otherFrom] < LEAST_STEP && heights[to] - others[otherTo] < LEAST_STEP &&
                        shown[from] - othersShown[otherFrom] < LEAST_STEP && shown[to] - othersShown[otherTo] < LEAST_STEP) {
                        continue;
                    }
                }
                const isGoing = isInside && heights[from] <= others[otherFrom] && heights[to] <= others[otherTo];
                const first = positions.length / 3;
                for (const [corner, otherCorner] of [[from, otherFrom], [to, otherTo]]) {
                    const [cx, cz] = CORNERS[corner], high = heights[corner];
                    // A wall ends in a point where only one of its ends is higher than what lies below it.
                    const low = !isInside ? high - SKIRT : isGoing ? others[otherCorner] : Math.min(others[otherCorner], high);
                    positions.push((rx + cx) * TILE, high, (ry + cz) * TILE, (rx + cx) * TILE, low, (ry + cz) * TILE);
                    outs.push(dx, 0, dz, dx, 0, dz);
                    cells.push(rx, ry, rx, ry);
                    highs.push(1, isInside ? 0 : 1);
                }
                indices.push(first, first + 1, first + 3, first, first + 3, first + 2);
            }
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aOut', new THREE.Float32BufferAttribute(outs, 3));
    geometry.setAttribute('aCell', new THREE.Float32BufferAttribute(cells, 2));
    geometry.setAttribute('aHigh', new THREE.Float32BufferAttribute(highs, 1));
    geometry.setIndex(indices);
    return geometry;
}
const around = [0, 0, 0, 0];
/** Mean slope of the tiles that meet at a corner of the map, so that hills are round. Cliffs stay sharp. */
function findCornerSlope(ground: GroundModel, column: number, row: number, height: number, target: { x: number; y: number }): void {
    let count = 0;
    target.x = target.y = 0;
    for (let rz = row - 1; rz <= row; rz++) {
        for (let rx = column - 1; rx <= column; rx++) {
            const index = rx + rz * ground.width;
            if (rx < 0 || rz < 0 || rx >= ground.width || rz >= ground.height || !ground.contains(index)) {
                continue;
            }
            ground.shownCorners(index, around);
            const [near, back, right, front] = around;
            const own = rz < row ? (rx < column ? front : near) : rx < column ? right : back;
            if (Math.abs(own - height) < LEAST_STEP) {
                target.x += (right - back + front - near) / 2 / TILE;
                target.y += (near - back + front - right) / 2 / TILE;
                count++;
            }
        }
    }
    target.x /= Math.max(1, count);
    target.y /= Math.max(1, count);
}
