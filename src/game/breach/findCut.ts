import { type Cut, fromFrame, NO_REST, smoothDown, smoothUp, toFrame } from './Cut';
import type { GroundPlan } from './GroundPlan';
import type { Direction } from './groundTypes';
import { SIDES } from './ramps';
/** Levels between which ground counts as a wall. Everything lower can be walked. */
export const WALL = 2;
/** Cells that a cut can go on into the high ground. What is left behind them is a new cliff. */
const MAX_LENGTH = 40;
/** What the search has to know about the match. */
export interface Site {
    readonly plan: GroundPlan;
    /** A cell that must not move: something stands on it, or it never does. */
    isHeld(index: number): boolean;
    /** A cell that never moves in this match, whatever happens. */
    isFixed(index: number): boolean;
    /** People can walk here: no water, no rock. */
    isLand(index: number): boolean;
    /** Ships can go here. */
    isWater(index: number): boolean;
    /** Somebody is here who would have to get out again: on land, or a ship. */
    isOccupied(index: number, isShip: boolean): boolean;
}
/** The four directions in the order in which they are tried. */
export const DIRECTIONS: readonly Direction[] = SIDES.map(({ dx, dy }) => ({ x: dx, y: dy }));
/** Levels on both sides of a wall at the two corners that the cells share, in the order of the lines of a cut. */
interface Wall {
    low: [number, number];
    top: [number, number];
}
/**
 * The wall between a cell and the one in front of it.
 * @param direction From the lower cell to this one
 */
export function findWall(plan: GroundPlan, x: number, y: number, direction: Direction): Wall | undefined {
    const step = readStep(plan, x, y, direction);
    return step && Math.max(step.top[0] - step.low[0], step.top[1] - step.low[1]) >= WALL && step.top[0] >= step.low[0] && step.top[1] >= step.low[1]
        ? step
        : undefined;
}
/** Whether a wall can ever give way: none of the cells that would sink right behind it stay where they are for ever. */
export function isBreakable({ plan, isFixed }: Site, x: number, y: number, direction: Direction): boolean {
    const wall = findWall(plan, x, y, direction);
    return !!wall && !isStuck(plan, isFixed, x, y, direction, wall);
}
/** Whether some of the cells behind a wall that sink when it gives way cannot do so. */
function isStuck(plan: GroundPlan, isHeld: Site['isHeld'], x: number, y: number, direction: Direction, { low, top }: Wall): boolean {
    const ground = Math.min(...low), rise = Math.max(...top) - ground;
    for (let i = 0; i < rise - (rise >> 1); i++) {
        const index = plan.indexOf(x + i * direction.x, y + i * direction.y);
        if (index < 0 || plan.readCorners(index).every((level) => level <= ground)) {
            break;
        }
        if (isHeld(index)) {
            return true;
        }
    }
    return false;
}
/** Whether a cell is the upper edge of a cliff. */
export function isEdge(plan: GroundPlan, x: number, y: number): boolean {
    return DIRECTIONS.some((direction) => findWall(plan, x, y, direction));
}
/**
 * Works out what breaks off when a wall gives way at a cell.
 * @param x Place of the cell above the wall
 * @param direction From the lower ground to this cell
 * @param half Columns on each side of it
 */
