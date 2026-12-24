import type { TileCollection } from '../map/TileCollection';
import { LandType } from '../type/LandType';
import { type Cut, fromFrame, smoothDown, toFrameCorner } from './Cut';
import type { Direction } from './groundTypes';
import { CORNERS, type Corners, findRamp, readCorners, SIDES } from './ramps';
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
/** Several cuts can shape a cell: the deepest slope counts and the highest rubble on top of it, or the older cut if they are equal. */
interface ShapedCell extends PlannedCell {
    readonly rank: number;
}
type ShapedGround = Map<number, ShapedCell>;
const UNTOUCHED: PlannedGround = new Map();
/** Cells in front of a wall that are made free even where no rubble falls. The map closes that much ground behind a cliff. */
const APRON = 2;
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
    /** The present shape of all cells that are not as in the beginning. */
    private cells: PlannedGround = new Map();
    constructor(tiles: TileCollection) {
        const { width, height } = tiles.getMapSize();
        this.width = width;
        this.height = height;
        this.top = tiles.getMaxTileHeight();
        this.first = new Uint8Array(4 * width * height);
        this.exists = new Uint8Array(width * height);
        this.blocked = new Uint8Array(width * height);
        tiles.forEach(({ rx, ry, z, rampType, landType }) => {
            const index = rx + ry * width;
            this.exists[index] = 1;
            this.first.set(readCorners({ z, rampType }), 4 * index);
            this.blocked[index] = Number(landType === LandType.Rock || landType === LandType.Cliff);
        });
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
    set(cells: PlannedGround): void {
        this.cells = cells;
    }
    /** @param target Filled and handed back */
    readCorners(index: number, cells: ReadonlyMap<number, PlannedCell> = this.cells, target: Corners = [0, 0, 0, 0]): Corners {
        const planned = cells.get(index)?.corners;
        for (let corner = 0; corner < 4; corner++) {
            target[corner] = planned ? planned[corner] : this.first[4 * index + corner];
        }
        return target;
    }
    /** Highest difference of level between two cells that touch each other, at the corners that they share. */
    findStep(index: number, other: number): number {
        const { x, y } = this.placeOf(index), place = this.placeOf(other);
        const corners = this.readCorners(index), others = this.readCorners(other);
        let step = 0;
        CORNERS.forEach(([dx, dy], corner) => CORNERS.forEach(([otherX, otherY], i) => {
            if (x + dx === place.x + otherX && y + dy === place.y + otherY) {
                step = Math.max(step, Math.abs(corners[corner] - others[i]));
            }
        }));
        return step;
    }
    /**
     * The shape that the ground has after these cuts. It does not depend on their order.
     * @param isHeld Whether something stands on a cell. Rubble does not cover it
     * @returns Nothing if ground would have to sink that something stands on
     */
    compute(cuts: readonly Cut[], isHeld: (index: number) => boolean): PlannedGround | undefined {
        const dug: ShapedGround = new Map();
        // Ground that sinks in front of a cut takes the floor of the cut along, so that all of them are looked at again.
        for (let isSinking = true; isSinking;) {
            isSinking = cuts.map((cut) => this.dig(cut, dug)).some(Boolean);
        }
        const filled: ShapedGround = new Map(dug);
        cuts.forEach((cut) => this.pile(cut, dug, filled));
        const cells: PlannedGround = new Map();
        for (const index of [...filled.keys()].sort((a, b) => a - b)) {
            const { corners, loose, cut, isDug } = filled.get(index), present = this.cells.get(index);
            if (isSame(corners, this.readCorners(index)) || !isHeld(index)) {
                cells.set(index, { corners, loose, cut, isDug });
            }
            else if (isDug) {
                return undefined;
            }
            else if (present) {
                cells.set(index, present);
            }
        }
        this.sinkSides(cells, isHeld);
        cells.forEach((cell, index) => {
            if (cell.loose === Loose.Gravel && cell.corners.every((level) => level === cell.corners[0])) {
                cells.set(index, { ...cell, loose: Loose.Cleared });
            }
        });
        return cells;
    }
    /**
     * Takes the ground above the slope of a cut away.
     * @returns Whether anything was left to take
     */
    private dig(cut: Cut, cells: ShapedGround): boolean {
        const { id, direction, column, edges, ends, lines, rests, progress } = cut;
        const floors = this.findFloors(cut, cells);
        const slopes = lines.map((level, line) => Math.max(level - progress, rests[line]));
        let isSinking = false;
        edges.forEach((edge, i) => {
            for (let along = edge; along < ends[i] && Math.min(slopes[i], slopes[i + 1]) + along < this.top; along++) {
                const { x, y } = fromFrame(direction, along, column + i), index = this.indexOf(x, y);
                if (index < 0) {
                    break;
                }
                const levels = CORNERS.map(([dx, dy]) => {
                    const place = toFrameCorner(direction, x + dx, y + dy), line = place.across - column;
                    return Math.max(floors[line], slopes[line] + place.along);
                });
                const first = this.readCorners(index, UNTOUCHED);
                if (along > edge && levels.every((level, corner) => level >= first[corner])) {
                    continue;
                }
                const present = cells.get(index), before = present?.corners ?? first;
                const corners = before.map((level, corner) => Math.min(level, levels[corner])) as Corners;
                const rank = sum(levels), isDeepest = !present || rank < present.rank || (rank === present.rank && id < present.cut);
                isSinking ||= !isSame(corners, before);
                cells.set(index, {
                    corners, loose: progress || present?.loose === Loose.Gravel ? Loose.Gravel : Loose.Rubble,
                    cut: isDeepest ? id : present.cut, rank: isDeepest ? rank : present.rank, isDug: true,
                });
            }
        });
        return isSinking;
    }
    /**
     * Lets the rubble of a cut lie in front of it, as high as the slope is there. It falls by one level per cell to all
     * sides and covers what is lower.
     * @param dug What all cuts have taken away
     */
    private pile(cut: Cut, dug: ReadonlyMap<number, ShapedCell>, cells: ShapedGround): void {
        const { id, direction, column, edges, progress } = cut;
        const cover = (index: number, corners: Corners, rank: number) => {
            const present = cells.get(index), isDug = dug.has(index), top = present && present !== dug.get(index) ? present.rank : -1;
            const isHighest = !present || rank > top || (rank === top && (rank >= 0 || !isDug) && id < present.cut);
            cells.set(index, {
                corners, loose: rank >= 0 && !progress ? Loose.Rubble : present?.loose || Loose.Gravel,
                cut: isHighest ? id : present.cut, rank: isHighest ? rank : top, isDug,
            });
        };
        edges.forEach((edge, i) => {
            for (let along = edge - APRON; along < edge; along++) {
                const { x, y } = fromFrame(direction, along, column + i), index = this.indexOf(x, y);
                if (index >= 0 && this.blocked[index]) {
                    cover(index, this.readCorners(index, cells), 0);
                }
            }
        });
        if (!cut.hasHeap) {
            return;
        }
        const heap = this.findHeap(cut, dug);
        const seen = new Set(heap.flatMap(({ x, y }) => [this.indexOf(x, y), this.indexOf(x - 1, y), this.indexOf(x, y - 1), this.indexOf(x - 1, y - 1)]));
        for (const index of seen) {
            if (index < 0) {
                continue;
            }
            const rx = index % this.width, ry = (index - rx) / this.width;
            const ground = this.readCorners(index, dug), corners = this.readCorners(index, cells);
            const firsts = [0, 0, 0, 0], levels = [0, 0, 0, 0];
            CORNERS.forEach(([dx, dy], corner) => {
                for (const stone of heap) {
                    const way = Math.max(Math.abs(rx + dx - stone.x), Math.abs(ry + dy - stone.y));
                    firsts[corner] = Math.max(firsts[corner], stone.first - way);
                    levels[corner] = Math.max(levels[corner], stone.level - way);
                }
            });
            if (firsts.some((level, corner) => level > ground[corner])) {
                const isRaised = levels.some((level, corner) => level > ground[corner]);
                cover(index, corners.map((level, corner) => Math.max(level, levels[corner])) as Corners, isRaised ? sum(levels) : -1);
                for (let y = ry - 1; y <= ry + 1; y++) {
                    for (let x = rx - 1; x <= rx + 1; x++) {
                        seen.add(this.indexOf(x, y));
                    }
                }
            }
        }
    }
    /** Level of the ground in front of the wall for every line. */
    private findFloors({ direction, column, edges, lines }: Cut, cells: ReadonlyMap<number, PlannedCell>): number[] {
        const floors = lines.map(() => this.top);
        edges.forEach((edge, i) => this.forEdge(direction, edge - 1, edge, column + i, cells, (across, level) => {
            floors[across - column] = Math.min(floors[across - column], level);
        }));
        return smoothDown(floors);
    }
    /** The corners of the map along the broken wall with the level of the rubble there, right after the collapse and now. */
    private findHeap({ direction, column, edges, lines, progress }: Cut, dug: ReadonlyMap<number, PlannedCell>): { x: number; y: number; first: number; level: number }[] {
        const heap: { x: number; y: number; first: number; level: number }[] = [];
        edges.forEach((edge, i) => this.forEdge(direction, edge, edge, column + i, dug, (across, level, x, y) => {
            const first = lines[across - column] + edge;
            heap.push({ x, y, first, level: Math.min(first - progress, level) });
        }));
        return heap;
    }
    /** Calls back with the level of the two corners of a cell that lie at a place along the direction of a cut. */
    private forEdge(direction: Direction, along: number, place: number, across: number, cells: ReadonlyMap<number, PlannedCell>,
        callback: (across: number, level: number, x: number, y: number) => void): void {
        const { x, y } = fromFrame(direction, along, across), index = this.indexOf(x, y);
        if (index < 0) {
            return;
        }
        const corners = this.readCorners(index, cells);
        CORNERS.forEach(([dx, dy], corner) => {
            const at = toFrameCorner(direction, x + dx, y + dy);
            if (at.along === place) {
                callback(at.across, corners[corner], x + dx, y + dy);
            }
        });
    }
    /** A step of one level beside loose ground crumbles away. */
    private sinkSides(cells: PlannedGround, isHeld: (index: number) => boolean): void {
        const loose = [...cells.keys()].filter((index) => cells.get(index).loose).sort((a, b) => a - b);
        for (const index of loose) {
            const { corners } = cells.get(index);
            const rx = index % this.width, ry = (index - rx) / this.width;
            for (const { dx, dy, own, other } of SIDES) {
                const neighbour = this.indexOf(rx + dx, ry + dy);
                if (neighbour < 0) {
                    continue;
                }
                const outer = this.readCorners(neighbour, cells);
                const sinks = own.map((corner, i) => {
                    const isStep = outer[other[i]] - corners[corner] === 1;
                    if (isStep) {
                        outer[other[i]]--;
                    }
                    if (isStep && !findRamp(outer)) {
                        outer[other[i]]++;
                        return false;
                    }
                    return isStep;
                });
                if (sinks.some(Boolean) && !isHeld(neighbour)) {
                    cells.set(neighbour, { loose: Loose.None, cut: 0, isDug: false, ...cells.get(neighbour), corners: outer });
                }
            }
        }
    }
}
export function isSame(a: Corners, b: Corners): boolean {
    return a.every((level, corner) => level === b[corner]);
}
const sum = (levels: readonly number[]): number => levels.reduce((total, level) => total + level, 0);
