import { PAGE_SIZE } from '../../terrain/TerrainPage';
import { chanceAt } from './roadNoise';
/** The hole of one shell, or of several in the same place. */
export interface Hit {
    x: number;
    z: number;
    radius: number;
    depth: number;
    /** What the ground that has moved since then has left of it, 0..1. */
    share: number;
    /** The last shell alone, and the match second in which it came. */
    lastRadius: number;
    lastDepth: number;
    time: number;
}
/** Shells that come down this close to each other, in radii, dig one hole. How much wider it gets than that of one of them, and how deep. */
const SAME = 0.34, WIDEST = 1.5, DEEPEST = 0.58;
/** Holes that are remembered in a square of four by four cells. */
const MOST = 48;
/** Share of a hole that is still there after the ground has moved below it. A shell that has just struck makes its hole in what comes down. */
const KEPT = 0.68, FRESH_SECONDS = 0.6;
/** Less is not worth remembering. */
const TRACE = 0.18;
/** World units that shells miss each other by on rock, where nobody has seen their marks before it breaks, and what is left of most of them then. */
const SCATTER = 240, SPLINTERED = 0.6;
/** All shells of a match aim at the middle of a cell. On loose ground their holes lie so many world units beside each other. */
const SPREAD = 135;
/** Broken rock holds together less than soil: a shell digs a hole in it that is so much wider, and at least so deep for its radius. */
const WIDER = 1.32, DEEP = 0.4;
/**
 * Every hole that a shell has dug, also those in rock, where none is seen as long as it stands. When the ground moves its
 * picture is made anew, and the holes of the very shells that brought it down have to be in it.
 */
export class ShellBook {
    private readonly pages = new Map<number, Hit[]>();
    /**
     * @param isRock Nothing is dug here now
     * @param isLoose Holes lie close together here
     * @returns The hole that it digs, which is wider in the hole of others
     */
    note(x: number, z: number, radius: number, depth: number, time: number, isRock: boolean, isLoose: boolean): { x: number; z: number; radius: number; depth: number } {
        if (isLoose || isRock) {
            radius *= WIDER;
            depth = Math.max(depth, DEEP * radius);
        }
        const spread = isRock ? SCATTER : isLoose ? SPREAD : 0;
        if (spread) {
            const count = this.near(x, z, SCATTER).length, tick = Math.round(time * 15), turn = 6.28 * chanceAt(Math.round(x), Math.round(z), count * 2 + tick);
            const way = spread * Math.sqrt(chanceAt(Math.round(z), Math.round(x), count * 3 + tick));
            x += way * Math.cos(turn);
            z += way * Math.sin(turn);
        }
        const wide = isLoose ? this.widen(x, z, radius) : radius, share = isRock ? SPLINTERED : 1;
        const known = this.near(x, z, 0).find((hit) => hit.share === share && Math.hypot(hit.x - x, hit.z - z) < SAME * Math.max(hit.radius, radius));
        if (known) {
            known.x += (x - known.x) * 0.3;
            known.z += (z - known.z) * 0.3;
            known.radius = Math.max(known.radius, Math.min(WIDEST * Math.max(radius, known.radius / WIDEST), Math.cbrt(known.radius ** 3 + radius ** 3)));
            known.depth = Math.min(DEEPEST * known.radius, Math.hypot(known.depth, depth));
            known.lastRadius = radius;
            known.lastDepth = depth;
            known.time = time;
        }
        else {
            this.add({ x, z, radius, depth, share, lastRadius: radius, lastDepth: depth, time });
        }
        return { x, z, radius: wide, depth };
    }
    /** The ground of some cells has moved. It has filled up a part of the holes in them, but the shells that moved it have made new ones. */
    bury(isMoved: (x: number, z: number) => boolean, time: number): void {
        const fresh: Hit[] = [];
        for (const [key, hits] of this.pages) {
            for (const hit of hits) {
                if (isMoved(hit.x, hit.z)) {
                    if (time - hit.time <= FRESH_SECONDS) {
                        fresh.push({ ...hit, radius: hit.lastRadius, depth: hit.lastDepth, share: 1 });
                    }
                    // Of a hole that was the work of one shell nothing is left beside the new one.
                    hit.share *= time - hit.time <= FRESH_SECONDS && hit.radius === hit.lastRadius ? 0 : KEPT;
                    hit.time = -Infinity;
                }
            }
            this.pages.set(key, hits.filter(({ share }) => share > TRACE));
        }
        fresh.forEach((hit) => this.add(hit));
    }
    /** Holes that reach a place, or come so close to it. */
    near(x: number, z: number, reach: number): Hit[] {
        const found: Hit[] = [];
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (const hit of this.pages.get(keyOf(x + dx * PAGE_SIZE, z + dz * PAGE_SIZE)) ?? []) {
                    if (Math.hypot(hit.x - x, hit.z - z) < reach + hit.radius) {
                        found.push(hit);
                    }
                }
            }
        }
        return found;
    }
    private widen(x: number, z: number, radius: number): number {
        const known = this.near(x, z, 0).find((hit) => hit.share > 0.5 && Math.hypot(hit.x - x, hit.z - z) < 0.7 * hit.radius);
        return known ? Math.min(WIDEST * radius, Math.max(radius, Math.cbrt(known.radius ** 3 + radius ** 3))) : radius;
    }
    private add(hit: Hit): void {
        const key = keyOf(hit.x, hit.z), hits = this.pages.get(key) ?? [];
        this.pages.set(key, hits);
        hits.push(hit);
        if (hits.length > MOST) {
            hits.splice(hits.reduce((least, { share, radius }, i) => (share * radius < hits[least].share * hits[least].radius ? i : least), 0), 1);
        }
    }
}
const keyOf = (x: number, z: number): number => Math.floor(x / PAGE_SIZE) + Math.floor(z / PAGE_SIZE) * 4096;
