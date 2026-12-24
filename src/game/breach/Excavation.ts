import type { Cut } from './Cut';
import { fromFrame } from './Cut';
import { findCut, findWall, isBreakable, type Site } from './findCut';
import { findReach, isOpenLand, isOpenWater } from './findReach';
import { isSame, type PlannedCell } from './GroundPlan';
import type { Direction } from './groundTypes';
/** Cells with a new shape or surface. */
export type MovedCells = readonly number[];
/** Cells that are looked through at most for a way out. */
const FAR = 1500;
/** Before anything had broken. */
const FIRST_GROUND: ReadonlyMap<number, PlannedCell> = new Map();
/** All cuts in the ground of a match, in the order in which they were made. Knows nothing of weapons and units. */
export class Excavation {
    private readonly list: Cut[] = [];
    private nextId = 1;
    /** How often the shape of the ground has been worked out, which is most of the time that a step costs. */
    plans = 0;
    /** The last change was refused because it would have locked somebody in, and not because something stands there. */
    isNeeded = false;
    /** Where water was in the beginning. */
    private readonly firstWater = new Set<number>();
    constructor(private readonly site: Site) {
        const { width, height } = site.plan;
        for (let index = 0; index < width * height; index++) {
            if (site.plan.indexOf(index % width, Math.floor(index / width)) >= 0 && site.isWater(index)) {
                this.firstWater.add(index);
            }
        }
    }
    get plan(): Site['plan'] {
        return this.site.plan;
    }
    get cuts(): readonly Cut[] {
        return this.list;
    }
    /** Whether a wall gives way at all in this match. A building that stands on it does not count. */
    isBreakable(x: number, y: number, direction: Direction): boolean {
        return isBreakable(this.site, x, y, direction);
    }
    /**
     * A wall gives way at the cell above it.
     * @param half Columns that break off on both sides of the cell
     */
    open(x: number, y: number, direction: Direction, half: number): { cut: Cut; cells: MovedCells } | undefined {
        for (const hasHeap of [true, false]) {
            const cut = findCut(this.site, this.nextId, x, y, direction, half, hasHeap);
            const cells = cut && this.tryCuts([...this.list, cut]);
            if (cells) {
                this.nextId++;
                this.list.push(cut);
                return { cut, cells };
            }
        }
        return undefined;
    }
    /** The slope of a cut goes some steps on, or as many of them as nothing stands in the way of. */
    advance(cut: Cut, steps = 1): MovedCells | undefined {
        const first = cut.progress;
        for (cut.progress = Math.min(cut.limit, first + steps); cut.progress > first; cut.progress--) {
            const cells = this.tryCuts(this.list);
            if (cells) {
                return cells;
            }
        }
        return undefined;
    }
    /** The slope of a cut stays as it is, only its rubble is broken small. */
    crush(cut: Cut): MovedCells | undefined {
        if (cut.progress || cut.isCrushed) {
            return undefined;
        }
        cut.isCrushed = true;
        const cells = this.tryCuts(this.list);
        return cells?.length ? cells : undefined;
    }
    /**
     * Where the slope of a cut is so near to the other side of the high ground that only a thin wall is left there. When that breaks
     * as well, both slopes meet one level below the top. So whoever is up there still gets down, while others go over it.
     * @returns The cell above that wall and the direction in which it can be opened
     */
    findBackWall(cut: Cut): { x: number; y: number; direction: Direction } | undefined {
        const { direction, column, edges, ends } = cut, middle = (edges.length - 1) >> 1;
        const columns = edges.map((_, i) => i).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b);
        for (const i of columns) {
            const back = this.findBack(cut, i), place = back && fromFrame(direction, back.meeting, column + i);
            if (place && this.plan.changed.get(this.plan.indexOf(place.x, place.y))?.isDug) {
                return { ...fromFrame(direction, ends[i] - 1, column + i), direction: back.direction };
            }
        }
        return undefined;
    }
    /** Steps until the slope of a cut meets the other side, at most as many as are asked for. */
    findStepsToBack(cut: Cut, steps: number): number {
        const i = (cut.edges.length - 1) >> 1, back = this.findBack(cut, i);
        const left = back ? Math.min(cut.lines[i], cut.lines[i + 1]) + back.meeting + 1 - back.top - cut.progress : 0;
        return left > 0 ? Math.min(left, steps) : steps;
    }
    /** The wall on the other side of a column, seen from there: its highest level and the cell where a slope from here meets the one that it will leave. */
    private findBack({ direction, column, edges, ends }: Cut, i: number): { direction: Direction; meeting: number; top: number } | undefined {
        const back: Direction = { x: 0 - direction.x as Direction['x'], y: 0 - direction.y as Direction['y'] };
        const { x, y } = fromFrame(direction, ends[i] - 1, column + i), wall = this.plan.indexOf(x, y) >= 0 ? findWall(this.plan, x, y, back) : undefined;
        if (!wall) {
            return undefined;
        }
        const top = Math.max(...wall.top), rise = top - 1 - ((Math.min(...wall.low) + top) >> 1);
        return { direction: back, meeting: Math.max(edges[i], ends[i] - 1 - rise), top };
    }
    /** Numbers that differ whenever the ground does. */
    toNumbers(): number[] {
        const numbers = this.list.flatMap(({ id, direction, column, edges, progress, work }) =>
            [id, direction.x + 1, direction.y + 1, column + 1024, edges[0] + 1024, edges.length, progress, work]);
        this.plan.changed.forEach(({ corners, loose }, index) => {
            numbers.push(index, loose, ...corners);
        });
        return numbers;
    }
    private tryCuts(cuts: readonly Cut[]): MovedCells | undefined {
        this.plans++;
        this.isNeeded = false;
        const before = this.plan.changed, after = this.plan.compute(cuts, (index) => this.site.isHeld(index), (index) => this.site.isFixed(index));
        if (!after) {
            return undefined;
        }
        const moved: number[] = [];
        const compare = (_: PlannedCell, index: number) => {
            const cell = before.get(index), next = after.get(index);
            if (cell !== next && (cell?.loose !== next?.loose || !isSame(this.plan.readCorners(index, before), this.plan.readCorners(index, after)))) {
                moved.push(index);
            }
        };
        after.forEach(compare);
        before.forEach((cell, index) => after.has(index) || compare(cell, index));
        this.plan.set(after, moved);
        // Only ground that has been water until now can stop a ship.
        if (this.locksIn(moved, before, false) || (moved.some((index) => this.site.isWater(index)) && this.locksIn(moved, before, true))) {
            this.plan.set(before, moved);
            this.isNeeded = true;
            return undefined;
        }
        return moved.sort((a, b) => a - b);
    }
    /**
     * Somebody would lose most of the ground that he can walk on, or could when the match began: the only way down from a hill or out of a pit, while he is there.
     * A ship would lose most of its water.
     * @param before The shape of the ground until now
     */
    private locksIn(moved: MovedCells, before: ReadonlyMap<number, PlannedCell>, isShip: boolean): boolean {
        const { plan, site } = this, seen = new Set<number>(), isOpen = isShip ? isOpenWater : isOpenLand;
        for (const index of moved) {
            const { x, y } = plan.placeOf(index);
            for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) {
                const start = plan.indexOf(x + dx, y + dy);
                if (start < 0 || seen.has(start)) {
                    continue;
                }
                const reached = findReach(site, start, undefined, FAR, isOpen), looked = new Set<number>();
                reached.forEach((cell) => seen.add(cell));
                for (const cell of reached.size < FAR ? reached : []) {
                    if (looked.has(cell) || !site.isOccupied(cell, isShip)) {
                        continue;
                    }
                    const least = 2 * reached.size + 1, first = findReach(site, cell, before, least, isOpen);
                    // Many small losses may not add up to a big one either, so what the map had counts as well.
                    if (first.size >= least || (first.size > reached.size && findReach(site, cell, FIRST_GROUND, least, isShip ? (_, index) => this.firstWater.has(index) : isOpen).size >= least)) {
                        return true;
                    }
                    first.forEach((other) => looked.add(other));
                }
            }
        }
        return false;
    }
}
