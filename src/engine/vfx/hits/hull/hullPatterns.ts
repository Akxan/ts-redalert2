import { RAMPS } from "../../core/VfxPalette";
import { VfxRandom } from "../../core/VfxRandom";
import { VOXEL } from "../../wreck/art/WreckArt";
import { MarkKind, type FlatKind, type HitMark } from "../HitState";
import type { Shell } from "./HullModel";
/** One voxel of the hull that a mark paints over. */
export interface Dot {
    /** Number of the voxel in its shell. */
    readonly voxel: number;
    /** 0xRRGGBB */
    readonly color: number;
    /** 0 in the middle of the mark, 1 where it stops glowing. */
    readonly reach: number;
}
const { ink, steel, smoke, earth, red } = RAMPS;
const NO_GLOW = 9;
/** Voxels from one uneven spot to the next. */
const LUMP = 1.9;
/** Voxels around the middle that a mark of size 1 can reach. */
const RADIUS: Record<FlatKind, number> = {
    [MarkKind.Blood]: 4.5,
    [MarkKind.Graze]: 3.4,
    [MarkKind.Pit]: 2,
    [MarkKind.Scorch]: 7,
    [MarkKind.Arc]: 6,
    [MarkKind.Dent]: 2.6,
    [MarkKind.Crack]: 5,
    [MarkKind.Melt]: 6,
    [MarkKind.Hole]: 4.6,
    [MarkKind.Gap]: 4.2,
};
/** Marks that reach around an edge of the hull. */
const WRAPPED = new Set<MarkKind>([MarkKind.Scorch, MarkKind.Arc, MarkKind.Melt]);
/** A place on the surface in voxels: `u` along the direction of the mark, `v` across, `up` towards the sky. */
interface Spot {
    u: number;
    v: number;
    up: number;
    distance: number;
    /** 0 to 1, the same for neighbours. */
    grain: number;
    paint: number;
}
type Painter = (spot: Spot) => { color: number; reach?: number } | undefined;
/**
 * The voxels that show a mark, and their colours.
 * @param paint Colours of the unit for the numbers of its palette
 */
