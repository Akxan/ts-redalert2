/** What a side of a broken stone shows. */
export enum Coat {
    /** The outside of the cliff, as it has been for ages. */
    Old = 0,
    /** Broken right now. */
    Fresh = 1,
    /** All others are what grew or lay on top of the cliff. */
    Meadow = 2,
    Snow = 3,
    Sand = 4,
    Earth = 5,
    Paving = 6
}
/** A flat side. `points` holds x, y, z of its corners one after the other, anticlockwise seen from outside. */
export interface Facet {
    readonly points: number[];
    readonly nx: number;
    readonly ny: number;
    readonly nz: number;
    readonly coat: Coat;
}
/** A stone without hollows: nothing but its sides. */
export type Stone = readonly Facet[];
/** Closer to a plane than this counts as on it. */
const ON_PLANE = 0.05;
export interface Box {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    z0: number;
    z1: number;
}
/** @param coats Of the sides at x0, x1, y0, y1, z0 and z1 */
export function createStone({ x0, x1, y0, y1, z0, z1 }: Box, coats: readonly Coat[]): Stone {
    return [
        { nx: -1, ny: 0, nz: 0, coat: coats[0], points: [x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0] },
        { nx: 1, ny: 0, nz: 0, coat: coats[1], points: [x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1] },
        { nx: 0, ny: -1, nz: 0, coat: coats[2], points: [x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1] },
        { nx: 0, ny: 1, nz: 0, coat: coats[3], points: [x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0] },
        { nx: 0, ny: 0, nz: -1, coat: coats[4], points: [x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0] },
        { nx: 0, ny: 0, nz: 1, coat: coats[5], points: [x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1] },
    ];
}
/**
 * What of a stone lies behind a plane. Two halves of the same cut fit together without a gap.
 * @param nx Direction of the plane, of unit length, out of the part that is left
 * @param distance Of the plane from the origin
 * @returns Nothing if all of it lies in front, the stone itself if it is not touched
 */
export function cutStone(stone: Stone, nx: number, ny: number, nz: number, distance: number, coat: Coat): Stone | undefined {
    const facets: Facet[] = [], rim: number[] = [];
    let isCut = false;
    for (const facet of stone) {
        const { points } = facet, count = points.length, kept: number[] = [];
        for (let i = 0; i < count; i += 3) {
            const next = (i + 3) % count;
            const ax = points[i], ay = points[i + 1], az = points[i + 2], bx = points[next], by = points[next + 1], bz = points[next + 2];
            const a = ax * nx + ay * ny + az * nz - distance, b = bx * nx + by * ny + bz * nz - distance;
            if (a <= ON_PLANE) {
                kept.push(ax, ay, az);
                if (a >= -ON_PLANE) {
                    rim.push(ax, ay, az);
                }
            }
            else {
                isCut = true;
            }
            if ((a > ON_PLANE && b < -ON_PLANE) || (a < -ON_PLANE && b > ON_PLANE)) {
                const share = a / (a - b), x = ax + (bx - ax) * share, y = ay + (by - ay) * share, z = az + (bz - az) * share;
                kept.push(x, y, z);
                rim.push(x, y, z);
            }
        }
        if (kept.length >= 9) {
            facets.push({ ...facet, points: kept });
        }
    }
    if (!isCut) {
        return stone;
    }
    const lid = closeRim(rim, nx, ny, nz);
    if (lid.length >= 9) {
        facets.push({ points: lid, nx, ny, nz, coat });
    }
    return facets.length > 3 ? facets : undefined;
}
/** Puts the corners of a cut in order around it and leaves out those that are there twice. */
function closeRim(rim: readonly number[], nx: number, ny: number, nz: number): number[] {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < rim.length; i += 3) {
        x += rim[i];
        y += rim[i + 1];
        z += rim[i + 2];
    }
    const count = rim.length / 3;
    x /= count;
    y /= count;
    z /= count;
    // Any direction across the normal, and the one square to both.
    const flat = Math.abs(ny) < 0.9, length = flat ? Math.hypot(nx, nz) : Math.hypot(ny, nz);
    const ux = flat ? nz / length : 0, uy = flat ? 0 : nz / length, uz = flat ? -nx / length : -ny / length;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    const order: { at: number; angle: number }[] = [];
    for (let i = 0; i < rim.length; i += 3) {
        const dx = rim[i] - x, dy = rim[i + 1] - y, dz = rim[i + 2] - z;
        order.push({ at: i, angle: Math.atan2(dx * vx + dy * vy + dz * vz, dx * ux + dy * uy + dz * uz) });
    }
    order.sort((a, b) => a.angle - b.angle);
    const lid: number[] = [];
    for (const { at } of order) {
        const last = lid.length - 3;
        const isNew = (from: number) => Math.abs(rim[at] - lid[from]) + Math.abs(rim[at + 1] - lid[from + 1]) + Math.abs(rim[at + 2] - lid[from + 2]) > 4 * ON_PLANE;
        if (last < 0 || (isNew(last) && isNew(0))) {
            lid.push(rim[at], rim[at + 1], rim[at + 2]);
        }
    }
    return lid;
}
/** Breaks a stone in two along a plane. */
export function splitStone(stone: Stone, nx: number, ny: number, nz: number, distance: number): Stone[] {
    const back = cutStone(stone, nx, ny, nz, distance, Coat.Fresh), front = cutStone(stone, -nx, -ny, -nz, -distance, Coat.Fresh);
    return [back, front].filter((part): part is Stone => !!part);
}
/** Volume and centre of mass, added up from the pyramids between the sides and a point inside. */
export function weighStone(stone: Stone): { volume: number; x: number; y: number; z: number } {
    const [ox, oy, oz] = stone[0].points;
    let volume = 0, x = 0, y = 0, z = 0;
    for (const { points } of stone) {
        const ax = points[0] - ox, ay = points[1] - oy, az = points[2] - oz;
        for (let i = 6; i < points.length; i += 3) {
            const bx = points[i - 3] - ox, by = points[i - 2] - oy, bz = points[i - 1] - oz;
            const cx = points[i] - ox, cy = points[i + 1] - oy, cz = points[i + 2] - oz;
            const part = (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
            volume += part;
            x += part * (ax + bx + cx) / 4;
            y += part * (ay + by + cy) / 4;
            z += part * (az + bz + cz) / 4;
        }
    }
    const share = volume > 1e-6 ? 1 / volume : 0;
    return { volume, x: ox + x * share, y: oy + y * share, z: oz + z * share };
}
/** Every corner of a stone once: x, y, z. */
export function listCorners(stone: Stone): number[] {
    const corners: number[] = [];
    for (const { points } of stone) {
        for (let i = 0; i < points.length; i += 3) {
            let isKnown = false;
            for (let k = 0; k < corners.length && !isKnown; k += 3) {
                isKnown = Math.abs(corners[k] - points[i]) + Math.abs(corners[k + 1] - points[i + 1]) + Math.abs(corners[k + 2] - points[i + 2]) < 6 * ON_PLANE;
            }
            if (!isKnown) {
                corners.push(points[i], points[i + 1], points[i + 2]);
            }
        }
    }
    return corners;
}
