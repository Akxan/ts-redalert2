import { TheaterType } from "@/engine/TheaterType";
import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { GroundLook, type TileArt } from "../terrain/GroundLook";
/** Samples along one side of a tile that is partly water. */
export const SHORE_CELLS = 16;
const TILE = 256;
/** Places that are tried in the search for water. */
const RINGS = 3;
const DIRECTIONS = 10;
/** What becomes of things that reach the end of the water. */
export enum Bank {
    /** Sand or flat ground: the waves leave them there. */
    Flat = 0,
    /** Cliffs, walls, bridges: they are held up. */
    Steep = 1
}
/** Where exactly the open water ends. The map only knows whole tiles, their pictures know the rest. */
export class Coastline {
    private look: GroundLook;
    constructor(private ctx: VfxContext) {
        this.look = new GroundLook(ctx.ground, ctx.source.map.tiles, ctx.source.theater === TheaterType.Snow);
    }
    setArt(art: TileArt): void {
        this.look.setArt(art);
    }
    isWater(x: number, z: number): boolean {
        return this.look.surfaceAt(x, z, this.ctx.ground.mapY(x, z)) === Surface.Water;
    }
    /** The next open water around a place on the bank, if there is any within `reach`. */
    findWater(x: number, z: number, reach: number, target: { x: number; z: number }): boolean {
        for (let ring = 1; ring <= RINGS; ring++) {
            for (let i = 0; i < DIRECTIONS; i++) {
                const angle = ((i + ring / 2) / DIRECTIONS) * Math.PI * 2;
                target.x = x + (Math.cos(angle) * reach * ring) / RINGS;
                target.z = z + (Math.sin(angle) * reach * ring) / RINGS;
                if (this.isWater(target.x, target.z)) {
                    return true;
                }
            }
        }
        return false;
    }
    /** What kind of ground lies at a place that is not water. */
    bankAt(x: number, z: number): Bank {
        const { ground } = this.ctx;
        const surface = ground.surfaceAt(x, z);
        return ground.indexAt(x, z) < 0 || ground.hasRoof(x, z) || surface === Surface.Rock || surface === Surface.Hard ? Bank.Steep : Bank.Flat;
    }
    /** Whether a tile is water, partly water (1 per wet sample in `cells`), or dry. */
    readTile(index: number, cells: Uint8Array): "water" | "shore" | "dry" {
        const { ground } = this.ctx;
        const surface = ground.surfaceOf(index);
        if (surface === Surface.Water) {
            return "water";
        }
        const left = (index % ground.width) * TILE;
        const top = Math.floor(index / ground.width) * TILE;
        if (surface === Surface.Hard || !this.look.isShore(left, top)) {
            return "dry";
        }
        let wet = 0;
        for (let i = 0; i < SHORE_CELLS * SHORE_CELLS; i++) {
            const x = left + (((i % SHORE_CELLS) + 0.5) * TILE) / SHORE_CELLS;
            const z = top + ((Math.floor(i / SHORE_CELLS) + 0.5) * TILE) / SHORE_CELLS;
            cells[i] = this.isWater(x, z) ? 1 : 0;
            wet += cells[i];
        }
        return wet === cells.length ? "water" : wet ? "shore" : "dry";
    }
}
