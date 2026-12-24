import { hash } from '@/engine/view3d/things/hash';
import { GRAVITY } from '@/engine/view3d/things/proportions';
import type { Cut } from '@/game/breach/Cut';
import { BreachCause } from '@/game/breach/groundTypes';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import type { GroundModel } from '../../core/GroundModel';
import { getBreachSeconds, LOOSENING_SECONDS } from '../breachTiming';
import { TILE } from './HeapField';
import type { Stone } from './heapPlan';
import { locateIn, OldGround } from './HeapWorld';
import { StoneSort } from './stoneShapes';
import { FALLING, type Trip } from './tumble';
/** Share of the time in which the ground moves until the last stone has come loose. */
const LAST_START = 0.62;
/** World units per second at which stones roll out over the slope. */
const ROLLING = 520;
/** Shortest and longest way to rest in seconds. */
const LEAST_SECONDS = 0.55, MOST_SECONDS = 2.7;
/** Cells above its last place where a stone on a slope was before. */
const SLID = [0.3, 1.1] as const;
/** Share of the height of a wall from which most of it comes. */
const FROM_WALL = 0.3;
const MOST_TURNS = 13;
/** Share of its way by which a rolling stone swings aside, and the most of it in world units. */
const VEER = 0.24, MOST_VEER = 105;
const SLIDING: ReadonlySet<StoneSort> = new Set([StoneSort.Heap, StoneSort.Sod, StoneSort.Trunk, StoneSort.Plank]);
/** Where a stone is or was. */
interface Spot {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** Everything that breaks in one tick of the match: where each stone comes from, when, and how it rolls to its place. */
export class Rockfall {
    /** Seconds until the ground lies still. */
    calm = 0;
    private readonly old: OldGround;
    private readonly events: TerrainBreachEvent[] = [];
    private readonly moved = new Map<number, TerrainBreachEvent>();
    constructor(private readonly ground: GroundModel, private readonly cuts: readonly Cut[], private readonly time: number) {
        this.old = new OldGround(ground);
    }
    note(event: TerrainBreachEvent): void {
        this.events.push(event);
        this.old.note(event.cells);
        event.cells.forEach(({ tile: { rx, ry } }) => this.moved.set(rx + ry * this.ground.width, event));
        this.calm = Math.max(this.calm, getBreachSeconds(event.cause) + 0.1);
    }
    /** Has the ground of a cell moved? */
    hasMoved(cx: number, cz: number): boolean {
        return this.moved.has(cx + cz * this.ground.width);
    }
    /** @param from The cut that a stone belongs to, if it lies outside of it */
    release(stone: Stone, from?: Cut): Trip {
        const event = this.findEvent(stone), cut = from ?? this.cuts.find(({ id }) => id === event.cutId), draw = drawFor(stone);
        if (!cut || event.cause === BreachCause.Rock) {
            return this.scatter(stone, event);
        }
        const { old } = this, { direction, column, edges } = cut, { along, across, edge } = locateIn(cut, stone.x, stone.z);
        // What lies before the wall was in it. What lies on the slope has slid down with it.
        const isBefore = along < edge, up = isBefore ? edge - along + 0.12 + 0.6 * draw(0) : SLID[0] + (SLID[1] - SLID[0]) * draw(0);
        const inner = Math.min(column + edges.length - 0.2, Math.max(column + 0.2, across)), side = (inner + (draw(1) - 0.5) * 0.3) * TILE, far = (along + up) * TILE;
        const x = direction.x ? direction.x * far : side, z = direction.x ? side : direction.y * far, top = old.heightAt(x, z);
        const foot = isBefore ? old.heightAt(x - direction.x * up * TILE, z - direction.y * up * TILE) : top;
        const y = isBefore ? foot + (top - foot) * (FROM_WALL + (1 - FROM_WALL) * draw(2)) - stone.size * 0.4 : top - stone.size * 0.7;
        const wayAlong = Math.min(1, (isBefore ? edge - along : 0) / 4), order = 0.65 * draw(3) + 0.35 * wayAlong;
        const start = this.time + LOOSENING_SECONDS + (getBreachSeconds(event.cause) - LOOSENING_SECONDS) * LAST_START * order;
        return this.travel(stone, { x, y, z }, start, from ? 0.7 : 0);
    }
    /** A block has been crushed and leaves smaller ones. */
    burst(stone: Stone, source: Spot): Trip {
        const draw = drawFor(stone);
        const arc = Math.min(90, 14 + 0.3 * Math.hypot(stone.x - source.x, stone.z - source.z));
        return this.travel(stone, { x: source.x, y: source.y + 20 * draw(0), z: source.z }, this.time + LOOSENING_SECONDS * 0.5 + 0.1 * draw(1), 0, arc);
    }
    /** A single rock flies to pieces. */
    private scatter(stone: Stone, { center: { rx, ry } }: TerrainBreachEvent): Trip {
        const draw = drawFor(stone), x = (rx + 0.35 + 0.3 * draw(0)) * TILE, z = (ry + 0.35 + 0.3 * draw(1)) * TILE;
        return this.travel(stone, { x, y: this.ground.groundY(x, z) + 24 + 80 * draw(2), z }, this.time + LOOSENING_SECONDS + 0.12 * draw(3), 0, 30 + 40 * draw(5));
    }
    /** @param more Seconds that it rolls on longer than others */
    private travel(stone: Stone, { x, y, z }: Spot, start: number, more: number, arc = 0): Trip {
        const draw = drawFor(stone), wayX = stone.x - x, wayZ = stone.z - z, way = Math.hypot(wayX, wayZ) || 1, drop = Math.max(0, y - this.ground.groundY(stone.x, stone.z));
        const fall = Math.sqrt(2 * (drop + arc) / GRAVITY) + Math.sqrt(2 * arc / GRAVITY), roll = way / ROLLING;
        const seconds = Math.min(MOST_SECONDS, Math.max(LEAST_SECONDS, fall / FALLING * 0.72, fall * 0.8 + roll) * (0.85 + 0.3 * draw(4)) + more);
        // Slabs and turf slide, handfuls of pebbles run apart, only what is round enough rolls.
        const rolls = SLIDING.has(stone.sort) ? 0 : stone.sort === StoneSort.Slab || stone.sort === StoneSort.Paving ? 0.35 : 0.9;
        return {
            x, y, z, start, seconds, hop: Math.min(46, drop * 0.13) * (1 - Math.min(0.75, stone.size / 100)), hops: stone.size > 45 ? 1 : 2,
            wayX: wayX / way, wayZ: wayZ / way, angle: Math.min(MOST_TURNS, way / stone.size) * rolls, veer: rolls > 0.5 ? (draw(6) < 0.5 ? -1 : 1) * Math.min(MOST_VEER, way * VEER) * (0.45 + 0.55 * draw(7)) : 0, arc, emerges: true, hasHit: false,
        };
    }
    private findEvent({ x, z }: Stone): TerrainBreachEvent {
        const cx = Math.floor(x / TILE), cz = Math.floor(z / TILE), found = this.moved.get(cx + cz * this.ground.width);
        return found ?? this.events.reduce((best, event) => farFrom(event, cx, cz) < farFrom(best, cx, cz) ? event : best);
    }
}
const farFrom = ({ center: { rx, ry } }: TerrainBreachEvent, cx: number, cz: number): number => Math.hypot(rx - cx, ry - cz);
const drawFor = ({ x, z, id }: Stone) => (kind: number): number => hash(Math.floor(x), Math.floor(z), (id & 31) * 8 + kind + 3000);
