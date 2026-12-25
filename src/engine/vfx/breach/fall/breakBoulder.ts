import type { RockPiece, SplitRock } from '@/engine/view3d/things/cutRock';
import { RAMP_START } from '@/engine/view3d/model/MasterPalette';
import type { VfxRandom } from '../../core/VfxRandom';
import type { CrackedBoulder, PiecePose } from '../BoulderMap';
import { knock } from './breakWall';
import { shatter } from './shatter';
import { type Stone, weighStone } from './Stone';
/** Colours of the rock that stones were cut from. */
export enum RockSort {
    /** That of the cliffs, grey and brown. */
    Cliff = 0,
    /** Boulders of light sandstone, of red one, and of the stone of the cliffs, but without its layers. */
    Sandstone = 1,
    Redstone = 2,
    Greystone = 3
}
/** Splinters below this volume are not worth a stone, a cube of 20 world units has 8000. */
const LEAST = 7000;
/** What of a boulder flies away, right where it is when it bursts. */
export interface BoulderPart {
    /** As it lay in the whole boulder, in the world. */
    readonly stone: Stone;
    /** Middle of its mass now, and its turn. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly turn: readonly [x: number, y: number, z: number, w: number];
}
const pose: PiecePose = { x: 0, y: 0, z: 0, axisX: 0, axisZ: 0, angle: 0 };
export function rockSortOf({ ramp }: SplitRock): RockSort {
    return ramp === RAMP_START.sand || ramp === RAMP_START.cream ? RockSort.Sandstone : ramp === RAMP_START.terracotta || ramp === RAMP_START.brick ? RockSort.Redstone : RockSort.Greystone;
}
/**
 * Breaks what is left of a boulder into stones that fit together.
 * @param boulder How far its pieces have come apart already, nothing if it was whole until now
 * @param x Its place in the world
 * @param largest Volume of the largest stones
 */
export function breakBoulder({ pieces }: SplitRock, boulder: CrackedBoulder | undefined, x: number, y: number, z: number, largest: number, random: VfxRandom): BoulderPart[] {
    return pieces.flatMap((piece, number) => {
        const { x: moveX, y: moveY, z: moveZ, axisX, axisZ, angle } = boulder?.place(piece, number, pose) ?? { ...pose, x: 0, y: 0, z: 0, angle: 0 };
        const sin = Math.sin(angle / 2), turn = [axisX * sin, 0, axisZ * sin, Math.cos(angle / 2)] as const, footX = x + piece.foot[0], footZ = z + piece.foot[2];
        return shatter(shift(piece, x, y, z), random, largest).map((part) => knock(part, random, 2)).filter((part) => weighStone(part).volume > LEAST).map((stone): BoulderPart => {
            const { x: homeX, y: homeY, z: homeZ } = weighStone(stone), [px, py, pz] = turned(turn, homeX - footX, homeY - y, homeZ - footZ);
            return { stone, x: footX + px + moveX, y: y + py + moveY, z: footZ + pz + moveZ, turn };
        });
    });
}
function shift({ body }: RockPiece, x: number, y: number, z: number): Stone {
    return body.map((facet) => ({ ...facet, points: facet.points.map((value, i) => value + (i % 3 === 0 ? x : i % 3 === 1 ? y : z)) }));
}
function turned([qx, qy, qz, qw]: readonly [number, number, number, number], x: number, y: number, z: number): [number, number, number] {
    const ax = qy * z - qz * y + qw * x, ay = qz * x - qx * z + qw * y, az = qx * y - qy * x + qw * z;
    return [x + 2 * (qy * az - qz * ay), y + 2 * (qz * ax - qx * az), z + 2 * (qx * ay - qy * ax)];
}
