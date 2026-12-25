import type { GroundModel } from '../../core/GroundModel';
import type { VfxRandom } from '../../core/VfxRandom';
import type { HitSurfaces, Struck } from '../../hits/HitSurfaces';
import type { HitTarget } from '../../hits/matchTypes';
import { findRocks } from '../findRocks';
const TILE = 256;
/** How high above the ground a boulder without a model is hit, and half of its width, in world units. */
const LOW = 16, HIGH = 78, ROUND = 52;
/** How far beside the place aimed at bullets land on a wall of rock, and how high above its foot. */
const WALL_ASIDE = 70, WALL_LOW = 18, WALL_HIGH = 150;
/** A wall so far behind the place that somebody fires at is what he means. */
const WALL_REACH = 300;
/** Where a shot meets rock, and which way the rock looks there. */
export interface RockSpot {
    x: number;
    y: number;
    z: number;
    nx: number;
    ny: number;
    nz: number;
    /** Cell of the boulder, or the one above the wall. */
    readonly rx: number;
    readonly ry: number;
    /** Where the place is now. Only for boulders that are shown as models: their pieces move apart. */
    readonly locate?: () => Struck | undefined;
}
/** A straight way through the world. */
export interface ShotWay {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Of length 1. */
    readonly dx: number;
    readonly dy: number;
    readonly dz: number;
}
/** A shot on its last metres. */
interface RockShotWay {
    /** Where it ends in the match. */
    readonly at: { readonly x: number; readonly y: number; readonly z: number };
    /** Its direction on the map, of length 1, or 0. */
    readonly dx: number;
    readonly dz: number;
    readonly fromAbove: boolean;
    readonly isBullet?: boolean;
}
/** Where a way meets something, and the direction out of it there. */
export interface Entry {
    distance: number;
    nx: number;
    ny: number;
    nz: number;
}
/** The walls of the 3D view, as long as it is there. They are found by their upper cell and the direction out of them. */
export const shownWalls: { owner?: { meet(cell: number, outX: number, outZ: number, way: ShotWay): Entry | undefined } } = {};
interface RockWorld {
    readonly game: {
        readonly map: {
            readonly tiles: { getByMapCoords(rx: number, ry: number): any };
            getObjectsOnTile(tile: any): any[];
        };
    };
}
/** Shots that end in a cell with a boulder, or right before a wall of rock, hit the rock and not the ground below it. */
export class RockTargets {
    /** Tells apart the bullets of one tick. */
    private count = 0;
    constructor(private readonly world: RockWorld, private readonly ground: GroundModel, private readonly random: VfxRandom, private readonly surfaces?: HitSurfaces) { }
    find({ at, dx, dz, fromAbove, isBullet }: RockShotWay): RockSpot | undefined {
        const rx = Math.floor(at.x / TILE), ry = Math.floor(at.z / TILE), boulder = this.findBoulder(rx, ry);
        if (boulder) {
            return this.hitBoulder(boulder, rx, ry, { dx, dz, fromAbove });
        }
        return isBullet && !fromAbove && (dx || dz) ? this.hitWall(at, dx, dz) : undefined;
    }
    private findBoulder(rx: number, ry: number): any {
        const { map } = this.world.game, tile = rx >= 0 && ry >= 0 ? map.tiles.getByMapCoords(rx, ry) : undefined;
        return tile && map.getObjectsOnTile(tile).find((thing) => thing.isOverlay?.() && thing.rules?.isARock);
    }
    private hitBoulder(boulder: HitTarget, rx: number, ry: number, way: Pick<RockShotWay, 'dx' | 'dz' | 'fromAbove'>): RockSpot {
        const { random, ground, surfaces } = this, { dx, dz } = way;
        const struck = surfaces?.getFigure(boulder) && surfaces.find(boulder, way, this.count++ % 97);
        if (struck) {
            const { x, y, z, outX, outY, outZ, point } = struck;
            return { x, y, z, nx: outX, ny: outY, nz: outZ, rx, ry, locate: () => surfaces!.getFigure(boulder) && surfaces!.show(boulder, point) };
        }
        // A picture is round.
        const turn = random.spread(0.7), cos = Math.cos(turn), sin = Math.sin(turn), nx = -(dx * cos - dz * sin), nz = -(dz * cos + dx * sin);
        const x = (rx + 0.5) * TILE + nx * ROUND, z = (ry + 0.5) * TILE + nz * ROUND;
        return { x, y: ground.groundY(x, z) + random.range(LOW, HIGH), z, nx, ny: 0, nz, rx, ry };
    }
    private hitWall({ x, y, z }: { readonly x: number; readonly y: number; readonly z: number }, dx: number, dz: number): RockSpot | undefined {
        const { random, ground } = this;
        const wall = findRocks(ground, x, z, WALL_REACH).find((side) => side.outX * dx + side.outZ * dz < -0.35 && Math.abs(side.low - y) < TILE / 2);
        if (!wall) {
            return undefined;
        }
        const { outX, outZ, low, top } = wall, rx = Math.floor(wall.x / TILE - outX * 0.5), ry = Math.floor(wall.z / TILE - outZ * 0.5);
        const left = (outX ? ry : rx) * TILE, along = Math.min(left + TILE - 8, Math.max(left + 8, (outX ? wall.z : wall.x) + random.spread(WALL_ASIDE)));
        const px = outX ? wall.x : along, pz = outX ? along : wall.z, py = low + random.range(WALL_LOW, Math.min(WALL_HIGH, (top - low) * 0.7));
        const way = { x: px + outX * TILE, y: py, z: pz + outZ * TILE, dx: -outX, dy: 0, dz: -outZ }, entry = shownWalls.owner?.meet(rx + ry * ground.width, outX, outZ, way);
        const far = entry?.distance ?? TILE;
        return { x: way.x + way.dx * far, y: py, z: way.z + way.dz * far, nx: entry?.nx ?? outX, ny: entry?.ny ?? 0, nz: entry?.nz ?? outZ, rx, ry };
    }
}
/** The nearest of some triangles that a way meets from outside. @param indices Numbers of corners, three for each triangle */
export function meetTriangles(positions: Float32Array, indices: Uint16Array | Uint32Array, first: number, count: number, way: ShotWay): Entry | undefined {
    let best: Entry | undefined;
    for (let i = first; i < first + count; i += 3) {
        const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
        const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
        const ux = positions[b] - ax, uy = positions[b + 1] - ay, uz = positions[b + 2] - az, vx = positions[c] - ax, vy = positions[c + 1] - ay, vz = positions[c + 2] - az;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, speed = way.dx * nx + way.dy * ny + way.dz * nz;
        if (speed >= 0) {
            continue;
        }
        const sx = ax - way.x, sy = ay - way.y, sz = az - way.z, distance = (sx * nx + sy * ny + sz * nz) / speed;
        if (distance <= 0 || distance >= (best?.distance ?? Infinity)) {
            continue;
        }
        const px = way.dx * distance - sx, py = way.dy * distance - sy, pz = way.dz * distance - sz, size = nx * nx + ny * ny + nz * nz;
        const v = ((uy * pz - uz * py) * nx + (uz * px - ux * pz) * ny + (ux * py - uy * px) * nz) / size, u = ((py * vz - pz * vy) * nx + (pz * vx - px * vz) * ny + (px * vy - py * vx) * nz) / size;
        if (u >= 0 && v >= 0 && u + v <= 1) {
            const length = Math.sqrt(size);
            best = { distance, nx: nx / length, ny: ny / length, nz: nz / length };
        }
    }
    return best;
}
