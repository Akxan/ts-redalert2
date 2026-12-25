import type { LoadedModel, Paint } from '../model/ModelLibrary';
import { createEntrances, readEntrances, type Entrance } from './entrances';
import { furnish, type Furniture } from './furniture';
import { openHouse } from './HouseShell';
import { findDoors, findWindows, HouseShape, type Opening } from './openings';
import { Yard, type Doorstep } from './Yard';
/** What one sees behind an opening. */
export interface Room {
    /** World units behind the pane that are free, how far they go to the left and to the right for who looks in, and the height of the floor there. */
    readonly room: number;
    readonly left: number;
    readonly right: number;
    readonly floor: number;
}
/** A window that soldiers can use, or a doorway in which they lie. */
export interface Lookout extends Opening, Room {
    /** 0 east (+x), 1 north (-z), 2 west, 3 south. */
    readonly side: number;
    /** World units of bare wall above and below it. */
    readonly above: number;
    readonly below: number;
    /** Number of the door that it is, below 0 for a window. */
    readonly door: number;
}
/** A place for one of them. */
export interface Post {
    /** Number of the window. */
    readonly window: number;
    /** World units along the wall from its middle, to the right of who looks at it. */
    readonly along: number;
    /** Width that he has for himself. */
    readonly width: number;
    readonly side: number;
}
/** What one has to know about a kind of house to let people in and out, and to fight from it. */
export interface HousePlan {
    /** The house with panes and doors that move. Its own model if that has got all of it. */
    readonly model: LoadedModel;
    readonly windows: readonly Lookout[];
    /** Part of the pane of each window, or of the dark one looks into. Below 0 for a doorway. */
    readonly panes: readonly number[];
    readonly posts: readonly Post[];
    readonly entrances: readonly Entrance[];
    readonly yard: Yard;
    /** What soldiers bring along, and the dark behind windows and doors. */
    readonly furniture: Furniture;
    /** Where a flag can stand on the roof. */
    readonly mast?: readonly [x: number, y: number, z: number];
}
/** Somebody needs so much room behind a window, and nobody sees more of a room than that. */
const SHALLOWEST = 30;
const DEEPEST = 74;
/** Places on one side of a house. */
const MOST_PLACES = 6;
/** World units that one soldier needs along a wall, and between two of them in a wide window. */
const ELBOWS = 38;
const APART = 48;
/** A window is no place to shoot from if something hides it from so near. */
const VIEW = 60;
/** What lies further behind a wall is no window, but glass in the shade of something. */
const DEEP_SET = 24;
/** Above that there is the roof: places for those who find none below it. */
const HIGH = 190;
/** Steps in which the wall around a window is felt, and how much its front may differ there. */
const FEEL = 12;
const EVEN = 3;
/** World units before a door in which one stands to open it. */
const BEFORE_DOOR = [26, 40, 56, 72];
/** Looks at the roof along each side of a house. */
const ROOF_LOOKS = 9;
/**
 * Finds out where soldiers may stand in a house, how they get there, and makes the model that shows them. It takes some
 * milliseconds, so it comes in small steps.
 * @param isManned False if people only go in and out: then it keeps its windows
 * @param paint What is painted on it
 */
