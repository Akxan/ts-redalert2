import type { BreachTrait } from '@/game/breach/BreachTrait';
import type { Cut } from '@/game/breach/Cut';
import { Loose, type PlannedCell } from '@/game/breach/GroundPlan';
import { CORNERS, SIDES } from '@/game/breach/ramps';
import { Coords } from '@/game/Coords';
import type { GroundModel } from '../../core/GroundModel';
const TILE = Coords.LEPTONS_PER_TILE, LEVEL = Coords.tileHeightToWorld(1);
/** Two cells whose shared corners differ by more than this have a wall between them, or a slope that rises by less is none. */
const WALL = 1.5 * LEVEL, SLOPE = 0.4 * LEVEL;
const UNTOUCHED: ReadonlyMap<number, PlannedCell> = new Map();
/** How loose ground ends at a side of its cell. */
export enum Rim {
    /** The slope runs up to firm ground. */
    Upper = 0,
    /** It runs out on firm ground. */
    Foot = 1,
    /** Firm ground goes on beside it, as high as the loose one. */
    Level = 2,
    /** Rock stands beside it. */
    Wall = 3,
    /** The same wall seen from the high ground: here it has broken off, or shells have shaken it and thrown stones over its edge. */
    Edge = 4
}
/** A side of a cell where the loose ground ends: from a corner of the map one cell along one of its axes. */
export interface Side {
    readonly rim: Rim;
    readonly x: number;
    readonly z: number;
    readonly alongX: number;
    readonly alongZ: number;
    /** Height at both ends. */
    readonly from: number;
    readonly to: number;
}
/** A cell of the map with loose ground. */
export interface LooseCell {
    readonly loose: Loose;
    /** The piece that broke off, nothing where only a boulder has burst. */
    readonly cut?: Cut;
    readonly sides: readonly Side[];
}
const own = [0, 0, 0, 0], other = [0, 0, 0, 0], first: [number, number, number, number] = [0, 0, 0, 0];
/** Where loose ground lies and where it ends. Copied from the match, which is the only one who knows it: so whoever joins later sees the same. */
export class RoadPlan {
    private readonly cells = new Map<number, LooseCell>();
    /** Cells whose boulder has burst. The plan of the match knows nothing of them. */
    private readonly rocks = new Set<number>();
    constructor(private readonly ground: GroundModel, private readonly breach: BreachTrait) { }
    get size(): number {
        return this.cells.size;
    }
    at(index: number): LooseCell | undefined {
        return this.cells.get(index);
    }
    /** What is loose already when somebody begins to watch. @returns Cells whose picture is another one than that of the map */
    readAll(): readonly number[] {
        return [...this.read([...this.plan?.changed ?? UNTOUCHED].filter(([, { loose }]) => loose).map(([index]) => index)), ...this.crush([...this.boulders?.keys() ?? []])];
    }
    /** Looks at cells again that the match has moved, and at their neighbours, whose sides may have changed with them. @returns The same cells */
    read(cells: readonly number[]): readonly number[] {
        const { width } = this.ground, around = new Set<number>();
        for (const index of cells) {
            for (const n of [index, index - 1, index + 1, index - width, index + width]) {
                around.add(n);
            }
        }
        const cuts = new Map(this.breach.cuts.map((cut) => [cut.id, cut]));
        for (const index of around) {
            const cell = this.ground.contains(index) ? this.plan?.changed.get(index) : undefined;
            const loose = cell?.loose || (this.rocks.has(index) ? Loose.Cleared : Loose.None);
            if (loose) {
                this.cells.set(index, { loose, cut: cell && cuts.get(cell.cut), sides: this.findSides(index) });
            }
            else {
                this.cells.delete(index);
            }
        }
        return cells;
    }
    /** Something on these cells has burst. @returns Those where it was a boulder or rocky ground, and not a fence or a box */
    crush(cells: readonly number[]): readonly number[] {
        const rocks = cells.filter((index) => /^$|ROCK/.test(this.boulders?.get(index) ?? ''));
        rocks.forEach((index) => this.rocks.add(index));
        return this.read(rocks);
    }
    /** All sides of loose cells in a square of the map. */
    sidesNear(left: number, top: number, size: number): Side[] {
        const { width, height } = this.ground, sides: Side[] = [];
        for (let ry = Math.max(0, top); ry < Math.min(height, top + size); ry++) {
            for (let rx = Math.max(0, left); rx < Math.min(width, left + size); rx++) {
                const cell = this.cells.get(rx + ry * width);
                if (cell) {
                    sides.push(...cell.sides);
                }
            }
        }
        return sides;
    }
    /** Height of the ground at a place before anything has broken there. */
    firstY(index: number, x: number, z: number): number {
        const { plan } = this;
        if (!plan?.changed.has(index)) {
            return this.ground.levelY(x, z);
        }
        const [near, back, right, front] = plan.readCorners(index, UNTOUCHED, first);
        const fx = x / TILE - Math.floor(x / TILE), fz = z / TILE - Math.floor(z / TILE);
        return LEVEL * (fz >= fx ? back + fz * (near - back) + fx * (front - near) : back + fx * (right - back) + fz * (front - right));
    }
    private get plan() {
        return this.breach['excavation']?.plan;
    }
    /** Cells where a boulder was, with its name, or rocky ground, with nothing. */
    private get boulders(): ReadonlyMap<number, string> | undefined {
        return (this.breach as { brokenRocks?: ReadonlyMap<number, string> }).brokenRocks;
    }
    private isLoose(index: number): boolean {
        return this.rocks.has(index) || !!this.plan?.changed.get(index)?.loose;
    }
    private findSides(index: number): Side[] {
        const { ground } = this, rx = index % ground.width, ry = Math.floor(index / ground.width), sides: Side[] = [];
        ground.corners(index, own);
        const mean = (own[0] + own[1] + own[2] + own[3]) / 4;
        for (const { dx, dy, own: [a, b], other: [c, d] } of SIDES) {
            const x = rx + dx, y = ry + dy, neighbour = x + y * ground.width;
            if (x < 0 || y < 0 || x >= ground.width || !ground.contains(neighbour)) {
                continue;
            }
            ground.corners(neighbour, other);
            const step = Math.max(other[c] - own[a], other[d] - own[b]), drop = Math.min(other[c] - own[a], other[d] - own[b]);
            const [cornerX, cornerY] = CORNERS[a];
            const place = { x: (rx + cornerX) * TILE, z: (ry + cornerY) * TILE, alongX: dx ? 0 : 1, alongZ: dx ? 1 : 0 };
            if (step > WALL) {
                sides.push({ rim: Rim.Wall, ...place, from: own[a], to: own[b] });
                if (!this.isLoose(neighbour)) {
                    sides.push({ rim: Rim.Edge, ...place, from: other[c], to: other[d] });
                }
            }
            else if (drop >= -WALL && !this.isLoose(neighbour)) {
                // Twice the way from the middle of the cell to its side.
                const rise = own[a] + own[b] - 2 * mean;
                sides.push({ rim: rise > SLOPE ? Rim.Upper : rise < -SLOPE ? Rim.Foot : Rim.Level, ...place, from: own[a], to: own[b] });
            }
        }
        return sides;
    }
}
