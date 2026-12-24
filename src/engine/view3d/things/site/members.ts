import { RAMP_START } from '../../model/MasterPalette';
import type { Box, HeightField } from './measure';
import { findDirection } from './PiecePen';
/** What a piece looks like, see `SitePieces`. */
export const PIECE = { block: 0, lattice: 1, girder: 2, planks: 3, cable: 4, plate: 5, tube: 6, float: 7 } as const;
/** How a member gets to its place: it falls the last bit, is raised around its foot, or grows from its foot to its end. */
export type Motion = 'drop' | 'swing' | 'grow';
/** A post, a beam or a board of the frame or of the scaffold. */
export interface Member {
    kind: number;
    /** Colour of the palette. */
    paint: number;
    motion: Motion;
    /** Its foot and its end in the model. */
    ax: number; ay: number; az: number;
    bx: number; by: number; bz: number;
    /** Its middle, length and direction when it is there. */
    x: number; y: number; z: number;
    length: number;
    qx: number; qy: number; qz: number; qw: number;
    /** Thickness upwards and sideways. */
    thick: number;
    wide: number;
    /** Shares of the construction: it comes, is there, goes, and is gone. */
    begin: number;
    land: number;
    leave: number;
    gone: number;
}
export type Side = 'allied' | 'soviet';
/** Shares of the construction that a member is on its way for. */
const ARRIVING = 0.055;
/** World units between two ribs of a frame. */
const BAY = 150;
const MOST_BAYS = 5;
/** So far below the skin of the house stays the frame, and so much it may come out of it. */
const BELOW = 14;
const POKES_OUT = 9;
/** A house that is lower or narrower than that has no frame. */
const LOW = 46;
const NARROW = 34;
const STOREY = 104;
/** From one rib to the next a roof does not rise more than that. */
const SLOPE = 60;
const FRAME = {
    allied: { post: { kind: PIECE.lattice, paint: RAMP_START.white + 3, thick: 13, wide: 13 }, beam: { kind: PIECE.lattice, paint: RAMP_START.white + 4, thick: 15, wide: 9 }, tie: { kind: PIECE.tube, paint: RAMP_START.steel + 5, thick: 7, wide: 7 } },
    soviet: { post: { kind: PIECE.girder, paint: RAMP_START.terracotta + 2, thick: 18, wide: 18 }, beam: { kind: PIECE.girder, paint: RAMP_START.terracotta + 3, thick: 20, wide: 13 }, tie: { kind: PIECE.girder, paint: RAMP_START.gun + 3, thick: 12, wide: 10 } },
} as const;
const SCAFFOLD = {
    allied: { pole: { kind: PIECE.tube, paint: RAMP_START.steel + 6, thick: 6.5, wide: 6.5 }, board: { kind: PIECE.planks, paint: RAMP_START.gold + 4, thick: 5, wide: 24 } },
    soviet: { pole: { kind: PIECE.tube, paint: RAMP_START.timber + 4, thick: 8, wide: 8 }, board: { kind: PIECE.planks, paint: RAMP_START.timber + 5, thick: 6, wide: 26 } },
} as const;
type Look = Pick<Member, 'kind' | 'paint' | 'thick' | 'wide'>;
function member(look: Look, motion: Motion, a: readonly [number, number, number], b: readonly [number, number, number], begin: number, leave: number, gone: number): Member {
    return {
        ...look, motion, ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2,
        ...findDirection(b[0] - a[0], b[1] - a[1], b[2] - a[2]), begin, land: begin + ARRIVING, leave, gone,
    };
}
/** The part of a house that is closed by walls, and when. */
export interface Shell {
    box: Box;
    field: HeightField;
    /** What it stands on, and where its roof is. Antennas and lamps may be higher. */
    floor: number;
    roof: number;
    begin: number;
    end: number;
}
/** Ribs that follow the shape of the house from inside, with ties between them. They are up before the walls get there and vanish behind them. */
export function planFrame({ box, field, floor, roof, begin, end }: Shell, side: Side): Member[] {
    const { post, beam, tie } = FRAME[side], members: Member[] = [], { step } = field;
    const isAlongX = box.x1 - box.x0 >= box.z1 - box.z0, grid = (v: number): number => (Math.floor(v / step) + 0.5) * step;
    const from = grid(isAlongX ? box.z0 : box.x0), to = isAlongX ? box.z1 : box.x1, tall = Math.max(1, roof - floor);
    const at = (along: number, y: number, across: number): [number, number, number] => isAlongX ? [along, y, across] : [across, y, along];
    const topAt = (along: number, across: number): number => isAlongX ? field.lowest(along, across) : field.lowest(across, along);
    const findRoom = (along: number, across: number): number => isAlongX ? field.findRoom(along, across, floor) : field.findRoom(across, along, floor);
    const hasRoom = (along: number, across: number): boolean => Math.min(topAt(along, across), findRoom(along, across)) > floor + LOW;
    // The first and the last rib stand just behind the walls, not below the eaves.
    let first = Infinity, last = -Infinity;
    for (let along = grid(isAlongX ? box.x0 : box.z0), end = isAlongX ? box.x1 : box.z1; along < end; along += step) {
        for (let across = from; across < to; across += step) {
            if (hasRoom(along, across)) {
                first = Math.min(first, along);
                last = along;
            }
        }
    }
    if (last - first < NARROW) {
        return members;
    }
    const bays = Math.max(1, Math.min(MOST_BAYS, Math.round((last - first) / BAY)));
    const start = Math.max(0.13, begin - 0.1), length = (end - begin) * 0.58, leave = end + 0.012, gone = leave + 0.04;
    const when = (station: number, y: number): number => start + length * (0.42 * station / bays + 0.58 * Math.min(1, Math.max(0, y - floor) / tall));
    /** Leaves out what would come out of a wall or a roof. */
    const add = (look: Look, motion: Motion, a: [number, number, number], b: [number, number, number], comes: number): void => {
        for (let i = 1; i < 8; i++) {
            const t = i / 8, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
            if (y > field.lowest(x, z) - BELOW + POKES_OUT || !field.hides(x, y, z)) {
                return;
            }
        }
        members.push(member(look, motion, a, b, comes, leave, gone));
    };
    /** A post in pieces, the upper ones are set on when the lower ones stand. */
    const raise = (station: number, along: number, across: number, low: number, top: number): void => {
        for (let y = low; y < top - 8;) {
            const high = top - y < STOREY * 3 ? top : y + STOREY * 2;
            members.push(member(post, y === floor ? 'swing' : 'drop', at(along, y, across), at(along, high, across), when(station, y), leave, gone));
            y = high;
        }
    };
    let before: { from: number; to: number; tops: [number, number][] }[] = [];
    for (let station = 0; station <= bays; station++) {
        const along = first + (last - first) * station / bays, ribs: typeof before = [];
        // The house need not be one block: every stretch of it gets a rib of its own.
        for (let across = from, open = NaN; across <= to + step; across += step) {
            const isInside = hasRoom(along, across);
            if (isInside && Number.isNaN(open)) {
                open = across;
            }
            if (isInside || Number.isNaN(open)) {
                continue;
            }
            const wide = across - step - open, steps = Math.max(1, Math.min(6, Math.round(wide / 70))), tops: [number, number][] = [];
            for (let i = 0; i <= steps && wide >= NARROW; i++) {
                const place = open + wide * i / steps, top = Math.max(floor + 12, Math.min(topAt(along, place) - BELOW, findRoom(along, place)));
                // Straight stretches are one beam.
                const [p, q] = [tops[tops.length - 2], tops[tops.length - 1]];
                if (p && Math.abs(p[1] + (top - p[1]) * (q[0] - p[0]) / (place - p[0]) - q[1]) < 9) {
                    tops.pop();
                }
                tops.push([place, top]);
            }
            if (tops.length) {
                ribs.push({ from: open, to: open + wide, tops });
            }
            open = NaN;
        }
        for (const { from: left, to: right, tops } of ribs) {
            tops.forEach(([across, top], i) => {
                const isEnd = i === 0 || i === tops.length - 1;
                if (top > floor + 30 && (isEnd || across - left > 150 && right - across > 150)) {
                    raise(station, along, across, floor, top);
                }
                if (!i) {
                    return;
                }
                const [other, height] = tops[i - 1], low = Math.min(top, height), high = Math.max(top, height), comes = when(station, high) + 0.02;
                if (high - low > Math.max(60, (across - other) * 1.2)) {
                    // The next storey stands back from the one below it.
                    add(beam, 'drop', at(along, low, other), at(along, low, across), when(station, low) + 0.02);
                    raise(station, along, top > height ? across : other, low, high);
                }
                else {
                    add(beam, 'drop', at(along, height, other), at(along, top, across), comes);
                }
            });
            // Beams that carry the floors.
            for (let y = floor + STOREY, [, ridge] = highest(tops); y < ridge - 40; y += STOREY) {
                let a = NaN, b = NaN;
                for (let across = left; across <= right + 1; across += step) {
                    if (topAt(along, across) - BELOW >= y) {
                        a = Number.isNaN(a) ? across : a;
                        b = across;
                    }
                }
                if (b - a >= NARROW) {
                    add(tie, 'drop', at(along, y, a), at(along, y, b), when(station, y) + 0.015);
                }
            }
        }
        if (station) {
            const back = first + (last - first) * (station - 1) / bays;
            for (const rib of ribs) {
                const other = before.find((one) => Math.abs(one.from - rib.from) < 40 && Math.abs(one.to - rib.to) < 40);
                if (!other) {
                    continue;
                }
                const ends = [[rib.tops[0], other.tops[0]], [rib.tops[rib.tops.length - 1], other.tops[other.tops.length - 1]]];
                for (const [[a, high], [b, height]] of ends) {
                    const eaves = Math.min(high, height);
                    for (let y = floor + STOREY; y < eaves - 40; y += STOREY) {
                        add(tie, 'drop', at(back, y, b), at(along, y, a), when(station, y) + 0.01);
                    }
                    if (eaves > floor + 30) {
                        // Next to a tower it stays as low as the lower roof.
                        const isSlope = Math.abs(high - height) < SLOPE;
                        add(beam, 'drop', at(back, isSlope ? height : eaves, b), at(along, isSlope ? high : eaves, a), when(station, eaves) + 0.025);
                    }
                }
                const ridge = highest(rib.tops), behind = highest(other.tops);
                if (rib.tops.length > 2 && ridge[1] > rib.tops[0][1] + 20 && Math.abs(ridge[1] - behind[1]) < SLOPE) {
                    add(tie, 'drop', at(back, behind[1], behind[0]), at(along, ridge[1], ridge[0]), when(station, ridge[1]) + 0.03);
                }
            }
        }
        before = ribs;
    }
    return members;
}
function highest(tops: [number, number][]): [number, number] {
    return tops.reduce((a, b) => (b[1] > a[1] ? b : a));
}
type Corner = [x: number, z: number];
/** Corners of the smallest convex shape around some points. */
export function findHull(points: Corner[]): Corner[] {
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list: Corner[]): Corner[] => {
        const hull: Corner[] = [];
        for (const p of list) {
            while (hull.length > 1) {
                const a = hull[hull.length - 2], b = hull[hull.length - 1];
                if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) {
                    break;
                }
                hull.pop();
            }
            hull.push(p);
        }
        hull.pop();
        return hull;
    };
    return sorted.length < 3 ? sorted : [...half(sorted), ...half(sorted.reverse())];
}
/** Leaves only so many corners, those first where the outline bends least. */
function simplify(hull: Corner[], most: number): Corner[] {
    const corners = [...hull];
    while (corners.length > most) {
        let best = 0, least = Infinity;
        corners.forEach((b, i) => {
            const a = corners[(i + corners.length - 1) % corners.length], c = corners[(i + 1) % corners.length];
            const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
            if (area < least) {
                least = area;
                best = i;
            }
        });
        corners.splice(best, 1);
    }
    return corners;
}
/** What is nearly a rectangle becomes one: small corners of a house are not worth a pole each. */
function straighten(hull: Corner[]): Corner[] {
    const x0 = Math.min(...hull.map(([x]) => x)), x1 = Math.max(...hull.map(([x]) => x)), z0 = Math.min(...hull.map(([, z]) => z)), z1 = Math.max(...hull.map(([, z]) => z));
    const twice = hull.reduce((sum, [x, z], i) => sum + x * hull[(i + 1) % hull.length][1] - z * hull[(i + 1) % hull.length][0], 0);
    return Math.abs(twice) / 2 > (x1 - x0) * (z1 - z0) * 0.85 ? [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] : hull;
}
/** World units between the wall and the scaffold, between two poles, and how far one reaches from its boards. */
const STANDS_OFF = 22;
const POLES = 135;
const REACH = 84;
/** So high is the railing above the uppermost boards. */
const RAILING = 30;
/** Share of the construction in which a scaffold is taken away, from the top down, and so long before that it is complete. */
const TAKEN_AWAY = [0.86, 0.975] as const;
const COMPLETE = 0.13;
/**
 * Poles, rails and boards around a tall house. They grow with its walls, and only as high as there is a wall to work on.
 * @param standsAt What is below a pole: the ground, the slab, or the roof of the house next to it. NaN = nothing that would carry it
 */
