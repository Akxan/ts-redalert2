import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { RockFaces } from '@/engine/view3d/ground/rock/RockFaces';
import { SIDES, TILE } from '@/engine/view3d/ground/rock/RockRim';
import { Face } from '@/engine/view3d/ground/rock/FaceBuffer';
import { BreachCause } from '@/game/breach/groundTypes';
import { createMap } from './fixture';

const FRAME = 1 / 30, SIZE = 12;
type Change = readonly [rx: number, ry: number, z: number];
/** High ground from the sixth column on. */
function createCliff() {
    const world = createMap(SIZE, (rx) => ({ z: rx >= 6 ? 4 : 0 })), ground = new GroundModel(world.map, TheaterType.Temperate), faces = new RockFaces(ground, {});
    ground.onReshape.subscribe((cells: readonly number[]) => faces.handleReshape(cells));
    faces.update();
    return {
        ground, faces,
        change: (cells: Change[], cause: BreachCause) => ground.reshape(cells.map(([rx, ry, z]) => Object.assign(world.getTile(rx, ry)!, { z })), cause),
        step: () => {
            ground.motion.advance(FRAME);
            faces.update();
        },
    };
}
/** Heights of the vertices as the shader puts them. */
function readHeights(ground: GroundModel, { attributes: { position, aMark, aSide, aCell, aDrop } }: THREE.BufferGeometry): Float64Array {
    const lagAt = (rx: number, ry: number, x: number, z: number) => rx < 0 || ry < 0 || rx >= SIZE || ry >= SIZE ? 0 :
        ground.motion.lagOf(rx + ry * SIZE, Math.min(1, Math.max(0, x / TILE - rx)), Math.min(1, Math.max(0, z / TILE - ry)));
    return Float64Array.from({ length: position.count }, (_, i) => {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i), rx = aCell.getX(i), ry = aCell.getY(i), dx = Math.round(aSide.getX(i)), dz = Math.round(aSide.getY(i));
        const above = lagAt(rx, ry, x, z), below = lagAt(rx + dx, ry + dz, x + 2 * dx, z + 2 * dz), rise = aMark.getW(i), drop = aDrop?.getX(i) ?? 0;
        if (Math.round(aMark.getZ(i) * 255) === Face.Gap) {
            return y + (rise > 0.5 ? above : Math.min(above, below + drop));
        }
        return y + (drop > 0 ? above : rise * above + (1 - rise) * Math.min(0, below));
    });
}
type Shown = { geometry: THREE.BufferGeometry; heights: Float64Array }[];
const readShown = (ground: GroundModel, faces: RockFaces): Shown =>
    faces.group.children.map((mesh) => (mesh as THREE.Mesh).geometry).map((geometry) => ({ geometry, heights: readHeights(ground, geometry) }));
