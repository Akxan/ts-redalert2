import { AirKind, TRAIL_SIZE, type AirSource } from "./AirSource";
import { getFrontEnd, getFrontStart } from "./front";
import { getHotTop, getJetWidth, getTrailReach } from "./streams";
/** World units per cell, and cells per side. The map repeats itself, so it has no edge. */
const CELL = 512;
const CELLS = 64;
const HALF_DIAGONAL = CELL * Math.SQRT1_2;
/** A nuclear front lies in 1700 cells, everything else in less than 50. */
const MOST_LINKS = 16384;
const NONE = -1;
/**
 * Tells for every neighbourhood which sources reach it, so that thousands of things can ask without looking at all of them. Made anew
 * in every frame in which there are sources.
 */
export class SourceMap {
    /** First link of a cell, valid if its stamp is that of this frame. */
    private readonly heads = new Int16Array(CELLS * CELLS);
    private readonly stamps = new Uint32Array(CELLS * CELLS);
    private readonly nexts = new Int16Array(MOST_LINKS);
    private readonly owners = new Int16Array(MOST_LINKS);
    private links = 0;
    private stamp = 1;
    /** Forgets everything. */
    begin(): void {
        this.links = 0;
        this.stamp = (this.stamp + 1) >>> 0 || 1;
    }
    /** @param index Place of the source in the list of its owner, @param windX Bends the column above a fire */
    add(source: AirSource, index: number, windX: number, windZ: number): void {
        const { x, z, reach } = source;
        switch (source.kind) {
            case AirKind.Wash:
                this.cover(index, x, z, x + source.lagX, z + source.lagZ, reach, reach);
                break;
            case AirKind.Blast:
                this.ring(index, x, z, getFrontStart(source), Math.min(reach, getFrontEnd(source)));
                break;
            case AirKind.Jet:
                this.cover(index, x, z, x + source.dirX * reach, z + source.dirZ * reach, 2.2 * source.radius, getJetWidth(source.radius, reach));
                break;
            case AirKind.Wake: {
                const { trail, count } = source, wide = getTrailReach(source);
                for (let i = 0; trail && i < count - 1; i++) {
                    const from = i * TRAIL_SIZE, to = from + TRAIL_SIZE;
                    this.cover(index, trail[from], trail[from + 2], trail[to], trail[to + 2], wide, wide);
                }
                break;
            }
            case AirKind.Heat: {
                const slow = (getHotTop(source) / Math.max(80, 0.7 * source.speed)) * 0.7;
                this.cover(index, x, z, x + windX * slow, z + windZ * slow, reach, reach);
                break;
            }
            default:
                this.cover(index, x, z, x, z, reach, reach);
        }
    }
    /** Only says that something is there, for what is asked in another way. */
    mark(x: number, z: number, reach: number): void {
        this.cover(NONE, x, z, x, z, reach, reach);
    }
    isEmpty(x: number, z: number): boolean {
        return this.stamps[cellOf(x, z)] !== this.stamp;
    }
    /** The first link of the place, below 0 if nothing reaches it. */
    first(x: number, z: number): number {
        const cell = cellOf(x, z);
        return this.stamps[cell] === this.stamp ? this.heads[cell] : NONE;
    }
    next(link: number): number {
        return this.nexts[link];
    }
    owner(link: number): number {
        return this.owners[link];
    }
    /** All cells that touch a way with a width that grows evenly. */
    private cover(index: number, fromX: number, fromZ: number, toX: number, toZ: number, near: number, far: number): void {
        const most = Math.max(near, far), wayX = toX - fromX, wayZ = toZ - fromZ, length = wayX * wayX + wayZ * wayZ;
        const left = Math.floor((Math.min(fromX, toX) - most) / CELL), right = Math.min(left + CELLS - 1, Math.floor((Math.max(fromX, toX) + most) / CELL));
        const top = Math.floor((Math.min(fromZ, toZ) - most) / CELL), bottom = Math.min(top + CELLS - 1, Math.floor((Math.max(fromZ, toZ) + most) / CELL));
        for (let row = top; row <= bottom; row++) {
            for (let column = left; column <= right; column++) {
                const x = (column + 0.5) * CELL, z = (row + 0.5) * CELL;
                const share = length > 0 ? Math.min(1, Math.max(0, ((x - fromX) * wayX + (z - fromZ) * wayZ) / length)) : 0;
                const dx = x - fromX - wayX * share, dz = z - fromZ - wayZ * share, wide = near + (far - near) * share + HALF_DIAGONAL;
                if (dx * dx + dz * dz <= wide * wide) {
                    this.link(index, column, row);
                }
            }
        }
    }
    private ring(index: number, middleX: number, middleZ: number, inner: number, outer: number): void {
        const left = Math.floor((middleX - outer) / CELL), right = Math.min(left + CELLS - 1, Math.floor((middleX + outer) / CELL));
        const top = Math.floor((middleZ - outer) / CELL), bottom = Math.min(top + CELLS - 1, Math.floor((middleZ + outer) / CELL));
        const most = (outer + HALF_DIAGONAL) ** 2, least = Math.max(0, inner - HALF_DIAGONAL) ** 2;
        for (let row = top; row <= bottom; row++) {
            for (let column = left; column <= right; column++) {
                const dx = (column + 0.5) * CELL - middleX, dz = (row + 0.5) * CELL - middleZ, far = dx * dx + dz * dz;
                if (far <= most && far >= least) {
                    this.link(index, column, row);
                }
            }
        }
    }
    private link(index: number, column: number, row: number): void {
        const { heads, stamps, nexts, owners, stamp } = this, cell = (row & (CELLS - 1)) * CELLS + (column & (CELLS - 1));
        if (stamps[cell] !== stamp) {
            stamps[cell] = stamp;
            heads[cell] = NONE;
        }
        // The pieces of a trail may lie in the same cell one after the other.
        if (index < 0 || this.links >= MOST_LINKS || (heads[cell] >= 0 && owners[heads[cell]] === index)) {
            return;
        }
        owners[this.links] = index;
        nexts[this.links] = heads[cell];
        heads[cell] = this.links++;
    }
}
const cellOf = (x: number, z: number): number => (Math.floor(z / CELL) & (CELLS - 1)) * CELLS + (Math.floor(x / CELL) & (CELLS - 1));
