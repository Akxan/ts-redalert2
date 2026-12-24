import { type GroundModel, Surface } from '@/engine/vfx/core/GroundModel';
import { ROOM_AT_WAY, ROOM_ON_ROCK } from './cliffShape';
const TILE = 256;
/** Lower steps than this are steps of a slope, not walls. */
const LEAST_WALL = 6;
/** How the rock goes on at the end of a side. */
export enum End {
    /** Not at all: it runs out. */
    Free,
    /** It stands against another wall that is higher. */
    Against,
    Straight,
    /** Around a corner that sticks out. */
    Convex,
    /** Into a corner. */
    Concave
}
export interface SideEnd {
    kind: End;
    /** World units that the rock may reach out here. */
    room: number;
    /** Height at which the rock has its foot here. The ground in front of this wall may lie higher. */
    base: number;
    /** The side in which the rock goes on. */
    next?: CliffSide;
}
/** One side of a tile where the ground breaks off. */
export interface CliffSide {
    /** Numbers of the tile above and of the one below. */
    top: number;
    foot: number;
    topKind: Surface;
    footKind: Surface;
    /** Outwards. Seen from there the side runs from its first end to its second one. */
    dx: number;
    dz: number;
    x: [number, number];
    z: [number, number];
    high: [number, number];
    low: [number, number];
    /** World units that the rock may reach out in the middle. */
    room: number;
    ends: [SideEnd, SideEnd];
    /** World units along the rock from where it starts to the first end of this side. Its surface runs on without a seam by that. */
    way: number;
}
/** Length that a corner that sticks out has along the rock, whatever its radius is. */
export const CORNER_WAY = 48;
const ROOM_IN_WATER = 70;
/** At a corner with rock on both sides of it even the largest tank keeps further away. */
export const ROOM_AT_CORNER = 56;
/** Between two walls each of them gets a little less than half a tile. */
const ROOM_IN_GORGE = 112;
/** Corners in the order of `GroundModel.corners`: near (x, z+1), back (x, z), right (x+1, z), front (x+1, z+1). */
const CORNERS = [[0, 1], [0, 0], [1, 0], [1, 1]] as const;
/** The neighbour, the two corners in the order in which the wall is seen from outside, and the same two of the neighbour. */
const SIDES = [
    { dx: -1, dz: 0, from: 1, to: 0, otherFrom: 2, otherTo: 3 },
    { dx: 1, dz: 0, from: 3, to: 2, otherFrom: 0, otherTo: 1 },
    { dx: 0, dz: -1, from: 2, to: 1, otherFrom: 3, otherTo: 0 },
    { dx: 0, dz: 1, from: 0, to: 3, otherFrom: 1, otherTo: 2 },
] as const;
type Meeting = { side: CliffSide; end: 0 | 1 };
/** All sides at which the ground breaks off within the map, each knows how it goes on at its ends. */
export function findCliffSides(ground: GroundModel): CliffSide[] {
    const sides: CliffSide[] = [], heights = [0, 0, 0, 0], others = [0, 0, 0, 0], corners = new Map<number, Meeting[]>();
    for (let index = 0; index < ground.width * ground.height; index++) {
        if (!ground.contains(index)) {
            continue;
        }
        const rx = index % ground.width, ry = Math.floor(index / ground.width);
        ground.corners(index, heights);
        for (const { dx, dz, from, to, otherFrom, otherTo } of SIDES) {
            const foot = tileAt(ground, rx + dx, ry + dz);
            if (foot < 0) {
                continue;
            }
            ground.corners(foot, others);
            const high: [number, number] = [heights[from], heights[to]], low: [number, number] = [Math.min(others[otherFrom], high[0]), Math.min(others[otherTo], high[1])];
            if (high[0] - low[0] < LEAST_WALL && high[1] - low[1] < LEAST_WALL) {
                continue;
            }
            const ends = [from, to].map((corner) => [rx + CORNERS[corner][0], ry + CORNERS[corner][1]]);
            const room = findRoom(ground, rx + dx, ry + dz, dx, dz, Math.max(low[0], low[1]));
            const side: CliffSide = {
                top: index, foot, topKind: ground.surfaceOf(index), footKind: ground.surfaceOf(foot), dx, dz, high, low, room,
                x: [ends[0][0] * TILE, ends[1][0] * TILE], z: [ends[0][1] * TILE, ends[1][1] * TILE],
                ends: [{ kind: End.Free, room, base: low[0] }, { kind: End.Free, room, base: low[1] }],
                way: 0,
            };
            sides.push(side);
            ends.forEach(([cx, cz], end) => {
                if (high[end] - low[end] >= LEAST_WALL) {
                    const key = cx + cz * (ground.width + 1), met = corners.get(key);
                    met ? met.push({ side, end: end as 0 | 1 }) : corners.set(key, [{ side, end: end as 0 | 1 }]);
                }
            });
        }
    }
    corners.forEach((meetings) => joinSides(ground, meetings));
    measureWays(sides);
    return sides;
}
/** Goes along every rock from its start to its end. One that closes around itself starts anywhere. */
function measureWays(sides: CliffSide[]): void {
    const measured = new Set<CliffSide>();
    for (const side of sides) {
        if (measured.has(side)) {
            continue;
        }
        let first = side;
        for (let before = side.ends[0].next; before && before !== side; before = before.ends[0].next) {
            first = before;
        }
        let way = first.top * 37;
        for (let own: CliffSide | undefined = first; own && !measured.has(own); own = own.ends[1].next) {
            measured.add(own);
            own.way = way;
            way += TILE + (own.ends[1].kind === End.Convex ? CORNER_WAY : 0);
        }
    }
}
function tileAt(ground: GroundModel, rx: number, ry: number): number {
    const index = rx + ry * ground.width;
    return rx >= 0 && ry >= 0 && rx < ground.width && ry < ground.height && ground.contains(index) ? index : -1;
}
function roomOn(ground: GroundModel, rx: number, ry: number): number {
    const index = tileAt(ground, rx, ry), kind = index < 0 ? Surface.Rock : ground.surfaceOf(index);
    return kind === Surface.Rock ? ROOM_ON_ROCK : kind === Surface.Water ? ROOM_IN_WATER : ROOM_AT_WAY;
}
const beyond = [0, 0, 0, 0];
/** @param level Height of the ground at the foot */
function findRoom(ground: GroundModel, rx: number, ry: number, dx: number, dz: number, level: number): number {
    const next = tileAt(ground, rx + dx, ry + dz), room = roomOn(ground, rx, ry);
    if (next < 0) {
        return room;
    }
    ground.corners(next, beyond);
    return Math.min(beyond[0], beyond[1], beyond[2], beyond[3]) > level + 60 ? Math.min(room, ROOM_IN_GORGE) : room;
}
/** Finds out which of the walls that meet at a corner of the map are one and the same rock. */
function joinSides(ground: GroundModel, meetings: Meeting[]): void {
    const pairs: { a: Meeting; b: Meeting; kind: End; miss: number }[] = [];
    meetings.forEach((a, i) => meetings.slice(i + 1).forEach((b) => {
        const kind = findKind(a, b);
        if (kind !== End.Free) {
            const high = Math.abs(a.side.high[a.end] - b.side.high[b.end]), low = Math.abs(a.side.low[a.end] - b.side.low[b.end]);
            // The rock goes on even if the ground below it is deeper there. Two rocks that touch at a corner grow together.
            pairs.push({ a, b, kind, miss: high + (kind === End.Concave ? low : (kind === End.Convex || low > 1 ? 0.5 : 0) + low / 1000) });
        }
    }));
    pairs.sort((one, other) => one.miss - other.miss);
    const joined = new Set<Meeting>();
    for (const { a, b, kind, miss } of pairs) {
        if (miss > 1 || joined.has(a) || joined.has(b)) {
            continue;
        }
        joined.add(a).add(b);
        let room = Math.min(a.side.room, b.side.room);
        if (kind === End.Convex) {
            // The tile that touches the corner only.
            const { side, end } = a, way = b.side;
            const own = roomOn(ground, (side.x[end] + (side.dx + way.dx) * TILE / 2 - TILE / 2) / TILE, (side.z[end] + (side.dz + way.dz) * TILE / 2 - TILE / 2) / TILE);
            room = Math.min(room, Math.max(own, room >= ROOM_IN_GORGE ? ROOM_AT_CORNER : 0));
        }
        const base = Math.min(a.side.low[a.end], b.side.low[b.end]);
        a.side.ends[a.end] = { kind, room, base, next: b.side };
        b.side.ends[b.end] = { kind, room, base, next: a.side };
    }
    meetings.filter((meeting) => meetings.length > 1 && !joined.has(meeting)).forEach(({ side, end }) => (side.ends[end].kind = End.Against));
}
/** How the second wall goes on from the first one. */
function findKind({ side: a, end }: Meeting, { side: b, end: other }: Meeting): End {
    if (end === other) {
        return End.Free;
    }
    if (a.dx === b.dx && a.dz === b.dz) {
        return End.Straight;
    }
    // Seen from outside a side runs along (dz, -dx).
    const along = (b.dx * a.dz - b.dz * a.dx) * (end ? 1 : -1);
    return along > 0 ? End.Convex : along < 0 ? End.Concave : End.Free;
}