/** Whether a level way through a point meets any wall within half a cell. The way goes along x and z of `out`, a vector as long as 1. */
function isClosed(shown: Shown, out: readonly [number, number], px: number, py: number, pz: number): boolean {
    const [dx, dz] = out;
    return shown.some(({ geometry: { attributes: { position }, index }, heights }) => {
        for (let t = 0; t < index!.count; t += 3) {
            const [a, b, c] = [0, 1, 2].map((k) => {
                const i = index!.getX(t + k), x = position.getX(i) - px, z = position.getZ(i) - pz;
                return [z * dx - x * dz, heights[i] - py, x * dx + z * dz];
            });
            const u = b[0] * c[1] - b[1] * c[0], v = c[0] * a[1] - c[1] * a[0], w = a[0] * b[1] - a[1] * b[0], sum = u + v + w;
            if (sum && Math.min(u / sum, v / sum, w / sum) >= -1e-6 && Math.abs((u * a[2] + v * b[2] + w * c[2]) / sum) < TILE / 2) {
                return true;
            }
        }
        return false;
    });
}
/** Every step between two cells that one can see right now needs rock from its upper edge to its foot. */
function findHoles(ground: GroundModel, faces: RockFaces): string[] {
    const holes: string[] = [], own = [0, 0, 0, 0], other = [0, 0, 0, 0];
    const shown = readShown(ground, faces);
    for (let index = 0; index < SIZE * SIZE; index++) {
        const rx = index % SIZE, ry = Math.floor(index / SIZE);
        ground.shownCorners(index, own);
        SIDES.forEach(({ dx, dz, from, to, otherFrom, otherTo }) => {
            const x = rx + dx, z = ry + dz;
            if (x < 0 || z < 0 || x >= SIZE || z >= SIZE) {
                return;
            }
            ground.shownCorners(x + z * SIZE, other);
            const high = (own[from] + own[to]) / 2, low = (other[otherFrom] + other[otherTo]) / 2;
            if (high - low < 8) {
                return;
            }
            const across = (dx ? rx + (dx + 1) / 2 : ry + (dz + 1) / 2) * TILE, along = ((dx ? ry : rx) + 0.5) * TILE;
            for (const share of [0.03, 0.2, 0.5, 0.8, 0.97]) {
                if (!isClosed(shown, [dx, dz], dx ? across : along, low + (high - low) * share, dx ? along : across)) {
                    holes.push(`${rx},${ry} to ${x},${z} at ${share} of ${(high - low).toFixed(0)}`);
                }
            }
        });
    }
    return holes;
}
function watch(events: ReadonlyMap<number, [Change[], BreachCause][]>, frames: number): string[] {
    const { ground, faces, change, step } = createCliff(), holes: string[] = [];
    for (let frame = 0; frame < frames; frame++) {
        events.get(frame)?.forEach(([cells, cause]) => change(cells, cause));
        step();
        if (frame % 3 === 0) {
            holes.push(...findHoles(ground, faces).map((hole) => `frame ${frame}: ${hole}`));
        }
    }
    expect(ground.motion.isMoving).toBe(false);
    // Nothing of the old walls is left.
    expect(faces.group.children.every((mesh) => !(mesh as THREE.Mesh).geometry.attributes.aDrop)).toBe(true);
    faces.dispose();
    return holes;
}
describe('walls of ground that goes down', () => {
    test('one never looks through between cells that fall at different times', () => {
        const events: [Change[], BreachCause][] = [
            [[[6, 4, 2], [6, 5, 2], [6, 6, 2], [7, 5, 2]], BreachCause.Collapse], [[[7, 4, 2], [8, 5, 0]], BreachCause.Crush], [[[8, 4, 0], [9, 5, 0]], BreachCause.Breakthrough],
        ];
        expect(watch(new Map([[0, events]]), 50)).toEqual([]);
    }, 60000);
    test('blow after blow on the same ground takes no old wall away before it has gone down', () => {
        const blows = new Map<number, [Change[], BreachCause][]>([
            [0, [[[[6, 4, 2], [6, 5, 2], [6, 6, 2]], BreachCause.Collapse], [[[6, 5, 1], [7, 5, 2]], BreachCause.Crush]]],
            [1, [[[[6, 5, 0], [6, 6, 0]], BreachCause.Crush]]], [2, [[[[7, 5, 0], [7, 6, 2]], BreachCause.Collapse]]],
        ]);
        expect(watch(blows, 50)).toEqual([]);
    }, 60000);
    test('rubble that rises at a foot leaves no gap below the old edge', () => {
        expect(watch(new Map([[0, [[[[5, 5, 4], [5, 6, 2]], BreachCause.Collapse]]]]), 45)).toEqual([]);
    }, 60000);
    test('nothing is open between the end of an old wall and the walls that stay beside it', () => {
        const { ground, faces, change, step } = createCliff(), { rim } = faces, corners = [0, 0, 0, 0];
        // Both ends of what falls, where the edge runs before and after it.
        const ends = [4, 7].map((cz) => ({ cz, old: { ...rim.findEdgeAt(6, cz)! } }));
        change([[6, 4, 0], [6, 5, 0], [6, 6, 0]], BreachCause.Collapse);
        const now = ends.map(({ cz }) => rim.findEdgeAt(6, cz)!);
        expect(ends.every(({ old }, i) => Math.hypot(now[i].x - old.x, now[i].z - old.z) > 20)).toBe(true);
        for (let frame = 0; frame < 12; frame++) {
            step();
            const shown = readShown(ground, faces);
            ground.shownCorners(6 + 5 * SIZE, corners);
            ends.forEach(({ old }, i) => {
                const x = now[i].x - old.x, z = now[i].z - old.z, way = Math.hypot(x, z);
                for (const share of [0.2, 0.5, 0.8]) {
                    // Straight through the line between the two.
                    const meets = isClosed(shown, [-z / way, x / way], old.x + x * share, corners[0] * 0.7, old.z + z * share);
                    expect({ frame, end: i, share, meets }).toEqual({ frame, end: i, share, meets: true });
                }
            });
        }
        faces.dispose();
    }, 60000);
});