export function* planHouse(model: LoadedModel, isManned: boolean, paint: Paint): Generator<void, HousePlan> {
    const shape = new HouseShape(model, paint);
    yield;
    const own = readEntrances(shape), doors = own.length ? [] : yield* findDoors(shape);
    const yard = yield* Yard.create(shape, own.length ? own.map(({ path: [[x, , z]] }): Doorstep => [[x, z]]) : doors.map(findDoorsteps));
    yield;
    const windows: Lookout[] = [], posts: Post[] = [];
    if (isManned) {
        yield* occupy(shape, doors, windows, posts);
    }
    const mast = isManned ? findMast(shape) : undefined;
    yield;
    const halls = doors.map((door) => ({ ...door, room: Math.max(SHALLOWEST, Math.min(DEEPEST, measureRoom(shape, door))), ...measureWidth(shape, door, SHALLOWEST), floor: door.y - door.height / 2 }));
    const furniture = yield* furnish(windows, halls);
    yield;
    const glazed = windows.filter(({ door }) => door < 0);
    const { panes, leaves, model: shell } = glazed.length || doors.length ? yield* openHouse(shape, glazed, doors) : { panes: [], leaves: [], model };
    return { model: shell, windows, panes: windows.map((window) => panes[glazed.indexOf(window)] ?? -1), posts, entrances: own.length ? own : createEntrances(doors, leaves, yard), yard, furniture, mast };
}
function findDoorsteps({ x, z, nx, nz, depth }: Opening): Doorstep {
    return BEFORE_DOOR.map((out) => [x + nx * (Math.max(0, depth) + out), z + nz * (Math.max(0, depth) + out)] as const);
}
/** Chooses the windows and the places at them. */
function* occupy(shape: HouseShape, doors: readonly Opening[], windows: Lookout[], posts: Post[]): Generator<void> {
    const points = readPoints(shape), found = (yield* findWindows(shape, doors)).filter(({ isOpen, depth }) => isOpen || depth < DEEP_SET);
    for (let side = 0; side < 4; side++) {
        let count = 0;
        for (const window of found.filter((window) => sideOf(window) === side).sort((a, b) => rate(b) - rate(a))) {
            if (count >= MOST_PLACES) {
                break;
            }
            yield;
            const places = findPlaces(shape, window, points), room = places.length ? measureRoom(shape, window) : 0;
            if (room < SHALLOWEST) {
                continue;
            }
            const deep = Math.min(DEEPEST, room), number = windows.push({
                ...window, room: deep, ...measureWidth(shape, window, deep), floor: findFloor(window), side, door: -1,
                above: feel(shape, window, window.height / 2, 1, 5), below: feel(shape, window, -window.height / 2, -1, 4),
            }) - 1;
            for (const along of places.slice(0, MOST_PLACES - count)) {
                posts.push({ window: number, along, width: Math.min(ELBOWS * 1.2, window.width / places.length), side });
                count++;
            }
        }
        // On a side without a window somebody lies in the doorway.
        for (let door = 0; door < doors.length && !count; door++) {
            const opening = doors[door], places = sideOf(opening) === side ? findPlaces(shape, opening, []) : [];
            if (places.length && measureRoom(shape, opening) > SHALLOWEST) {
                const number = windows.push({
                    ...opening, room: DEEPEST, ...measureWidth(shape, opening, DEEPEST), floor: opening.y - opening.height / 2, side, door, above: 0, below: 0,
                }) - 1;
                for (const along of places.slice(0, 2)) {
                    posts.push({ window: number, along, width: ELBOWS, side });
                    count++;
                }
            }
        }
    }
}
export function sideOf({ nx, nz }: Pick<Opening, 'nx' | 'nz'>): number {
    return Math.round(Math.atan2(-nz, nx) / (Math.PI / 2) + 4) % 4;
}
/** The lower floors come first, then what is as large as a window. */
function rate({ y, width, height }: Opening): number {
    return (y > HIGH ? -4 : 0) - y / 200 + Math.min(1, width / 36) + Math.min(1, height / 36) - (height > 90 ? 2 : 0) - (width > 320 ? 4 : 0);
}
/** The points `window` of the model, x, y, z: where the holes of a bunker are. */
function readPoints({ model: { def }, origins }: HouseShape): readonly (readonly number[])[] {
    const point = def.points?.window;
    return point ? point.at.map((at, i) => at.map((v, axis) => v + origins[(point.parts?.[i] ?? point.part) * 3 + axis])) : [];
}
/** Places along a window from which one can look out. */
function findPlaces(shape: HouseShape, window: Opening, points: readonly (readonly number[])[]): number[] {
    const { x, y, z, nx, nz, width, height, depth } = window, front = Math.max(0, depth);
    const isFree = (along: number) => {
        const out = front + VIEW, way = shape.measure(x + nz * along + nx * out, y + height * 0.2, z - nx * along + nz * out, -nx, -nz, out + 3);
        return way === undefined || way > out - 5;
    };
    if (width < APART * 1.4) {
        return isFree(0) || isFree(-width * 0.25) || isFree(width * 0.25) ? [0] : [];
    }
    if (window.isOpen) {
        const holes = points.map(([px, py, pz]) => ({ along: (px - x) * nz - (pz - z) * nx, out: (px - x) * nx + (pz - z) * nz, up: Math.abs(py - y) }))
            .filter(({ along, out, up }) => Math.abs(along) < width / 2 && out > 0 && out < 110 && up < height);
        if (holes.length) {
            return holes.flatMap(({ along }) => width / holes.length > APART * 3 || holes.length === 1 && width > APART * 2.6 ? [along - APART / 2, along + APART / 2] : [along]);
        }
    }
    const count = Math.min(MOST_PLACES, Math.floor(width / APART)), places = Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * width).filter(isFree);
    // The ones in the middle first.
    return places.sort((a, b) => Math.abs(a) - Math.abs(b));
}
/** World units behind a pane up to the next wall or the slope of the roof. */
function measureRoom(shape: HouseShape, { x, y, z, nx, nz, width, height }: Opening): number {
    let room = Infinity;
    for (const [along, up] of [[0, -0.3], [-0.45, 0.45], [0.45, 0.45]]) {
        const way = shape.measure(x + nz * along * width - nx, y + up * height, z - nx * along * width - nz, -nx, -nz, DEEPEST + 4, shape.inside);
        room = Math.min(room, way ?? DEEPEST + 4);
    }
    return room - 3;
}
/** How wide a room is: one sees a little of it beside the window, but it must not stick out of a tower. */
function measureWidth(shape: HouseShape, { x, y, z, nx, nz, width }: Opening, room: number): { left: number; right: number } {
    const most = width / 2 + BESIDE, free = [most, most];
    for (const deep of [1, 9, room * 0.55, room - 2]) {
        for (const side of [0, 1]) {
            const sign = side ? 1 : -1, way = shape.measure(x - nx * deep, y, z - nz * deep, nz * sign, -nx * sign, most + 3, shape.inside);
            free[side] = Math.min(free[side], Math.max(width / 2, (way ?? Infinity) - 3));
        }
    }
    return { left: free[0], right: free[1] };
}
/** World units of a room that one sees on each side of its window. */
const BESIDE = 13;
/** The floor lies as far below the window as a person needs, but not in the ground. */
function findFloor({ y, height }: Opening): number {
    return Math.max(0.8, y - height / 2 - 46);
}
/** How far the bare wall goes on above a window or below it: up to the eaves, a flower box, the ground. */
function feel(shape: HouseShape, { x, y, z, nx, nz, width, depth }: Opening, edge: number, sign: 1 | -1, steps: number): number {
    const out = Math.max(0, depth) + VIEW, expected = VIEW + Math.max(0, depth) - depth;
    for (let step = 1; step <= steps; step++) {
        const up = y + edge + sign * step * FEEL;
        for (const along of up > 2 ? [-0.3, 0.3] : []) {
            const way = shape.measure(x + nz * along * width + nx * out, up, z - nx * along * width + nz * out, -nx, -nz, out + RECEDE);
            if (way === undefined || Math.abs(way - expected) > EVEN) {
                return (step - 1) * FEEL;
            }
        }
        if (up <= 2) {
            return (step - 1) * FEEL;
        }
    }
    return steps * FEEL;
}
/** World units behind the pane in which there still can be a wall. */
const RECEDE = 20;
/** The highest place of the roof that is not just a chimney. */
function findMast({ surface, isHouse, model: { def: { parts } } }: HouseShape): HousePlan['mast'] {
    const [low, high] = surface.bulk, heights: number[] = [];
    for (let i = 0; i < ROOF_LOOKS * ROOF_LOOKS; i++) {
        const x = low.x + (high.x - low.x) * (i % ROOF_LOOKS + 0.5) / ROOF_LOOKS, z = low.z + (high.z - low.z) * (Math.floor(i / ROOF_LOOKS) + 0.5) / ROOF_LOOKS;
        const spot = surface.cast({ x, y: high.y + 200, z }, { x: 0, y: -1, z: 0 });
        heights.push(spot && spot.ny > 0.3 && (isHouse[spot.piece] || /^lantern/.test(parts[spot.piece].name)) ? spot.y : -1);
    }
    let best = -Infinity, found = -1;
    heights.forEach((height, i) => {
        const column = i % ROOF_LOOKS, row = Math.floor(i / ROOF_LOOKS);
        // Something of the same height is beside it, and better in the middle than at the end.
        const beside = [column ? i - 1 : -1, column < ROOF_LOOKS - 1 ? i + 1 : -1, i - ROOF_LOOKS, i + ROOF_LOOKS].filter((k) => heights[k] > height - 34 && heights[k] < height + 34).length;
        const value = height + Math.min(2, beside) * 60 - Math.hypot(column - (ROOF_LOOKS - 1) / 2, row - (ROOF_LOOKS - 1) / 2) * 7;
        if (height > 40 && value > best) {
            best = value;
            found = i;
        }
    });
    return found < 0 ? undefined : [
        low.x + (high.x - low.x) * (found % ROOF_LOOKS + 0.5) / ROOF_LOOKS, heights[found], low.z + (high.z - low.z) * (Math.floor(found / ROOF_LOOKS) + 0.5) / ROOF_LOOKS,
    ];
}
