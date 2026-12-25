import type { ModelSpot, Patch, PictureFrame } from "@/engine/view3d/model/ModelSurface";
import { VfxRandom } from "../../core/VfxRandom";
/** Shape of a mark, so that it takes the light like a hollow or a torn edge and not like something that was glued on. */
export interface Relief {
    /** World units between two corners of its mesh. */
    readonly step: number;
    /**
     * Height over the surface in world units. Whatever lies lower only bends the light, the surface itself stays closed.
     * @param across From the left (-1) to the right edge (1) of its picture, @param up from the lower to the upper edge
     */
    readonly height: (across: number, up: number) => number;
    /** Tongues of torn metal around the hole. */
    readonly petals?: { readonly count: readonly [number, number]; readonly long: number; readonly radius: number; readonly up: number };
    /** A plate that hangs on by one edge. */
    readonly flap?: boolean;
}
/** A mesh finer than this is not worth it. */
const MOST_CORNERS = 420;
const ring = (distance: number, at: number, wide: number) => Math.exp(-(((distance - at) / wide) ** 2));
const bowl = (distance: number, reach: number) => distance < reach ? (1 - (distance / reach) ** 2) ** 2 : 0;
const step = (value: number, from: number, to: number) => {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
};
/** By the name of the painter whose pictures they fit. */
export const RELIEFS: Readonly<Record<string, Relief>> = {
    speck: { step: 9, height: (x, y) => -0.7 * bowl(Math.hypot(x, y), 0.4) },
    pit: { step: 6, height: (x, y) => 0.9 * ring(Math.hypot(x, y), 0.62, 0.2) - 2.2 * bowl(Math.hypot(x, y), 0.55) },
    puncture: { step: 5, height: (x, y) => 1.1 * ring(Math.hypot(x, y), 0.62, 0.16) },
    groove: {
        step: 8, height: (x, y) => {
            const long = step(x, -1, -0.8) * (1 - step(x, 0.2, 1));
            return long * (1.5 * ring(Math.abs(y), 0.72, 0.2) - 2 * bowl(Math.abs(y), 0.6));
        },
    },
    dent: { step: 7, height: (x, y) => -5.5 * bowl(Math.hypot(x, y), 0.9) + 0.7 * ring(Math.hypot(x, y), 0.92, 0.1) },
    buckle: { step: 8, height: (x, y) => -8 * bowl(Math.hypot(x, y * 1.1), 0.95) + 1.6 * Math.sin(x * 5 + y * 3) * bowl(Math.hypot(x, y), 0.8) },
    ripple: { step: 7, height: (x, y) => 1.9 * Math.cos(Math.hypot(x, y) * Math.PI * 5) * bowl(Math.hypot(x, y), 1.05) - 3 * bowl(Math.hypot(x, y), 0.5) },
    hole: { step: 8, height: (x, y) => 2.6 * ring(Math.hypot(x, y + 0.12), 0.4, 0.09) - 3 * bowl(Math.hypot(x, y + 0.12), 0.34), petals: { count: [4, 6], long: 6, radius: 0.36, up: -0.12 } },
    tear: { step: 9, height: (x, y) => 1.6 * ring(Math.hypot(x, y + 0.08), 0.5, 0.14), petals: { count: [5, 7], long: 12, radius: 0.42, up: -0.08 } },
    gap: { step: 11, height: (x, y) => -3 * (1 - step(Math.max(Math.abs(x) / 0.8, Math.abs(y) / 0.76), 0.82, 1.02)), flap: true },
    melt: { step: 8, height: (_x, y) => 1.4 * ring(y, 0.62, 0.12) + 1.2 * ring(y, 0.24, 0.1) - 1.6 * bowl(Math.abs(y - 0.44), 0.16) },
    blister: { step: 9, height: (x, y) => 0.9 * Math.sin(x * 11) * Math.sin(y * 10 + x * 4) * bowl(Math.hypot(x, y), 1) },
    acid: { step: 9, height: (x, y) => -2 * bowl(Math.hypot(x, (y - 0.45) * 2), 0.85) },
    bricks: { step: 8, height: (x, y) => -3.5 * (1 - step(Math.hypot(x, y), 0.62, 0.85)) },
    plaster: { step: 8, height: (x, y) => -2.6 * (1 - step(Math.hypot(x, y), 0.74, 0.9)) },
};
/** What a patch gets from its mark. */
export interface Lie {
    readonly frame: PictureFrame;
    readonly relief: Relief;
}
/** Splits what a mark covers into small triangles and gives it its shape. */
export function raise({ places, normals, shares, pieces, indices }: Patch, { frame: { right, up, halfWidth, halfHeight }, relief: { step: longest, height } }: Lie): Patch {
    const p = [...places], n = [...normals], s = [...shares], owner = [...pieces], corners: number[] = [], halves = new Map<number, number>();
    const wide = halfWidth * 2, high = halfHeight * 2;
    const reach = (a: number, b: number) => Math.hypot((s[a * 2] - s[b * 2]) * wide, (s[a * 2 + 1] - s[b * 2 + 1]) * high);
    /** The corner in the middle of an edge. Both triangles beside it get the same one. */
    const halve = (a: number, b: number): number => {
        const key = Math.min(a, b) * 65536 + Math.max(a, b), known = halves.get(key);
        if (known !== undefined) {
            return known;
        }
        const made = owner.length;
        for (let axis = 0; axis < 3; axis++) {
            p.push((p[a * 3 + axis] + p[b * 3 + axis]) / 2);
            n.push((n[a * 3 + axis] + n[b * 3 + axis]) / 2);
        }
        s.push((s[a * 2] + s[b * 2]) / 2, (s[a * 2 + 1] + s[b * 2 + 1]) / 2);
        owner.push(owner[a]);
        halves.set(key, made);
        return made;
    };
    const split = (a: number, b: number, c: number): void => {
        const ab = reach(a, b), bc = reach(b, c), ca = reach(c, a), most = Math.max(ab, bc, ca);
        if (most <= longest || owner.length > MOST_CORNERS) {
            corners.push(a, b, c);
        }
        else if (most === ab) {
            const m = halve(a, b);
            split(a, m, c);
            split(m, b, c);
        }
        else if (most === bc) {
            const m = halve(b, c);
            split(a, b, m);
            split(a, m, c);
        }
        else {
            const m = halve(c, a);
            split(a, b, m);
            split(m, b, c);
        }
    };
    for (let i = 0; i < indices.length; i += 3) {
        split(indices[i], indices[i + 1], indices[i + 2]);
    }
    const count = owner.length, eps = 0.04;
    for (let i = 0; i < count; i++) {
        const x = s[i * 2] * 2 - 1, y = 1 - s[i * 2 + 1] * 2, own = height(x, y);
        const alongRight = (height(x + eps, y) - height(x - eps, y)) / (2 * eps * halfWidth), alongUp = (height(x, y + eps) - height(x, y - eps)) / (2 * eps * halfHeight);
        const nx = n[i * 3], ny = n[i * 3 + 1], nz = n[i * 3 + 2], lift = Math.max(0, own);
        p[i * 3] += nx * lift;
        p[i * 3 + 1] += ny * lift;
        p[i * 3 + 2] += nz * lift;
        const x2 = nx - right.x * alongRight - up.x * alongUp, y2 = ny - right.y * alongRight - up.y * alongUp, z2 = nz - right.z * alongRight - up.z * alongUp, length = Math.hypot(x2, y2, z2) || 1;
        n[i * 3] = x2 / length;
        n[i * 3 + 1] = y2 / length;
        n[i * 3 + 2] = z2 / length;
    }
    return {
        count, places: new Float32Array(p), normals: new Float32Array(n), shares: new Float32Array(s), pieces: new Uint8Array(owner), indices: new Uint16Array(corners),
    };
}
/** World units of the longest flap: a longer one would look like a board. */
const LONGEST_FLAP = 40;
/** Straight pieces between the bends of a plate that hangs on by one edge. */
const FOLDS = 3;
interface Way {
    x: number;
    y: number;
    z: number;
}
/** One side of single plates. */
class Sheets {
    private readonly places: number[] = [];
    private readonly normals: number[] = [];
    private readonly shares: number[] = [];
    private readonly corners: number[] = [];
    constructor(private readonly piece: number, private readonly pivot: Readonly<Way>) { }
    add(ring: readonly Way[], shares: readonly (readonly [number, number])[], { x: nx, y: ny, z: nz }: Way, isTurned: boolean): void {
        const first = this.places.length / 3;
        ring.forEach(({ x, y, z }, i) => {
            this.places.push(x - this.pivot.x, y - this.pivot.y, z - this.pivot.z);
            this.normals.push(nx, ny, nz);
            this.shares.push(...shares[i]);
        });
        for (let i = 2; i < ring.length; i++) {
            this.corners.push(first, first + (isTurned ? i : i - 1), first + (isTurned ? i - 1 : i));
        }
    }
    finish(): Patch {
        const count = this.places.length / 3;
        return {
            count, places: new Float32Array(this.places), normals: new Float32Array(this.normals), shares: new Float32Array(this.shares),
            pieces: new Uint8Array(count).fill(this.piece), indices: new Uint16Array(this.corners),
        };
    }
}
/** Torn metal: the side that has its paint, and the bare one that was inside. */
export interface Scraps {
    readonly outside: Patch;
    readonly inside: Patch;
}
/**
 * Torn metal that stands out of a surface. Its picture runs from what is still fixed (left) to the free end (right).
 * @param pivot Of the part that carries the mark
 * @param covers Whether there is a surface at a place of the picture, both from -1 to 1: nothing stands out where nothing is
 */
