import type { Site } from "@/engine/view3d/things/site/Site";
import type { GroundObject } from "../core/GroundModel";
import type { ModelPlaces } from "../core/ModelPlaces";
import type { TerrainGrid } from "./TerrainGrid";
/** So many frames may pass until the 3D view opens a building site. */
const PATIENCE = 3;
/** Numbers that differ by less look the same. */
const SAME = 0.002;
const TILE = 256;
/** World units around the middle of a tile in which the diggers tear out the grass, and the share of the digging after which they go on with it. */
const TORN = 240;
const TEARING = 0.2;
/** Where a fire has left more than this, 0 to 1, it stays: no outline shows on black earth when the building is gone one day. */
const BLACK = 0.35;
interface Tile {
    rx: number;
    ry: number;
}
/** A tile below a building. */
interface Lot extends Tile {
    /** Share of its grass that has been torn out. */
    torn: number;
}
/** A tile below a building or next to it. */
interface Spot extends Tile {
    /** The tile below the building that is nearest: it changes together with it. */
    near: Tile;
    /** What it will be like. */
    goal: Float32Array;
    /** Share of the way there. */
    done: number;
}
interface Job {
    tiles: Lot[];
    spots?: Spot[];
    age: number;
}
/** Smooths the ground for new buildings: at once in the classic view, and as far as the earth is dug up on a building site of the 3D view. */
export class Levelling {
    private readonly jobs = new Map<GroundObject, Job>();
    constructor(private readonly grid: TerrainGrid, private readonly models: ModelPlaces) { }
    add(rx: number, ry: number, building: GroundObject): void {
        if (!this.models.isShown) {
            this.grid.level(rx, ry);
            return;
        }
        const job = this.jobs.get(building) ?? { tiles: [], age: 0 };
        job.tiles.push({ rx, ry, torn: 0 });
        this.jobs.set(building, job);
    }
    update(): void {
        for (const [building, job] of this.jobs) {
            const site = this.models.findSite(building);
            if (!this.work(job, site ?? (job.age++ < PATIENCE ? 0 : 1))) {
                job.tiles.forEach(({ rx, ry }) => this.grid.level(rx, ry));
                this.jobs.delete(building);
            }
        }
    }
    /** @param dug The site, or the share that is dug everywhere @returns Is there more to do? */
    private work(job: Job, dug: Site | number): boolean {
        const { grid } = this, shareAt = ({ rx, ry }: Tile): number => (typeof dug === "number" ? dug : dug.dugAt(rx, ry));
        if (typeof dug !== "number") {
            job.tiles.forEach((tile) => this.tear(tile, shareAt(tile)));
        }
        if (job.tiles.every((tile) => shareAt(tile) >= 1)) {
            return false;
        }
        if (job.spots || job.tiles.some((tile) => shareAt(tile) > 0)) {
            job.spots ??= this.foresee(job.tiles);
            for (const spot of job.spots) {
                const share = shareAt(spot.near), { rx, ry, goal, done } = spot;
                if (share > done) {
                    grid.blendTile(rx, ry, goal, (share - done) / (1 - done));
                    spot.done = share;
                }
            }
        }
        return true;
    }
    /** Where the earth is opened no blade is left, long before the workers have trodden it down. */
    private tear(tile: Lot, share: number): void {
        const { grid } = this, x = (tile.rx + 0.5) * TILE, z = (tile.ry + 0.5) * TILE;
        if (share > tile.torn && (share >= 1 || share >= tile.torn + TEARING) && grid.turf.ashAt(x, z) < BLACK) {
            tile.torn = share;
            grid.killTurf(x, z, TORN, share);
        }
    }
    /** Looks what the ground will be like, and leaves it as it is. */
    private foresee(tiles: Tile[]): Spot[] {
        const { grid } = this, around = new Map<string, Spot>(), before = new Map<Spot, Float32Array>();
        for (let ring = 0; ring <= 1; ring++) {
            for (const near of tiles) {
                for (let rx = near.rx - ring; rx <= near.rx + ring; rx++) {
                    for (let ry = near.ry - ring; ry <= near.ry + ring; ry++) {
                        const values = around.has(`${rx},${ry}`) ? undefined : grid.readTile(rx, ry);
                        if (values) {
                            const spot = { rx, ry, near, goal: values, done: 0 };
                            around.set(`${rx},${ry}`, spot);
                            before.set(spot, values);
                        }
                    }
                }
            }
        }
        if (!before.size) {
            // Nothing has happened here yet.
            return [];
        }
        tiles.forEach(({ rx, ry }) => grid.level(rx, ry));
        for (const [spot, values] of before) {
            spot.goal = grid.readTile(spot.rx, spot.ry) ?? values;
            grid.blendTile(spot.rx, spot.ry, values, 1);
        }
        return [...before].filter(([{ goal }, values]) => goal.some((value, i) => Math.abs(value - values[i]) > SAME)).map(([spot]) => spot);
    }
}