export function paintMark(shell: Shell, mark: HitMark<FlatKind>, paint: ArrayLike<number>): Dot[] {
    const random = new VfxRandom(mark.seed);
    const paintSpot = createPainter(mark, random);
    const [along, across] = getAxes(mark);
    const grain = createGrain(random);
    const dots: Dot[] = [];
    for (const voxel of shell.collect(mark, RADIUS[mark.kind] * mark.size * VOXEL, WRAPPED.has(mark.kind) ? -0.1 : 0.35)) {
        const x = (shell.positions[voxel * 3] - mark.x) / VOXEL;
        const y = (shell.positions[voxel * 3 + 1] - mark.y) / VOXEL;
        const z = (shell.positions[voxel * 3 + 2] - mark.z) / VOXEL;
        const u = x * along[0] + y * along[1] + z * along[2];
        const v = x * across[0] + y * across[1] + z * across[2];
        const spot = paintSpot({
            u, v, up: y, distance: Math.sqrt(x * x + y * y + z * z), grain: grain(u, v), paint: paint[shell.colors[voxel]],
        });
        if (spot) {
            dots.push({ voxel, color: spot.color, reach: spot.reach ?? NO_GLOW });
        }
    }
    return dots;
}
function createPainter({ kind, size }: HitMark<FlatKind>, random: VfxRandom): Painter {
    switch (kind) {
        case MarkKind.Blood:
            return ({ distance, grain }) => {
                const edge = distance / (3.6 * size) + (grain - 0.5) * 1.5;
                return edge < 0.45 ? { color: red[2] } : edge < 0.85 ? { color: red[1] } : undefined;
            };
        case MarkKind.Graze: {
            const length = random.range(1.2, 3.2) * size;
            return ({ u, v }) => u < -0.8 || u > length ? undefined
                : Math.abs(v) < 0.55 ? { color: u < 0.6 ? steel[4] : steel[2], reach: 0.3 + u / 4 }
                    : v >= 0.55 && v < 1.3 && u > 0 ? { color: ink[4] } : undefined;
        }
        case MarkKind.Pit:
            return ({ distance, up, paint }) => distance < 0.8 * size ? { color: ink[1], reach: 0 }
                : distance > 1.9 * size ? undefined : { color: up > 0.2 ? scale(paint, 0.45) : steel[3], reach: 0.7 };
        case MarkKind.Dent:
            return ({ distance, up, paint, grain }) => distance < 1.5 * size ? { color: scale(paint, 0.55 + grain * 0.2), reach: 0.6 }
                : distance > 2.5 * size ? undefined : { color: up > 0.3 ? scale(paint, 0.42) : lighten(paint, 0.35) };
        case MarkKind.Hole:
            return ({ distance, up, grain, paint }) => {
                const edge = distance / size + (grain - 0.5) * 1.1;
                return edge < 1.3 ? { color: ink[0], reach: edge / 2.2 }
                    // Torn metal, bright where the light falls on it.
                    : edge < 2.1 ? { color: up < 0 ? steel[2] : ink[3], reach: edge / 2.2 }
                        : edge < 3 ? { color: mix(paint, smoke[0], 0.8), reach: 0.95 }
                            : edge < 3.9 ? { color: mix(paint, smoke[1], 0.45) } : undefined;
            };
        case MarkKind.Scorch:
            return ({ distance, grain, paint, up }) => {
                // Flames and soot rise.
                const edge = (distance - up * 0.3) / (6 * size) + (grain - 0.5) * 0.75;
                return edge > 0.92 ? undefined
                    : { color: edge < 0.4 ? mix(paint, smoke[0], 0.88) : mix(paint, smoke[0], edge < 0.68 ? 0.66 : 0.36), reach: 0.45 + edge * 0.7 };
            };
        case MarkKind.Melt:
            return ({ u, v, grain, paint, up }) => {
                const width = Math.abs(v + Math.sin(u * 0.7) * 0.4);
                if (Math.abs(u) > 5.2 * size) {
                    return undefined;
                }
                // It drips where it was hottest.
                const drips = up < 0 && grain > 0.72 && width < 3.2;
                return width < 0.75 || drips ? { color: grain > 0.55 ? ink[2] : ink[4], reach: Math.abs(u) / (7 * size) }
                    : width < 1.7 ? { color: mix(paint, smoke[1], 0.65), reach: 0.75 } : undefined;
            };
        case MarkKind.Arc:
        case MarkKind.Crack: {
            const branches = growBranches(random, size);
            return ({ u, v, paint }) => branches.some((branch) => branch(u, v)) ? { color: mix(paint, smoke[0], 0.8), reach: 0.5 } : undefined;
        }
        case MarkKind.Gap: {
            const length = random.range(2.2, 3.4) * size;
            const width = random.range(1.6, 2.4) * size;
            const rib = random.int(0, 2);
            return ({ u, v, up, grain }) => {
                const edge = Math.max(Math.abs(u) - length, Math.abs(v) - width) + grain * 0.7;
                if (edge > 0.7) {
                    return undefined;
                }
                if (edge > -0.3) {
                    return { color: up > 0 ? steel[3] : ink[1] };
                }
                return { color: Math.abs((Math.round(u) + rib) % 3) === 0 ? steel[0] : grain > 0.6 ? earth[0] : ink[2] };
            };
        }
    }
}
/** Lines that fork while they grow outwards. Each tells whether a place lies on it. */
function growBranches(random: VfxRandom, size: number): ((u: number, v: number) => boolean)[] {
    const lines: [number, number, number, number][] = [];
    const grow = (u: number, v: number, angle: number, left: number): void => {
        if (left <= 0) {
            return;
        }
        const step = random.range(1.2, 2.2);
        const nextU = u + Math.cos(angle) * step;
        const nextV = v + Math.sin(angle) * step;
        lines.push([u, v, nextU, nextV]);
        grow(nextU, nextV, angle + random.spread(0.8), left - 1);
        if (random.chance(0.3)) {
            grow(nextU, nextV, angle + random.sign() * 1.1, left - 2);
        }
    };
    const start = random.next() * Math.PI * 2;
    const count = random.int(2, 4);
    for (let i = 0; i < count; i++) {
        grow(0, 0, start + (i / count) * Math.PI * 2 + random.spread(0.5), Math.round(3 * size));
    }
    return lines.map(([u0, v0, u1, v1]) => (u, v) => {
        const du = u1 - u0;
        const dv = v1 - v0;
        const along = Math.min(1, Math.max(0, ((u - u0) * du + (v - v0) * dv) / (du * du + dv * dv)));
        return Math.hypot(u - u0 - along * du, v - v0 - along * dv) < 0.52;
    });
}
/** Two directions on the surface, at right angles to each other. */
function getAxes({ nx, ny, nz, turn }: HitMark): [readonly number[], readonly number[]] {
    // On top of the hull along its length, on its sides level with the ground.
    const level = Math.hypot(nx, nz);
    const first = level > 0.3 ? [-nz / level, 0, nx / level] : [1, 0, 0];
    const second = [ny * first[2] - nz * first[1], nz * first[0] - nx * first[2], nx * first[1] - ny * first[0]];
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    return [first.map((value, i) => value * cos + second[i] * sin), first.map((value, i) => second[i] * cos - value * sin)];
}
/** Uneven values in lumps of about three voxels. */
function createGrain(random: VfxRandom): (u: number, v: number) => number {
    const table = Float32Array.from({ length: 64 }, () => random.next());
    const at = (x: number, y: number) => table[(x & 7) + (y & 7) * 8];
    return (u, v) => {
        const x = Math.floor(u / LUMP);
        const y = Math.floor(v / LUMP);
        const right = u / LUMP - x;
        const down = v / LUMP - y;
        const upper = at(x, y) + (at(x + 1, y) - at(x, y)) * right;
        const lower = at(x, y + 1) + (at(x + 1, y + 1) - at(x, y + 1)) * right;
        return upper + (lower - upper) * down;
    };
}
function scale(color: number, factor: number): number {
    return mix(0, color, factor);
}
function lighten(color: number, share: number): number {
    return mix(color, 0xffffff, share);
}
export function mix(from: number, to: number, share: number): number {
    let result = 0;
    for (let shift = 16; shift >= 0; shift -= 8) {
        const start = (from >> shift) & 255;
        result |= Math.round(start + (((to >> shift) & 255) - start) * share) << shift;
    }
    return result;
}