export function planScaffold({ field, floor, roof, begin, end }: Shell, side: Side, standsAt: (x: number, z: number) => number): Member[] {
    const { pole, board } = SCAFFOLD[side], members: Member[] = [], hull = straighten(simplify(findHull(field.findOutline(floor + 60)), 8));
    if (hull.length < 3) {
        return members;
    }
    const cx = hull.reduce((sum, [x]) => sum + x, 0) / hull.length, cz = hull.reduce((sum, [, z]) => sum + z, 0) / hull.length;
    const corners = hull.map(([x, z]): Corner => {
        const dx = x - cx, dz = z - cz, away = Math.hypot(dx, dz) || 1, more = STANDS_OFF * (hull.length <= 5 ? 1.41 : 1.1);
        return [x + dx / away * more, z + dz / away * more];
    });
    // Walls that take until the end are overtaken by their scaffold.
    const tall = Math.max(1, roof - floor), done = Math.max(begin + 0.1, Math.min(end, TAKEN_AWAY[0] - COMPLETE));
    const upAt = (y: number): number => begin + (done - begin) * Math.max(0, Math.min(1, (y - floor) / tall)) - 0.03;
    const downAt = (y: number): number => TAKEN_AWAY[1] - (TAKEN_AWAY[1] - TAKEN_AWAY[0]) * Math.min(1, Math.max(0, (y - floor) / tall));
    const sides = corners.map(([x0, z0], i) => {
        const [x1, z1] = corners[(i + 1) % corners.length], length = Math.hypot(x1 - x0, z1 - z0) || 1, bays = Math.max(1, Math.round(length / POLES));
        // Inwards is where the middle of the house is.
        const turn = ((x1 - x0) * (cz - z0) - (z1 - z0) * (cx - x0) > 0 ? 1 : -1) / length, ix = -(z1 - z0) * turn, iz = (x1 - x0) * turn, levels: number[] = [];
        for (let bay = 0; bay < bays; bay++) {
            let wall = floor, foot = -Infinity;
            for (const share of [0.2, 0.5, 0.8]) {
                const t = (bay + share) / bays, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, stands = standsAt(x, z);
                foot = Number.isNaN(stands) || foot > stands ? foot : stands;
                for (let away = STANDS_OFF; away <= REACH; away += field.step * 0.7) {
                    wall = Math.max(wall, field.at(x + ix * away, z + iz * away));
                }
            }
            // The uppermost boards lie so that one can work on the edge of the roof.
            const most = Math.floor((Math.min(wall, roof) - floor + 24) / STOREY);
            levels.push(foot === -Infinity || floor + most * STOREY < foot + STOREY * 0.7 ? 0 : most);
        }
        return { x0, z0, x1, z1, bays, ix, iz, levels };
    });
    sides.forEach(({ x0, z0, x1, z1, bays, ix, iz, levels }, i) => {
        const before = sides[(i + sides.length - 1) % sides.length].levels, spot = (bay: number): Corner => [x0 + (x1 - x0) * bay / bays, z0 + (z1 - z0) * bay / bays];
        for (let bay = 0; bay < bays; bay++) {
            const [x, z] = spot(bay), foot = standsAt(x, z), most = Math.max(levels[bay], bay ? levels[bay - 1] : before[before.length - 1]), top = floor + most * STOREY + RAILING;
            // One pole on top of the other.
            for (let y = foot; most && y < top - 8; y += STOREY * 2) {
                const high = Math.min(top, y + STOREY * 2);
                members.push({ ...member(pole, 'grow', [x, y, z], [x, high, z], upAt(y) - 0.03, downAt(high), downAt(y) + 0.004), land: upAt(high) });
            }
        }
        for (let level = 1, most = Math.max(...levels); level <= most; level++) {
            const y = floor + level * STOREY, begins = upAt(y) + (i & 1) * 0.008, leaves = downAt(y) - 0.012;
            for (let bay = 0; bay < bays; bay++) {
                if (levels[bay] < level) {
                    continue;
                }
                const start = bay;
                while (bay + 1 < bays && levels[bay + 1] >= level) {
                    bay++;
                }
                // Boards lie between the poles and the wall, with a rail on their outer side.
                const [ax, az] = spot(start), [bx, bz] = spot(bay + 1), rail = y + RAILING - 4;
                members.push(member(board, 'drop', [ax + ix * 11, y - 5, az + iz * 11], [bx + ix * 11, y - 5, bz + iz * 11], begins + 0.015, leaves - 0.01, leaves + 0.012));
                members.push(member(pole, 'grow', [ax, rail, az], [bx, rail, bz], begins + 0.02, leaves - 0.012, leaves));
                if ((level + i) % 2) {
                    const [ex, ez] = spot(start + 1);
                    members.push(member(pole, 'grow', [ax, y - STOREY, az], [ex, y, ez], begins + 0.01, leaves, leaves + 0.018));
                }
            }
        }
    });
    return members;
}
