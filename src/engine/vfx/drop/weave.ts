import { CORDS, RINGS, widthOf, type Cloth } from "./Cloth";
/** Between two cords the cloth has one more line of corners, where it bulges or folds. */
export const COLUMNS = CORDS * 2;
export const CORNERS = COLUMNS * RINGS;
export const CORNER_INDICES = COLUMNS * (RINGS - 1) * 6;
/** Share of its fold that shows, the rest is hidden in smaller ones. */
const DEEP = 0.8;
/** Share of the length of a gore by which its hem is cut out between two cords. */
const CUT_OUT = 0.07;
const folds = new Int8Array(CORNERS);
for (let i = 0; i < CORNERS; i++) {
    folds[i] = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1 > 0.42 ? 1 : -1;
}
/** Triangles of one canopy whose corners begin at `first`. */
export function indexCanopy(index: Uint16Array | Uint32Array, at: number, first: number): void {
    for (let ring = 0; ring < RINGS - 1; ring++) {
        for (let column = 0; column < COLUMNS; column++) {
            const next = (column + 1) % COLUMNS, a = first + ring * COLUMNS + column, b = first + ring * COLUMNS + next;
            index.set([a, b, a + COLUMNS, a + COLUMNS, b, b + COLUMNS], at);
            at += 6;
        }
    }
}
/**
 * Corners and normals of the cloth. Whatever it has more of than the way from one cord to the next one bulges outwards
 * while there is air in it, and lies in folds when there is none.
 * @param first Number of its first corner
 */
export function weave({ at, fill }: Cloth, place: Float32Array, normal: Float32Array, first: number): void {
    const isFull = fill > 0.75;
    for (let ring = 0; ring < RINGS; ring++) {
        const above = Math.max(0, ring - 1), below = Math.min(RINGS - 1, ring + 1), width = widthOf(ring);
        for (let cord = 0; cord < CORDS; cord++) {
            const next = (cord + 1) % CORDS, a = (ring * CORDS + cord) * 3, b = (ring * CORDS + next) * 3;
            const even = (first + ring * COLUMNS + cord * 2) * 3, odd = even + 3;
            place[even] = at[a];
            place[even + 1] = at[a + 1];
            place[even + 2] = at[a + 2];
            // Along the cords and across them.
            const c = (above * CORDS + cord) * 3, d = (below * CORDS + cord) * 3, e = (above * CORDS + next) * 3, f = (below * CORDS + next) * 3;
            const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2];
            const vx = at[d] + at[f] - at[c] - at[e], vy = at[d + 1] + at[f + 1] - at[c + 1] - at[e + 1], vz = at[d + 2] + at[f + 2] - at[c + 2] - at[e + 2];
            let nx = uz * vy - uy * vz, ny = ux * vz - uz * vx, nz = uy * vx - ux * vy;
            const size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            nx /= size;
            ny /= size;
            nz /= size;
            const spare = Math.sqrt(Math.max(0, width * width - ux * ux - uy * uy - uz * uz)) * 0.5 * DEEP;
            const deep = isFull ? spare : Math.min(spare, width * 0.42) * (folds[ring * COLUMNS + cord * 2] || 1);
            const lift = ring === RINGS - 1 ? -CUT_OUT : 0;
            place[odd] = at[a] + ux * 0.5 + nx * deep + vx * lift;
            place[odd + 1] = at[a + 1] + uy * 0.5 + ny * deep + vy * lift;
            place[odd + 2] = at[a + 2] + uz * 0.5 + nz * deep + vz * lift;
            normal[odd] = nx;
            normal[odd + 1] = ny;
            normal[odd + 2] = nz;
        }
        // On a cord two gores meet.
        for (let cord = 0; cord < CORDS; cord++) {
            const even = (first + ring * COLUMNS + cord * 2) * 3, right = even + 3, left = (first + ring * COLUMNS + (cord * 2 + COLUMNS - 1) % COLUMNS) * 3;
            const x = normal[left] + normal[right], y = normal[left + 1] + normal[right + 1], z = normal[left + 2] + normal[right + 2], size = Math.sqrt(x * x + y * y + z * z) || 1;
            normal[even] = x / size;
            normal[even + 1] = y / size;
            normal[even + 2] = z / size;
        }
    }
}
