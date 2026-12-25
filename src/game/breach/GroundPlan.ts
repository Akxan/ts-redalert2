import type { TileCollection } from '../map/TileCollection';
import { getLandType, LandType } from '../type/LandType';
import { type Cut, smoothDown } from './Cut';
import type { Direction } from './groundTypes';
import { CORNERS, type Corners, hasRamp, readCorners, SIDES } from './ramps';
/** What lies on ground that has moved. */
export enum Loose {
    /** Only a corner has sunk beside a cut, the ground itself is as before. */
    None = 0,
    Rubble = 1,
    Gravel = 2,
    /** Flat and swept clean, as good as any other ground. */
    Cleared = 3
}
export interface PlannedCell {
    readonly corners: Corners;
    readonly loose: Loose;
    /** The cut whose slope or rubble the cell shows, 0 where only a side has sunk. */
    readonly cut: number;
    /** Taken out of the high ground. */
    readonly isDug: boolean;
}
export type PlannedGround = Map<number, PlannedCell>;
/** Cells in front of a wall that are made free even where no rubble falls. The map closes that much ground behind a cliff. */
const APRON = 2;
/** As `WALL` of `findCut.ts`, which reads this file. */
const WALL_LEVELS = 2;
/** The corners of a cell in the frame of a cut: how much further along and across they are than the place of the cell. */
interface Frame {
    readonly along: readonly number[];
    readonly across: readonly number[];
}
/** The corners that two cells share, for all ways from one to the other: `(dx + 1) + 3 * (dy + 1)`, corner and corner of the other in turn. */
const SHARED: readonly (readonly number[])[] = Array.from({ length: 9 }, (_, way) => {
    const wayX = way % 3 - 1, wayY = Math.floor(way / 3) - 1;
    return CORNERS.flatMap(([dx, dy], corner) => {
        const other = CORNERS.findIndex(([x, y]) => x === dx - wayX && y === dy - wayY);
        return other < 0 ? [] : [corner, other];
    });
});
/** What cuts make of some cells, in arrays for the whole map that are used again and again. Several cuts can shape a cell. */
class Layer {
    /** Levels of the corners, those of the map for cells that are not in it. */
    readonly levels: Uint8Array;
    readonly loose: Uint8Array;
    readonly cuts: Int32Array;
    /** The deepest slope counts and the highest rubble on top of it, or the older cut if they are equal. */
    readonly ranks: Int16Array;
    readonly isDug: Uint8Array;
    readonly has: Uint8Array;
    readonly list: number[] = [];
    constructor(private readonly first: Uint8Array) {
        const size = first.length / 4;
        this.levels = first.slice();
        this.loose = new Uint8Array(size);
        this.cuts = new Int32Array(size);
        this.ranks = new Int16Array(size);
        this.isDug = new Uint8Array(size);
        this.has = new Uint8Array(size);
    }
    add(index: number): void {
        if (!this.has[index]) {
            this.has[index] = 1;
            this.list.push(index);
        }
    }
    put(index: number, levels: ArrayLike<number>, offset: number, loose: number, cut: number, isDug: number): void {
        this.add(index);
        this.loose[index] = loose;
        this.cuts[index] = cut;
        this.isDug[index] = isDug;
        for (let corner = 0; corner < 4; corner++) {
            this.levels[4 * index + corner] = levels[offset + corner];
        }
    }
    clear(): void {
        for (const index of this.list) {
            this.has[index] = 0;
            for (let corner = 4 * index; corner < 4 * index + 4; corner++) {
                this.levels[corner] = this.first[corner];
            }
        }
        this.list.length = 0;
    }
}
/**
 * The shape of the ground: what the map had in the beginning and all cuts in it. It is always worked out anew from these
 * two, so that it does not matter in which steps it came about.
 */