export function tear(spot: ModelSpot, { right, up, halfWidth, halfHeight }: PictureFrame, { petals, flap }: Relief, pivot: Readonly<Way>, seed: number, covers: (across: number, up: number) => boolean): Scraps | undefined {
    if (!petals && !flap) {
        return undefined;
    }
    const random = new VfxRandom(seed * 13 + 5), outside = new Sheets(spot.piece, pivot), inside = new Sheets(spot.piece, pivot);
    /** @param ring Corners of a plate that lay flat on the surface once, counter-clockwise as seen from outside or not */
    const add = (ring: readonly Way[], shares: readonly (readonly [number, number])[], isTurned = false) => {
        const [a, b, c] = ring, ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, length = (Math.hypot(nx, ny, nz) || 1) * (isTurned ? -1 : 1);
        outside.add(ring, shares, { x: nx / length, y: ny / length, z: nz / length }, isTurned);
        inside.add(ring, shares, { x: -nx / length, y: -ny / length, z: -nz / length }, !isTurned);
    };
    /** World units to the right, up and out of the surface. */
    const at = (across: number, along: number, out: number): Way => ({
        x: spot.x + right.x * across + up.x * along + spot.nx * out, y: spot.y + right.y * across + up.y * along + spot.ny * out, z: spot.z + right.z * across + up.z * along + spot.nz * out,
    });
    if (petals) {
        const { count: [least, most], long, radius, up: middle } = petals, count = random.int(least, most), first = random.next() * Math.PI * 2, size = Math.sqrt(halfWidth / 32);
        for (let i = 0; i < count; i++) {
            const angle = first + (i + random.spread(0.25)) / count * Math.PI * 2, wide = Math.PI / count * random.range(0.6, 0.95), reachX = radius * halfWidth, reachY = radius * halfHeight;
            if (!covers(Math.cos(angle) * radius * 1.12, middle + Math.sin(angle) * radius * 1.12)) {
                continue;
            }
            const length = long * size * random.range(0.6, 1.25), bend = random.range(0.6, 1.25), curl = bend + random.range(0.2, 0.7);
            const rim = (turn: number, out: number, rise: number) => at(Math.cos(turn) * (reachX + out), middle * halfHeight + Math.sin(turn) * (reachY + out), rise);
            const out = Math.cos(bend) * length * 0.55, rise = 1.2 + Math.sin(bend) * length * 0.55, tipOut = out + Math.cos(curl) * length * 0.45, tipRise = rise + Math.sin(curl) * length * 0.45;
            // Bent back they show what was inside.
            add([rim(angle - wide, 0, 0.6), rim(angle + wide, 0, 0.6), rim(angle + wide * 0.55, out, rise), rim(angle - wide * 0.55, out, rise)], [[0, 0], [0, 1], [0.55, 0.8], [0.55, 0.2]]);
            add([rim(angle - wide * 0.55, out, rise), rim(angle + wide * 0.55, out, rise), rim(angle + random.spread(wide * 0.4), tipOut, tipRise)], [[0.55, 0.2], [0.55, 0.8], [1, 0.5]]);
        }
    }
    if (flap) {
        // It hangs from its upper edge or stands off at its side, bent in two places.
        const isHanging = random.chance(0.6), side = random.sign(), half = (isHanging ? halfWidth : halfHeight) * 0.78, long = Math.min(LONGEST_FLAP, (isHanging ? halfHeight : halfWidth) * random.range(0.5, 0.9));
        const edge = (isHanging ? halfHeight : halfWidth) * 0.72, skew = random.spread(0.3), first = random.range(-1, -0.45), last = random.range(0.35, 0.95);
        const put = (beside: number, down: number, out: number) => isHanging ? at(beside * half + down * skew, edge - down, out) : at(side * (edge - down), beside * half + down * skew, out);
        // Each of its strips ends somewhere else, so that its lower edge is torn.
        const strips = 3, ends = Array.from({ length: strips + 1 }, () => random.range(0.55, 1)), curl = random.range(0.2, 0.55), start = random.range(0.2, 0.55), isTurned = isHanging ? false : side > 0;
        const line = (beside: number, end: number) => {
            const points: Way[] = [];
            let bend = start + random.spread(0.08), down = 0, out = 0.8;
            for (let i = 0; i <= FOLDS; i++) {
                points.push(put(beside, down, out));
                down += Math.cos(bend) * long * end / FOLDS;
                out += Math.sin(bend) * long * end / FOLDS;
                bend += curl;
            }
            return points;
        };
        const isHeld = [0.2, 0.5, 0.8].every((share) => {
            const beside = (first + (last - first) * share) * 0.78;
            return isHanging ? covers(beside, 0.78) : covers(side * 0.78, beside);
        });
        const lines = ends.map((end, i) => line(first + (last - first) * i / strips + (i && i < strips ? random.spread(0.08) : 0), end));
        for (let i = 0; isHeld && i < strips; i++) {
            for (let k = 0; k < FOLDS; k++) {
                add([lines[i + 1][k], lines[i][k], lines[i][k + 1], lines[i + 1][k + 1]], [[k / FOLDS, (i + 1) / strips], [k / FOLDS, i / strips], [(k + 1) / FOLDS, i / strips], [(k + 1) / FOLDS, (i + 1) / strips]], isTurned);
            }
        }
    }
    return { outside: outside.finish(), inside: inside.finish() };
}
