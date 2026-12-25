import type { Furrow } from "../../core/Terrain";
import type { VfxRandom } from "../../core/VfxRandom";
import type { TerrainGrid } from "../TerrainGrid";
import { Bed, type TerrainPage } from "../TerrainPage";
import { hollowNoise } from "../terrainNoise";
import { findFoothold } from "./foothold";
import { createLie } from "./lie";
import { createOutline, createRays } from "./outline";
import { layerAt, LEAST_GRIT, MATERIALS, MAX_DEPTH } from "./strata";
export const MAX_RIM = 38;
/** Even hit after hit a shell gets no deeper than this many times its radius. */
const DEEPEST_PER_RADIUS = 1.4;
/** Most a single hit takes away in one place, compared with its depth. Ridges need several. */
const BITE = 1.5;
/** Share of the depth that is thrown up at the edge, and that falls back into the hole. */
const RIM = 0.45;
const FALLBACK = 0.13;
/** How round the hole is. What cannot stand runs down to a point. */
const BOWL = 2.2;
const CONE = 1.35;
const LOOSE = 0.75;
/** Share of the hole that soaked ground does not keep, and of its rim, which runs back. */
const MUDDY_HOLE = 0.25;
const MUDDY_RIM = 0.45;
/** How fast the thrown earth gets less with the distance. */
const THINNING = 4.4;
/** Radii that lumps of earth and streaks of dirt fly, and up to which everything is covered. */
const LUMPS = 2.1;
const STREAKS = 2.6;
/** `stir` from which on the painters let splinters glow, see `embers`. */
const COLD = 0.25;
const COVERED = 1.1;
const BLANKET = 0.7;
/** Height of the dirt in the streaks. */
const CRUMBS = 0.9;
/** Below this level the thrown earth falls back into the pit instead of building a rim. */
const EDGE = 14;
/** Grass comes back through thinner heaps. */
const LASTING = 4.5;
const THIN_SOIL = 0.74;
/** What the years leave of an old crater: its height, its soot, and the bare earth where grass comes back first. */
const SLUMPED = 0.72;
const WASHED = 0.25;
const OVERGROWN = 0.1;
/** Cuts the hole of an explosion into the ground and lays down what it throws out. */
export class Digging {
    constructor(private grid: TerrainGrid, private random: VfxRandom) { }
    /** @param furrow Direction of the shot and how flat it came in. No two holes are the same, even without it */
    dig(x: number, z: number, radius: number, depth: number, furrow?: Furrow): void {
        const { random } = this;
        const outline = createOutline(random, random.range(0.14, 0.3));
        const rays = createRays(random, random.range(0.45, 0.8));
        const lie = createLie(random, furrow);
        depth *= random.range(0.88, 1.14) * lie.shallow;
        const start = this.getFloor(x, z, radius * 0.3);
        const limit = Math.min(MAX_DEPTH, DEEPEST_PER_RADIUS * radius);
        const reach = depth * Math.pow(Math.max(0, 1 + start / limit), 0.8);
        // What lies on the rim was at the bottom before.
        const origin = Math.min(1, Math.max(LEAST_GRIT, (reach * 0.5 - Math.min(0, start)) / MAX_DEPTH));
        // Most of the dirt lies ahead of a furrow, so that is where the middle of the changed ground is.
        const reachOfDirt = radius * (STREAKS + 0.3) * lie.reach;
        const midX = x + lie.dx * radius * lie.ahead, midZ = z + lie.dz * radius * lie.ahead;
        const foothold = findFoothold(this.grid, midX, midZ, reachOfDirt, this.grid.heightAt(x, z));
        this.grid.stamp(midX, midZ, reachOfDirt, (page, i, cx, cz) => {
            if ((cx - midX) ** 2 + (cz - midZ) ** 2 > reachOfDirt * reachOfDirt) {
                return;
            }
            const lowest = foothold?.(cx, cz) ?? -limit;
            if (!lowest || page.bed[i] >= Bed.Drain) {
                return;
            }
            const wayX = (cx - x) / radius, wayZ = (cz - z) / radius, way = Math.sqrt(wayX * wayX + wayZ * wayZ);
            const angle = Math.atan2(wayZ, wayX);
            const r = lie.measure(way / outline(angle), angle);
            if (r > STREAKS) {
                return;
            }
            const thick = lie.weight(angle);
            const mud = this.grid.mudOf(page, i);
            const material = MATERIALS[layerAt(this.grid.kindAt(cx, cz), -page.firm[i])], gives = material.gives * (1 - MUDDY_HOLE * mud);
            if (r < 1) {
                const bowl = (1 - Math.pow(r, material.stands < LOOSE ? CONE : BOWL)) * lie.slant(wayX, wayZ);
                const lumpy = 0.82 + 0.36 * hollowNoise(cx * 5, cz * 5);
                const bottom = Math.max(-limit * Math.min(1, lumpy), start - reach * gives * lumpy * bowl, lowest);
                this.cut(page, i, bottom, BITE * depth * gives * bowl, FALLBACK * depth * (1 - r));
            }
            // It flies in rays, not the same way in all directions.
            const ray = rays(angle);
            const beyond = Math.max(0, r - COVERED), out = beyond / (STREAKS - COVERED);
            // The further it flies, the more it falls in single clods.
            const clumps = 1 + (1.7 * hollowNoise(cx * 11 + origin * 700, cz * 11) - 0.9) * Math.min(1, out * 2.2);
            const thrown = Math.max(1 - beyond / BLANKET, ray * ray * 0.8 * (1 - out)) * clumps * Math.min(1, 0.45 + 0.55 * thick) + (r < 1.15 ? 0 : random.spread(0.16));
            if (r > 0.9) {
                const flight = r < 1.05 ? (r - 0.9) / 0.15 : ray * Math.max(0, Math.pow(1.05 / r, THINNING) - Math.pow(1.05 / LUMPS, THINNING));
                const lump = hollowNoise(cx * 6 + origin * 900, cz * 6), apart = Math.min(1, Math.max(0, r - 1.05) * 2.2);
                const clods = (0.4 + 1.2 * lump) * (1 - apart) + apart * Math.min(1, Math.max(0, lump - 0.4) * 5) * 1.7;
                this.heap(page, i, RIM * (1 - MUDDY_RIM * mud) * depth * gives * flight * clods * thick + Math.max(0, thrown - 0.2) * CRUMBS, origin);
            }
            this.stain(page, i, r, Math.min(1, Math.max(0, thrown)), rays(angle + 2), mud);
        });
    }
    /** Leaves the earth as loose and damp as it is, but no splinters glow in it. */
    cool(x: number, z: number, radius: number): void {
        this.grid.stamp(x, z, radius * (STREAKS + 0.3), (page, i) => {
            page.stir[i] = Math.min(page.stir[i], COLD);
        });
    }
    /** Lets a fresh crater look like one of a war long ago. */
    age(x: number, z: number, radius: number): void {
        this.grid.stamp(x, z, radius * (STREAKS + 0.3), (page, i, cx, cz) => {
            page.stir[i] = page.damp[i] = 0;
            page.relief[i] *= SLUMPED;
            page.firm[i] *= SLUMPED;
            page.soot[i] *= WASHED;
            page.soil[i] *= Math.min(1, OVERGROWN + hollowNoise(cx * 3, cz * 3));
        });
    }
    /** Mean level around the place of the hit. */
    private getFloor(x: number, z: number, reach: number): number {
        const level = (dx: number, dz: number) => this.grid.dugAt(x + dx, z + dz);
        return (level(0, 0) + level(reach, 0) + level(-reach, 0) + level(0, reach) + level(0, -reach)) / 5;
    }
    private cut(page: TerrainPage, i: number, bottom: number, bite: number, fallback: number): void {
        const old = page.relief[i];
        const level = old - Math.max(0, Math.min(bite, old - bottom));
        page.relief[i] = level;
        page.firm[i] = Math.min(page.firm[i], level - fallback);
        page.grit[i] = Math.min(1, Math.max(LEAST_GRIT, -level / MAX_DEPTH));
        page.dug = true;
        page.stir[i] = page.damp[i] = 1;
    }
    private heap(page: TerrainPage, i: number, amount: number, origin: number): void {
        const old = page.relief[i];
        const lies = amount * Math.max(0, Math.min(1, 1 + old / EDGE)) * Math.max(0, 1 - Math.max(0, old) / MAX_RIM);
        const loose = Math.max(0, old - page.firm[i]);
        page.relief[i] = Math.min(MAX_RIM, old + lies);
        if (page.relief[i] > LASTING) {
            page.soil[i] = 1;
        }
        page.grit[i] = (page.grit[i] * loose + origin * lies) / Math.max(0.01, loose + lies);
        page.damp[i] = Math.max(page.damp[i], Math.min(1, lies / 4));
    }
    /** Bare earth, soot and streaks that point outwards; liquids are thrown away. */
    private stain(page: TerrainPage, i: number, r: number, thrown: number, flame: number, mud: number): void {
        page.soil[i] = Math.max(page.soil[i], Math.min(r < 1.05 ? 1 : THIN_SOIL, thrown));
        page.mire[i] = Math.max(page.mire[i], thrown * mud);
        page.crust[i] *= 1 - thrown;
        page.packed[i] *= 1 - thrown;
        page.cover[i] = Math.min(page.cover[i], Math.max(0, 1 - thrown * 1.3));
        const heat = r < 0.6 ? 0.55 - r * 0.6 : (flame - 0.75) * (1.6 - r) * 0.8;
        page.soot[i] = Math.max(page.soot[i] * (r < 1 ? 0.4 : 1), Math.min(1, heat * this.random.range(0.8, 1.2)));
        if (r < 1.15) {
            page.fill[i] = 0;
            const left = r < 0.9 ? 0.2 : 0.6;
            for (const field of [page.blood, page.oil, page.stain, page.redSnow, page.buried]) {
                field[i] *= left;
            }
            // Some of the water falls back, the rest has to run in again.
            page.water[i] *= r < 0.9 ? 0.45 : 0.8;
        }
    }
}