export class GroundPlan {
    readonly width: number;
    readonly height: number;
    /** Highest level of the map. Nothing is ever raised above it. */
    private readonly top: number;
    /** Levels of the four corners of every cell as the map has them, one after the other. */
    private readonly first: Uint8Array;
    private readonly exists: Uint8Array;
    /** Rock and cliffs, on which nobody can walk. */
    private readonly blocked: Uint8Array;
    /** Ground that is closed because of a cliff right beside it. */
    private readonly cliffside: Uint8Array;
    /** The present shape of all cells that are not as in the beginning. */
    private cells: ReadonlyMap<number, PlannedCell> = new Map();
    /** Present levels of all cells, like `first`. */
    private readonly levels: Uint8Array;
    /** What the cuts take away, the rubble that lies on it, and what comes of both. */
    private readonly dug: Layer;
    private readonly heaps: Layer;
    private readonly next: Layer;
    constructor(tiles: TileCollection) {
        const { width, height } = tiles.getMapSize();
        this.width = width;
        this.height = height;
        this.top = tiles.getMaxTileHeight();
        this.first = new Uint8Array(4 * width * height);
        this.exists = new Uint8Array(width * height);
        this.blocked = new Uint8Array(width * height);
        const isRock = (landType: LandType) => landType === LandType.Rock || landType === LandType.Cliff, closed = new Set<number>();
        tiles.forEach((tile) => {
            const { rx, ry, z, rampType, landType } = tile, index = rx + ry * width;
            this.exists[index] = 1;
            this.first.set(readCorners({ z, rampType }), 4 * index);
            this.blocked[index] = Number(isRock(landType));
            // A boulder closes its cell by itself and does not go with the cliff.
            if (isRock(getLandType(tile.terrainType)) || tiles.isBehindCliff(tile)) {
                closed.add(index);
            }
        });
        this.cliffside = this.blocked.map((_, index) => Number(closed.has(index) && this.hasWallNear(index, this.first)));
        this.levels = this.first.slice();
        this.dug = new Layer(this.first);
        this.heaps = new Layer(this.first);
        this.next = new Layer(this.first);
    }
    /** Number of a cell, -1 outside the map. */
    indexOf(x: number, y: number): number {
        const index = x < 0 || y < 0 || x >= this.width || y >= this.height ? -1 : x + y * this.width;
        return index >= 0 && this.exists[index] ? index : -1;
    }
    placeOf(index: number): { x: number; y: number } {
        const x = index % this.width;
        return { x, y: (index - x) / this.width };
    }
    /** All cells that are not as in the beginning. */
    get changed(): ReadonlyMap<number, PlannedCell> {
        return this.cells;
    }
    /** @param moved The cells with other levels than now */
    set(cells: ReadonlyMap<number, PlannedCell>, moved: Iterable<number>): void {
        for (const index of moved) {
            this.levels.set(this.readCorners(index, cells), 4 * index);
        }
        this.cells = cells;
    }
    /** @param target Filled and handed back */
    readCorners(index: number, cells: ReadonlyMap<number, PlannedCell> = this.cells, target: Corners = [0, 0, 0, 0]): Corners {
        const planned = cells === this.cells ? undefined : cells.get(index)?.corners, levels = cells === this.cells ? this.levels : this.first;
        for (let corner = 0; corner < 4; corner++) {
            target[corner] = planned ? planned[corner] : levels[4 * index + corner];
        }
        return target;
    }
    /** Highest difference of level between two cells that touch each other, at the corners that they share. Nothing for all others. */
    findStep(index: number, other: number): number {
        const x = index % this.width, otherX = other % this.width, wayX = otherX - x, wayY = (other - otherX - index + x) / this.width;
        if (index < 0 || other < 0 || Math.abs(wayX) > 1 || Math.abs(wayY) > 1) {
            return 0;
        }
        const shared = SHARED[wayX + 1 + 3 * (wayY + 1)];
        let step = 0;
        for (let i = 0; i < shared.length; i += 2) {
            step = Math.max(step, Math.abs(this.levels[4 * index + shared[i]] - this.levels[4 * other + shared[i + 1]]));
        }
        return step;
    }
    /**
     * The shape that the ground has after these cuts. It does not depend on their order.
     * @param isHeld Whether something stands on a cell. Rubble does not cover it
     * @param isFixed Whether a cell stays as it is for ever, what lies on it as well: bridges, tunnels
     * @returns Nothing if ground would have to sink that something stands on
     */
    compute(cuts: readonly Cut[], isHeld: (index: number) => boolean, isFixed: (index: number) => boolean = () => false): PlannedGround | undefined {
        const { dug, heaps, next } = this;
        [dug, heaps, next].forEach((layer) => layer.clear());
        // Ground that sinks in front of a cut takes the floor of the cut along, so that all of them are looked at again.
        const floors: number[][] = [];
        for (let isSinking = true; isSinking;) {
            isSinking = false;
            for (let i = 0; i < cuts.length; i++) {
                const floor = this.findFloors(cuts[i]);
                if (!floors[i]?.every((level, line) => level === floor[line])) {
                    isSinking = this.dig(cuts[i], floor) || isSinking;
                    floors[i] = floor;
                }
            }
        }
        for (const cut of cuts) {
            this.pile(cut);
        }
        for (const index of Int32Array.from([...dug.list, ...heaps.list.filter((cell) => !dug.has[cell])]).sort()) {
            const from = heaps.has[index] ? heaps : dug, isMoved = !this.isPresent(index, from.levels);
            if (isMoved ? !isHeld(index) : !isFixed(index)) {
                next.put(index, from.levels, 4 * index, from.loose[index], from.cuts[index], dug.has[index]);
            }
            else if (isMoved && dug.has[index]) {
                return undefined;
            }
            else if (this.cells.has(index)) {
                const { corners, loose, cut, isDug } = this.cells.get(index);
                next.put(index, corners, 0, loose, cut, Number(isDug));
            }
        }
        this.sinkSides(isHeld);
        this.openCliffside(isFixed);
        const cells: PlannedGround = new Map();
        for (const index of Int32Array.from(next.list).sort()) {
            cells.set(index, this.toCell(index));
        }
        return cells;
    }
    private isPresent(index: number, levels: Uint8Array): boolean {
        const corner = 4 * index;
        return levels[corner] === this.levels[corner] && levels[corner + 1] === this.levels[corner + 1] &&
            levels[corner + 2] === this.levels[corner + 2] && levels[corner + 3] === this.levels[corner + 3];
    }
    /** A cell of the new shape, the present one if it is the same. */
    private toCell(index: number): PlannedCell {
        const { levels, loose, cuts, isDug } = this.next, place = 4 * index, present = this.cells.get(index);
        const isFlat = levels[place] === levels[place + 1] && levels[place] === levels[place + 2] && levels[place] === levels[place + 3];
        const surface = loose[index] === Loose.Gravel && isFlat ? Loose.Cleared : loose[index] as Loose;
        return present && present.loose === surface && present.cut === cuts[index] && present.isDug === !!isDug[index] && this.isPresent(index, levels)
            ? present
            : { corners: [levels[place], levels[place + 1], levels[place + 2], levels[place + 3]], loose: surface, cut: cuts[index], isDug: !!isDug[index] };
    }
    /** Number of the cell at a place in the frame of a cut, -1 outside the map. */
    private findCell({ x, y }: Direction, along: number, across: number): number {
        const place = x + y > 0 ? along : -along - 1;
        return x ? this.indexOf(place, across) : this.indexOf(across, place);
    }
    /**
     * Takes the ground above the slope of a cut away.
     * @param floors Level of the ground in front of the wall for every line
     * @returns Whether anything was left to take
     */
    private dig(cut: Cut, floors: readonly number[]): boolean {
        const { id, direction, edges, ends, lines, rests, progress } = cut, { along: alongs, across: acrosses } = findFrame(direction);
        const { levels, loose, cuts, ranks, has } = this.dug;
        const slopes = lines.map((level, line) => Math.max(level - progress, rests[line]));
        const corners = [0, 0, 0, 0];
        let isSinking = false;
        for (let i = 0; i < edges.length; i++) {
            for (let along = edges[i]; along < ends[i] && Math.min(slopes[i], slopes[i + 1]) + along < this.top; along++) {
                const index = this.findCell(direction, along, cut.column + i);
                if (index < 0) {
                    break;
                }
                let rank = 0, isAbove = along > edges[i];
                for (let corner = 0; corner < 4; corner++) {
                    const line = i + acrosses[corner];
                    corners[corner] = Math.max(floors[line], slopes[line] + along + alongs[corner]);
                    rank += corners[corner];
                    isAbove &&= corners[corner] >= this.first[4 * index + corner];
                }
                if (isAbove) {
                    continue;
                }
                const isKnown = has[index];
                if (!isKnown || rank < ranks[index] || (rank === ranks[index] && id < cuts[index])) {
                    ranks[index] = rank;
                    cuts[index] = id;
                }
                loose[index] = progress || cut.isCrushed || (isKnown && loose[index] === Loose.Gravel) ? Loose.Gravel : Loose.Rubble;
                this.dug.add(index);
                for (let corner = 0; corner < 4; corner++) {
                    if (corners[corner] < levels[4 * index + corner]) {
                        levels[4 * index + corner] = corners[corner];
                        isSinking = true;
                    }
                }
            }
        }
        return isSinking;
    }
    /**
     * Lets the rubble of a cut lie in front of it, as high as the slope is there. It falls by one level per cell to all
     * sides and covers what is lower.
     */
    private pile(cut: Cut): void {
        const { direction, column, edges } = cut, { dug } = this, level = [0, 0, 0, 0];
        for (let i = 0; i < edges.length; i++) {
            for (let along = edges[i] - APRON; along < edges[i]; along++) {
                const index = this.findCell(direction, along, column + i);
                if (index >= 0 && this.blocked[index]) {
                    this.cover(cut, index, level, 0);
                }
            }
        }
        if (!cut.hasHeap) {
            return;
        }
        const heap = this.findHeap(cut), seen = new Set<number>();
        for (let i = 0; i < heap.length; i += 4) {
            const x = heap[i], y = heap[i + 1];
            seen.add(this.indexOf(x, y)).add(this.indexOf(x - 1, y)).add(this.indexOf(x, y - 1)).add(this.indexOf(x - 1, y - 1));
        }
        for (const index of seen) {
            if (index < 0) {
                continue;
            }
            const rx = index % this.width, ry = (index - rx) / this.width;
            let isReached = false, isRaised = false;
            for (let corner = 0; corner < 4; corner++) {
                const x = rx + CORNERS[corner][0], y = ry + CORNERS[corner][1], ground = dug.levels[4 * index + corner];
                level[corner] = 0;
                for (let i = 0; i < heap.length; i += 4) {
                    const way = Math.max(Math.abs(x - heap[i]), Math.abs(y - heap[i + 1]));
                    isReached ||= heap[i + 2] - way > ground;
                    level[corner] = Math.max(level[corner], heap[i + 3] - way);
                }
                isRaised ||= level[corner] > ground;
            }
            if (isReached) {
                this.cover(cut, index, level, isRaised ? level[0] + level[1] + level[2] + level[3] : -1);
                for (let y = ry - 1; y <= ry + 1; y++) {
                    for (let x = rx - 1; x <= rx + 1; x++) {
                        seen.add(this.indexOf(x, y));
                    }
                }
            }
        }
    }
    /** Rubble of a cut on a cell, -1 as rank if it has been swept away already. */
    private cover({ id, progress, isCrushed }: Cut, index: number, level: readonly number[], rank: number): void {
        const { dug, heaps } = this, isDug = dug.has[index], isCovered = heaps.has[index], under = isCovered ? heaps : dug, isKnown = isCovered || isDug;
        const top = isCovered ? heaps.ranks[index] : -1, isHighest = !isKnown || rank > top || (rank === top && (rank >= 0 || !isDug) && id < under.cuts[index]);
        heaps.loose[index] = rank >= 0 && !progress && !isCrushed ? Loose.Rubble : isKnown ? under.loose[index] : Loose.Gravel;
        heaps.cuts[index] = isHighest ? id : under.cuts[index];
        heaps.ranks[index] = isHighest ? rank : top;
        for (let corner = 0; corner < 4; corner++) {
            heaps.levels[4 * index + corner] = Math.max(under.levels[4 * index + corner], level[corner]);
        }
        heaps.add(index);
    }
    /** Level of the ground in front of the wall for every line. */
    private findFloors({ direction, column, edges, lines }: Cut): number[] {
        const { along, across } = findFrame(direction), floors = lines.map(() => this.top);
        for (let i = 0; i < edges.length; i++) {
            const index = this.findCell(direction, edges[i] - 1, column + i);
            for (let corner = 0; corner < 4 && index >= 0; corner++) {
                if (along[corner]) {
                    floors[i + across[corner]] = Math.min(floors[i + across[corner]], this.dug.levels[4 * index + corner]);
                }
            }
        }
        return smoothDown(floors);
    }
    /** The corners of the map along the broken wall, four numbers each: x, y, and the level of the rubble there, right after the collapse and now. */
    private findHeap({ direction, column, edges, lines, progress }: Cut): number[] {
        const { along, across } = findFrame(direction), heap: number[] = [];
        for (let i = 0; i < edges.length; i++) {
            const index = this.findCell(direction, edges[i], column + i), x = index % this.width, y = (index - x) / this.width;
            for (let corner = 0; corner < 4 && index >= 0; corner++) {
                if (!along[corner]) {
                    const first = lines[i + across[corner]] + edges[i];
                    heap.push(x + CORNERS[corner][0], y + CORNERS[corner][1], first, Math.min(first - progress, this.dug.levels[4 * index + corner]));
                }
            }
        }
        return heap;
    }
    /** Whether there is a wall at most as many cells away as cliffs close ground around them. */
    private hasWallNear(index: number, levels: Uint8Array): boolean {
        const x = index % this.width, y = (index - x) / this.width;
        for (let ry = y - APRON; ry <= y + APRON; ry++) {
            for (let rx = x - APRON; rx <= x + APRON; rx++) {
                const cell = this.indexOf(rx, ry), right = rx < x + APRON ? this.indexOf(rx + 1, ry) : -1, near = ry < y + APRON ? this.indexOf(rx, ry + 1) : -1;
                if (cell >= 0 && (isStep(levels, cell, right, 0) || isStep(levels, cell, near, 1))) {
                    return true;
                }
            }
        }
        return false;
    }
    /** Where a cliff has gone from all sides nothing closes the ground at its foot any more, although no cut has come there. */
    private openCliffside(isFixed: (index: number) => boolean): void {
        const { dug, next } = this, seen = new Set<number>();
        for (const index of dug.list) {
            const x = index % this.width, y = (index - x) / this.width;
            for (let ry = y - APRON - 1; ry <= y + APRON + 1; ry++) {
                for (let rx = x - APRON - 1; rx <= x + APRON + 1; rx++) {
                    const cell = this.indexOf(rx, ry);
                    if (cell >= 0 && this.cliffside[cell] && !(next.has[cell] && next.loose[cell])) {
                        seen.add(cell);
                    }
                }
            }
        }
        for (const cell of seen) {
            if (!isFixed(cell) && !this.hasWallNear(cell, next.levels)) {
                next.put(cell, next.levels.slice(4 * cell, 4 * cell + 4), 0, Loose.Gravel, 0, 0);
            }
        }
    }
    /** A step of one level beside loose ground crumbles away. */
    private sinkSides(isHeld: (index: number) => boolean): void {
        const { next } = this, { levels } = next, outer: Corners = [0, 0, 0, 0];
        for (const index of Int32Array.from(next.list.filter((cell) => next.loose[cell])).sort()) {
            const rx = index % this.width, ry = (index - rx) / this.width;
            for (const { dx, dy, own, other } of SIDES) {
                const neighbour = this.indexOf(rx + dx, ry + dy);
                if (neighbour < 0) {
                    continue;
                }
                let isSinking = false;
                for (let i = 0; i < 2; i++) {
                    if (levels[4 * neighbour + other[i]] - levels[4 * index + own[i]] !== 1) {
                        continue;
                    }
                    for (let corner = 0; !isSinking && corner < 4; corner++) {
                        outer[corner] = levels[4 * neighbour + corner];
                    }
                    outer[other[i]]--;
                    if (hasRamp(outer)) {
                        isSinking = true;
                    }
                    else {
                        outer[other[i]]++;
                    }
                }
                if (isSinking && !isHeld(neighbour)) {
                    next.put(neighbour, outer, 0, next.has[neighbour] ? next.loose[neighbour] : Loose.None, next.has[neighbour] ? next.cuts[neighbour] : 0, next.has[neighbour] && next.isDug[neighbour]);
                }
            }
        }
    }
}
/** Whether there is a wall between a cell and the one beside it, on a side as in `SIDES`. */
function isStep(levels: Uint8Array, cell: number, beside: number, side: number): boolean {
    const { own, other } = SIDES[side];
    return beside >= 0 && own.some((corner, i) => Math.abs(levels[4 * cell + corner] - levels[4 * beside + other[i]]) >= WALL_LEVELS);
}
/** Corners along x or y in the direction of a cut. */
function findFrame({ x, y }: Direction): Frame {
    return FRAMES[x ? (x > 0 ? 0 : 1) : y > 0 ? 2 : 3];
}
const FRAMES: readonly Frame[] = [
    { along: CORNERS.map(([dx]) => dx), across: CORNERS.map(([, dy]) => dy) },
    { along: CORNERS.map(([dx]) => 1 - dx), across: CORNERS.map(([, dy]) => dy) },
    { along: CORNERS.map(([, dy]) => dy), across: CORNERS.map(([dx]) => dx) },
    { along: CORNERS.map(([, dy]) => 1 - dy), across: CORNERS.map(([dx]) => dx) },
];
export function isSame(a: Corners, b: Corners): boolean {
    return a.every((level, corner) => level === b[corner]);
}
