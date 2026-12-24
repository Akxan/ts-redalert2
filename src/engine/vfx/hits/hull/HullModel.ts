import type { VfxRandom } from "../../core/VfxRandom";
import { VOXEL } from "../../wreck/art/WreckArt";
import type { VoxelCloud } from "../../wreck/cut/VoxelCloud";
import { Part, type SurfacePoint } from "../HitState";
/** How far beside the line of a shot a voxel can be and still be what it hits, in world units. */
const REACH = 7;
/** Voxels that turn away from the shot do not stop it. */
const FACING = -0.08;
/** Where shots land around the middle of the target, as shares of its half length, height and half width. */
const SPREAD = { front: 0.62, up: 0.26, right: 0.6 };
const AIM_HEIGHT = 0.5;
const ANYWHERE = { shift: 0, spread: 1 };
/** The outer voxels of a part in world units, in the space of `SurfacePoint`. */
export class Shell {
    readonly count: number;
    /** x, y, z of every voxel. */
    readonly positions: Float32Array;
    readonly normals: Float32Array;
    readonly colors: Uint8Array;
    readonly min: readonly [number, number, number];
    readonly max: readonly [number, number, number];
    constructor(readonly part: Part, cloud: VoxelCloud) {
        const { count, positions, normals, colors } = cloud;
        this.count = count;
        this.colors = colors;
        this.positions = turn(positions, VOXEL);
        this.normals = turn(normals, 1);
        const { min, max } = cloud.getBounds();
        this.min = [min[0] * VOXEL, min[2] * VOXEL, -max[1] * VOXEL];
        this.max = [max[0] * VOXEL, max[2] * VOXEL, -min[1] * VOXEL];
    }
    getPoint(index: number): SurfacePoint {
        const { part, positions, normals } = this;
        const i = index * 3;
        return {
            part, x: positions[i], y: positions[i + 1], z: positions[i + 2], nx: normals[i], ny: normals[i + 1], nz: normals[i + 2],
        };
    }
    /** Voxels within a radius around a point that face the same way. */
    collect({ x, y, z, nx, ny, nz }: SurfacePoint, radius: number, facing: number): number[] {
        const { positions, normals } = this;
        const found: number[] = [];
        for (let i = 0, at = 0; i < this.count; i++, at += 3) {
            const dx = positions[at] - x;
            const dy = positions[at + 1] - y;
            const dz = positions[at + 2] - z;
            if (dx * dx + dy * dy + dz * dz <= radius * radius &&
                normals[at] * nx + normals[at + 1] * ny + normals[at + 2] * nz >= facing) {
                found.push(i);
            }
        }
        return found;
    }
}
/** Direction or place in the space of a part. */
interface Vector {
    x: number;
    y: number;
    z: number;
}
/** Which part of a target a shot is aimed at. */
export interface Aim {
    /** World units beside the place that it would hit otherwise. */
    readonly shift: number;
    /** 0 = exactly there, 1 = anywhere on the target. */
    readonly spread: number;
    /** In the space of the hull, left out for its middle. */
    readonly at?: Readonly<Vector>;
}
/** Outside of a vehicle, ship or aircraft: finds out what a shot hits first. */
export class HullModel {
    readonly body: Shell;
    readonly turret?: Shell;
    /** @param turretOffset World units from the middle of the hull to the ring of the turret, towards the front */
    constructor(body: VoxelCloud, turret: VoxelCloud | undefined, private turretOffset: number) {
        this.body = new Shell(Part.Body, body);
        this.turret = turret && new Shell(Part.Turret, turret);
    }
    getShell(part: Part): Shell | undefined {
        return part === Part.Turret ? this.turret : this.body;
    }
    /**
     * @param way Direction of the shot in the space of the hull, a unit vector
     * @param turretAngle Radians that the turret is turned to the left of the hull
     */
    strike(way: Readonly<Vector>, turretAngle: number, random: VfxRandom, { shift, spread, at }: Aim = ANYWHERE): SurfacePoint {
        const { body, turret, turretOffset } = this;
        const { min, max } = body;
        const top = Math.max(max[1], turret?.max[1] ?? 0);
        const middle = at ?? { x: (min[0] + max[0]) / 2, y: min[1] + (top - min[1]) * AIM_HEIGHT, z: (min[2] + max[2]) / 2 };
        const aim = {
            x: middle.x + random.spread(SPREAD.front) * spread * ((max[0] - min[0]) / 2),
            y: middle.y + random.spread(SPREAD.up) * spread * (top - min[1]),
            z: middle.z + random.spread(SPREAD.right) * spread * ((max[2] - min[2]) / 2),
        };
        // Across the shot, back towards the middle: a row must not leave the hull.
        const across = shift * (aim.x * way.z - aim.z * way.x > 0 ? -1 : 1);
        aim.x += way.z * across;
        aim.z -= way.x * across;
        const onBody = findFirst(body, aim, way);
        if (!turret) {
            return body.getPoint(onBody.index);
        }
        const onTurret = findFirst(turret, rotate({ x: aim.x - turretOffset, y: aim.y, z: aim.z }, -turretAngle), rotate(way, -turretAngle));
        return onTurret.score < onBody.score ? turret.getPoint(onTurret.index) : body.getPoint(onBody.index);
    }
}
/** Turns around the upright axis, to the left for positive angles. */
export function rotate({ x, y, z }: Readonly<Vector>, angle: number): Vector {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return { x: x * cos + z * sin, y, z: z * cos - x * sin };
}
function findFirst({ count, positions, normals }: Shell, aim: Vector, way: Readonly<Vector>): { index: number; score: number } {
    let index = 0;
    let score = Infinity;
    for (let i = 0, at = 0; i < count; i++, at += 3) {
        const x = positions[at] - aim.x;
        const y = positions[at + 1] - aim.y;
        const z = positions[at + 2] - aim.z;
        const along = x * way.x + y * way.y + z * way.z;
        const aside = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
        const isAway = normals[at] * way.x + normals[at + 1] * way.y + normals[at + 2] * way.z > FACING;
        // What is beside the line only counts when there is nothing on it.
        const reached = along + Math.max(0, aside - REACH) * 60 + (isAway ? 400 : 0);
        if (reached < score) {
            score = reached;
            index = i;
        }
    }
    return { index, score };
}
/** From x front, y left, z up to x front, y up, z right. */
function turn(source: Float32Array, scale: number): Float32Array {
    const result = new Float32Array(source.length);
    for (let i = 0; i < source.length; i += 3) {
        result[i] = source[i] * scale;
        result[i + 1] = source[i + 2] * scale;
        result[i + 2] = -source[i + 1] * scale;
    }
    return result;
}
