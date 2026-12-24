import { Loose } from '@/game/breach/GroundPlan';
import { type Cut, fromFrame } from '@/game/breach/Cut';
import type { CellChange } from '@/game/breach/groundTypes';
import { readCorners } from '@/game/breach/ramps';
import { TerrainType } from '../../../type/TerrainType';
import { type GroundModel, Surface } from '../../core/GroundModel';
import { type Bedding, CRUMBS, type HeapSite, LEVEL, TILE } from './HeapField';
import { StoneSort } from './stoneShapes';
const LOOSE: Partial<Record<TerrainType, Loose>> = { [TerrainType.Rubble]: Loose.Rubble, [TerrainType.Gravel]: Loose.Gravel, [TerrainType.Dirt]: Loose.Cleared };
/** Cells in front of a wall where its rubble can lie. */
const APRON = 6;
/** Cells around a place in which its turf or its road is looked for. */
const AROUND = 3;
/** See `HeapSite.floor`. */
const DRAWN_GRAVEL = 6;
/** Something of wood that stood on ground that has given way. */
export interface Lost {
    readonly sort: StoneSort.Trunk | StoneSort.Plank;
    readonly cx: number;
    readonly cz: number;
}
/** What the heaps read of a match. */
interface Match {
    readonly map: {
        readonly tiles: { getByMapCoords(x: number, y: number): any };
        readonly tileOccupation: { getObjectsOnTile(tile: any): any[] };
    };
    readonly breachTrait?: { readonly cuts: readonly Cut[] };
}
/** The land of a match as the plan of a heap sees it. Only reads. */
export class HeapWorld implements HeapSite {
    /** What lies in the rubble in pieces. */
    readonly lost: Lost[] = [];
    /** Ground that knows where it is loose is drawn like that as well. */
    readonly floor: number;
    private readonly loose = new Map<number, Bedding>();
    constructor(private readonly ground: GroundModel, private readonly game: Match) {
        this.floor = 'looseOf' in ground ? DRAWN_GRAVEL : 0;
    }
    get cuts(): readonly Cut[] {
        return this.game.breachTrait?.cuts ?? [];
    }
    /** All cells with something loose on them. */
    get cells(): IterableIterator<number> {
        return this.loose.keys();
    }
    looseOf(x: number, y: number): Bedding {
        return this.loose.get(this.indexOf(x, y)) ?? Loose.None;
    }
    isFree(x: number, y: number): boolean {
        const { ground, game: { map } } = this, index = this.indexOf(x, y);
        if (index < 0 || ground.surfaceOf(index) === Surface.Water || ground.hasRoof((x + 0.5) * TILE, (y + 0.5) * TILE)) {
            return false;
        }
        const tile = map.tiles.getByMapCoords(x, y);
        return !!tile && !map.tileOccupation.getObjectsOnTile(tile).some((object) => object.isBuilding() || object.isTerrain?.() || object.isOverlay());
    }
    isAwash(x: number, z: number): boolean {
        return this.ground.isAwash(x, z);
    }
    findSod(x: number, y: number): StoneSort | undefined {
        const { ground } = this;
        let sort: StoneSort | undefined;
        for (let dy = -AROUND; dy <= AROUND; dy++) {
            for (let dx = -AROUND; dx <= AROUND; dx++) {
                const index = this.indexOf(x + dx, y + dy), surface = index < 0 || this.loose.has(index) ? undefined : ground.surfaceOf(index);
                if (surface === Surface.Grass) {
                    return StoneSort.Sod;
                }
                sort = surface === Surface.Hard ? StoneSort.Paving : sort;
            }
        }
        return sort;
    }
    readCorners(x: number, y: number, target: number[]): boolean {
        const index = this.indexOf(x, y);
        if (index >= 0) {
            this.ground.corners(index, target);
        }
        return index >= 0;
    }
    /** Remembers what lies there now. */
    note(cells: readonly CellChange[]): void {
        for (const { tile: { rx, ry }, before, after } of cells) {
            const index = this.indexOf(rx, ry), loose = LOOSE[after.terrainType as TerrainType];
            // Where only a corner has sunk the ground is as it was, and some ground has always been earth.
            if (loose && (loose !== Loose.Cleared || before.terrainType !== after.terrainType || this.loose.has(index))) {
                this.loose.set(index, loose);
            }
        }
    }
    /** A single rock has been shot to pieces. */
    crumble(x: number, y: number): void {
        const index = this.indexOf(x, y);
        if (index >= 0 && !this.loose.get(index)) {
            this.loose.set(index, CRUMBS);
        }
    }
    /** Finds the loose ground of a match that has been going on for long. */
    readAll(): void {
        this.loose.forEach((loose, index) => loose !== CRUMBS && this.loose.delete(index));
        for (const { direction, column, edges, ends, lines, progress } of this.cuts) {
            for (let i = -APRON; i < edges.length + APRON; i++) {
                const edge = edges[Math.min(edges.length - 1, Math.max(0, i))], end = ends[Math.min(ends.length - 1, Math.max(0, i))], isInside = i >= 0 && i < edges.length;
                for (let along = edge - APRON; along < end; along++) {
                    const { x, y } = fromFrame(direction, along, column + i), index = this.indexOf(x, y), tile = index < 0 ? undefined : this.game.map.tiles.getByMapCoords(x, y);
                    const loose = tile && LOOSE[tile.terrainType as TerrainType];
                    // Earth is only a cleared way where the slope has gone over it, or where the rubble lay before.
                    if (loose && (loose !== Loose.Cleared || (isInside && along >= edge - 2 && lines[i] + along - progress <= tile.z))) {
                        this.loose.set(index, loose);
                    }
                }
            }
        }
    }
    indexOf(x: number, y: number): number {
        const { ground } = this;
        return x < 0 || y < 0 || x >= ground.width || y >= ground.height || !ground.contains(x + y * ground.width) ? -1 : x + y * ground.width;
    }
}
/** The ground before it moved, for stones that come from up there. */
export class OldGround {
    private readonly corners = new Map<number, readonly number[]>();
    constructor(private readonly ground: GroundModel) { }
    note(cells: readonly CellChange[]): void {
        for (const { tile: { rx, ry }, before } of cells) {
            const index = rx + ry * this.ground.width;
            // Several pieces can fall in one tick: the first one has seen the ground as it was.
            if (!this.corners.has(index)) {
                this.corners.set(index, readCorners(before).map((level) => level * LEVEL));
            }
        }
    }
    heightAt(x: number, z: number): number {
        const cx = Math.floor(x / TILE), cz = Math.floor(z / TILE), corners = this.corners.get(cx + cz * this.ground.width);
        if (!corners) {
            return this.ground.mapY(x, z);
        }
        const [near, back, right, front] = corners, fx = x / TILE - cx, fz = z / TILE - cz;
        return fz >= fx ? back + fz * (near - back) + fx * (front - near) : back + fx * (right - back) + fz * (front - right);
    }
}
/** Where a place lies in a cut, in cells. `edge` is where the wall stood in its column. */
export function locateIn({ direction, column, edges }: Cut, x: number, z: number): { along: number; across: number; edge: number } {
    const across = (direction.x ? z : x) / TILE, line = Math.min(edges.length - 1, Math.max(0, Math.floor(across - column)));
    return { along: (direction.x * x + direction.y * z) / TILE, across, edge: edges[line] };
}