export function findCut(site: Site, id: number, x: number, y: number, direction: Direction, half: number, hasHeap = true): Cut | undefined {
    const { plan } = site;
    const first = findWall(plan, x, y, direction);
    if (!first) {
        return undefined;
    }
    const { along, across } = toFrame(direction, x, y);
    const columns = [{ edge: along, wall: first }];
    let column = across;
    const isGrowing = [true, true];
    const grow = (side: 0 | 1) => {
        const beside = side ? columns[columns.length - 1] : columns[0];
        const next = side ? column + columns.length : column - 1;
        const found = [0, -1, 1].map((shift) => {
            const edge = beside.edge + shift, place = fromFrame(direction, edge, next), wall = findWall(plan, place.x, place.y, direction);
            return wall && isAlike(wall, beside.wall) && !isStuck(plan, site.isHeld, place.x, place.y, direction, wall) ? { edge, wall } : undefined;
        }).find(Boolean);
        if (!found) {
            isGrowing[side] = false;
        }
        else if (side) {
            columns.push(found);
        }
        else {
            columns.unshift(found);
            column--;
        }
    };
    // Both sides in turn, so that a cliff that ends on one side gives way further on the other one.
    while (columns.length < 2 * half + 1 && (isGrowing[0] || isGrowing[1])) {
        const left = across - column, right = columns.length - 1 - left;
        grow(isGrowing[0] && (left <= right || !isGrowing[1]) ? 0 : 1);
    }
    const edges = columns.map(({ edge }) => edge);
    const tails = columns.map(({ edge, wall }, i) => findEnd(plan, direction, edge, column + i, Math.max(...wall.low)));
    const lines: number[] = [], floors: number[] = [], rests: number[] = [], lengths: number[] = [];
    for (let line = 0; line <= columns.length; line++) {
        const sides = [line - 1, line].filter((i) => i >= 0 && i < columns.length);
        const edge = Math.min(...sides.map((i) => edges[i]));
        const low = Math.min(...sides.map((i) => columns[i].wall.low[line - i]));
        const top = Math.max(...sides.map((i) => columns[i].wall.top[line - i]));
        floors.push(low);
        lines.push(((low + top) >> 1) - edge);
        lengths.push(Math.max(...sides.map((i) => tails[i].end)));
        rests.push(Math.max(...sides.map((i) => {
            const { end, ground } = tails[i], behind = ground?.[line - i] ?? low;
            return behind > low ? behind - end : NO_REST;
        })));
    }
    smoothDown(floors);
    smoothDown(lines);
    const held = rests.some((rest) => rest > NO_REST) ? smoothUp(rests) : rests;
    const limit = Math.max(0, ...lines.map((level, line) => level - Math.max(held[line], floors[line] - lengths[line])));
    const progress = hasHeap ? 0 : Math.min(limit, Math.max(0, ...lines.map((level, line) => level + Math.min(...edges) - floors[line])));
    return { id, direction, column, edges, ends: tails.map(({ end }) => end), lines, rests: held, hasHeap, limit, progress, work: 0 };
}
/** Both sides belong to one cliff. */
function isAlike(a: Wall, b: Wall): boolean {
    return Math.abs(Math.min(...a.low) - Math.min(...b.low)) <= 1 && Math.abs(Math.max(...a.top) - Math.max(...b.top)) <= 1;
}
/**
 * How far the high ground goes on behind its edge, and the levels of what lies behind a wall on the other side.
 * @param low Level of the ground in front, where a way is level that leads there
 */
function findEnd(plan: GroundPlan, direction: Direction, edge: number, across: number, low: number): { end: number; ground?: [number, number] } {
    for (let along = edge + 1; along < edge + MAX_LENGTH; along++) {
        const { x, y } = fromFrame(direction, along, across), step = readStep(plan, x, y, direction);
        if (!step || plan.readCorners(plan.indexOf(x, y)).every((level) => level <= low)) {
            return { end: along };
        }
        const rise = step.top.map((level, i) => level - step.low[i]);
        if (Math.max(...rise) >= WALL) {
            return { end: along };
        }
        if (Math.min(...rise) <= -WALL) {
            return { end: along, ground: step.top };
        }
    }
    return { end: edge + MAX_LENGTH };
}
/** Levels on both sides of the border between a cell (`top`) and the one before it in a direction (`low`). */
function readStep(plan: GroundPlan, x: number, y: number, direction: Direction): Wall | undefined {
    const high = plan.indexOf(x, y), below = plan.indexOf(x - direction.x, y - direction.y);
    if (high < 0 || below < 0) {
        return undefined;
    }
    const { own, other } = SIDES.find(({ dx, dy }) => dx === -direction.x && dy === -direction.y)!;
    const upper = plan.readCorners(high), lower = plan.readCorners(below);
    return { low: [lower[other[0]], lower[other[1]]], top: [upper[own[0]], upper[own[1]]] };
}
