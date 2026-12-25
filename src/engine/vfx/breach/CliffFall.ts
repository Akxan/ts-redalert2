import { BreachCause, type CellChange } from '@/game/breach/groundTypes';
import { readCorners } from '@/game/breach/ramps';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { TerrainType } from '../../type/TerrainType';
import { coverOf } from './fall/coverOf';
import { type FallingWall, findFallingWalls, LEVEL } from './fall/findFallingWalls';
import { findShock } from './fall/findShock';
import { flingStones } from './fall/flingStones';
import type { FallDetail, Shock } from './fall/RockFall';
import type { RockScene } from './RockScene';
const TILE = 256;
/** Stones that are thrown out of every cell of a slope that sinks. */
const LUMPS = 0.9;
/** Share of the stones that a hit throws out of a wall which it throws out of a slope. */
const FROM_SLOPE = 0.9;
/** World units of a wall that are a section of three cells, the usual one. */
const SECTION = 3 * TILE;
/** After a wall has fallen: seconds until single stones run down its slope, for how long, and how many of them per second. */
const AFTER = 1.7, AFTER_SECONDS = 24, AFTER_RATE = 3.2;
/** World units per second at which they start on the slope, and how far behind the old edge its upper end is. */
const RUNNING = 150, BEHIND = 1.6 * TILE;
/** The ground trembles while the blocks of a section hit it, seconds and strength. */
const TREMBLING = 0.9, TREMOR = 0.75;
/** Walls that give way and slopes of rubble that sink: blocks, dust, noise, and what trickles after them. */
export class CliffFall {
    constructor(private readonly scene: RockScene) { }
    collapse(event: TerrainBreachEvent): void {
        const { scene } = this, { ctx } = scene, { ground, signals } = ctx, { blasts, fall, dust, trickle, detail } = scene, { cells, cause, center, power } = event;
        const walls = findFallingWalls(cells, ground).filter((wall) => this.isSeen(wall)), centre = { x: (center.rx + 0.5) * TILE, z: (center.ry + 0.5) * TILE };
        for (const wall of walls) {
            const { x, z, low, top, outX, outZ, length } = wall, height = (top - low) / (4 * LEVEL);
            const hitAt = Math.min(length, Math.max(0, (centre.z - z) * outX - (centre.x - x) * outZ)), at = { x: x - outZ * hitAt, y: low + (top - low) * 0.4, z: z + outX * hitAt };
            const shock = findShock({ ...event, direction: { x: -outX as -1 | 0 | 1, y: -outZ as -1 | 0 | 1 } }, at, blasts.find(at.x, at.z));
            detail && fall?.breakWall(wall, this.findCover(cells, wall), hitAt, shock, detail);
            detail?.thrown && fall?.fling(() => flingStones({ x: at.x, z: at.z, low, high: top, outX, outZ, wide: Math.min(1.3 * TILE, length / 2) }, power, detail.thrown, ctx.random), detail);
            dust.collapse(wall, Math.min(1.5, height * Math.sqrt(Math.max(1, power / 1000))));
            const middle = { x: x - outZ * length / 2, z: z + outX * length / 2 }, size = Math.min(2.5, length / SECTION * height);
            scene.note('fall', middle.x, (low + top) / 2, middle.z, size);
            signals.tremor.emit({ ...middle, y: low, strength: TREMOR * Math.min(1.4, 0.5 + 0.5 * size), seconds: TREMBLING });
            trickle.start(this.keyOf(center.rx, center.ry, outX, outZ), {
                x: middle.x - outX * BEHIND, y: top - LEVEL * 0.4, z: middle.z - outZ * BEHIND, outX, outZ, length: length * 0.9, depth: LEVEL,
                rate: AFTER_RATE * size, seconds: AFTER_SECONDS, wait: AFTER, speed: RUNNING,
            });
        }
        for (const { tile: { rx, ry }, before, after } of cells) {
            if (before.terrainType !== after.terrainType && scene.isRevealed((rx + 0.5) * TILE, (ry + 0.5) * TILE)) {
                dust.veil((rx + 0.5) * TILE, (ry + 0.5) * TILE, walls.length ? 1 : 0.6);
            }
        }
        scene.surge.rise(cells, (x, z) => scene.isRevealed(x, z));
        if ((!walls.length || cause === BreachCause.Advance) && this.isRevealed(centre)) {
            this.throwSlope(event, centre, detail);
        }
    }
    /** A slope of rubble sinks: whatever lay there jumps up, bursts and slides down. */
    private throwSlope(event: TerrainBreachEvent, centre: { x: number; z: number }, detail: FallDetail | undefined): void {
        const { scene } = this, { ctx: { random, ground }, dust, fall, trickle, blasts } = scene, { cells, direction, center } = event, places: number[] = [];
        for (const { tile: { rx, ry }, before, after } of cells) {
            const old = readCorners(before), [near, back, right, front] = old, sunk = readCorners(after).reduce((sum, level, corner) => sum + old[corner] - level, 0) / 4;
            for (let i = random.round(sunk > 0.2 ? LUMPS * Math.min(1.5, sunk + 0.4) : 0); i > 0; i--) {
                // As high as the slope was, because the shown ground is still on its way.
                const fx = random.next(), fz = random.next(), level = (back * (1 - fx) + right * fx) * (1 - fz) + (near * (1 - fx) + front * fx) * fz;
                places.push((rx + fx) * TILE, level * LEVEL + 12, (ry + fz) * TILE);
            }
        }
        const at = { ...centre, y: ground.groundY(centre.x, centre.z) }, shock: Shock = findShock(event, at, blasts.find(centre.x, centre.z)), outX = -direction.x, outZ = -direction.y;
        detail && places.length && fall?.throwOut(places, { ...shock, y: shock.y - 60 }, outX, outZ, detail);
        detail?.thrown && fall?.fling(() => flingStones({ x: at.x, z: at.z, low: at.y + 20, high: at.y + 60, outX, outZ, wide: TILE }, event.power, detail.thrown * FROM_SLOPE, random), detail);
        for (let i = 0; i < places.length; i += 3) {
            dust.burst(places[i], places[i + 1], places[i + 2], outX * 0.5, outZ * 0.5, 1.3, 2.4);
        }
        scene.note('crush', at.x, at.y, at.z, Math.min(2, cells.length / 12));
        trickle.start(this.keyOf(center.rx, center.ry, outX, outZ), {
            ...at, y: at.y + LEVEL, x: at.x - outX * TILE, z: at.z - outZ * TILE, outX, outZ, length: SECTION * 0.8, depth: LEVEL, rate: AFTER_RATE * 0.6, seconds: AFTER_SECONDS * 0.6, wait: 0.9, speed: RUNNING,
        });
    }
    /** What lies on top of a wall, by the cells above it. */
    private findCover(cells: readonly CellChange[], { x, z, outX, outZ, length }: FallingWall): number {
        const rx = Math.floor((x - outZ * length / 2 - outX * TILE / 2) / TILE), ry = Math.floor((z + outX * length / 2 - outZ * TILE / 2) / TILE);
        const above = cells.find(({ tile }) => tile.rx === rx && tile.ry === ry);
        return coverOf(above?.before ?? { terrainType: TerrainType.Default }, this.scene.ctx.source.theater);
    }
    /** One of its ends, its middle, or the ground at its foot. */
    private isSeen({ x, z, outX, outZ, length }: FallingWall): boolean {
        return [0.1, 0.5, 0.9].some((share) => [-0.5, 0.5].some((out) =>
            this.scene.isRevealed(x - outZ * length * share + outX * out * TILE, z + outX * length * share + outZ * out * TILE)));
    }
    private isRevealed({ x, z }: { x: number; z: number }): boolean {
        return this.scene.isRevealed(x, z);
    }
    /** Another one than those of the walls, which are told by their cell alone. */
    private keyOf(rx: number, ry: number, outX: number, outZ: number): number {
        return -1 - (rx + ry * this.scene.ctx.ground.width) * 9 - (outX + 1) * 3 - outZ - 1;
    }
}
