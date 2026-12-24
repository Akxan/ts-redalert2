import { Matrix4, Vector3 } from "three";
import type { VfxRandom } from "../../core/VfxRandom";
interface Voxel {
    x: number;
    y: number;
    z: number;
    colorIndex: number;
    normalIndex: number;
}
/** The parts of a voxel file section that are needed to cut it up. */
export interface VoxelSection {
    sizeX: number;
    sizeY: number;
    sizeZ: number;
    minBounds: Vector3;
    scale: Vector3;
    spans: { voxels: Voxel[] }[];
    getNormals(): Vector3[];
}
/** How far soot and bent metal reach from a break, in voxels. */
const BREAK_WIDTH = 5;
/** Voxels in the space of the whole unit: x to its front, y to its left, z up. One unit is one screen pixel. */
export class VoxelCloud {
    /** x, y, z of every voxel. */
    readonly positions: Float32Array;
    readonly normals: Float32Array;
    readonly colors: Uint8Array;
    /** 0 to 1, how close a voxel is to a break. */
    readonly wear: Float32Array;
    constructor(readonly count: number) {
        this.positions = new Float32Array(count * 3);
        this.normals = new Float32Array(count * 3);
        this.colors = new Uint8Array(count);
        this.wear = new Float32Array(count);
    }
    /** Takes the outer voxels only, which makes solid models hollow like real vehicles. */
    static fromSection(section: VoxelSection, matrix: Matrix4): VoxelCloud {
        const voxels = pickOuter(section);
        const cloud = new VoxelCloud(voxels.length);
        const normals = section.getNormals();
        const { minBounds, scale } = section;
        const vector = new Vector3();
        voxels.forEach(({ x, y, z, colorIndex, normalIndex }, i) => {
            vector.set(x + 0.5, y + 0.5, z + 0.5).multiply(scale).add(minBounds).applyMatrix4(matrix).toArray(cloud.positions, i * 3);
            vector.copy(normals[normalIndex] ?? normals[0]).transformDirection(matrix).toArray(cloud.normals, i * 3);
            cloud.colors[i] = colorIndex;
        });
        return cloud;
    }
    static join(clouds: readonly VoxelCloud[]): VoxelCloud {
        const result = new VoxelCloud(clouds.reduce((sum, cloud) => sum + cloud.count, 0));
        let offset = 0;
        for (const cloud of clouds) {
            result.positions.set(cloud.positions, offset * 3);
            result.normals.set(cloud.normals, offset * 3);
            result.colors.set(cloud.colors, offset);
            result.wear.set(cloud.wear, offset);
            offset += cloud.count;
        }
        return result;
    }
    move(x: number, y: number, z: number): void {
        for (let i = 0; i < this.positions.length; i += 3) {
            this.positions[i] += x;
            this.positions[i + 1] += y;
            this.positions[i + 2] += z;
        }
    }
    pick(indices: readonly number[]): VoxelCloud {
        const result = new VoxelCloud(indices.length);
        indices.forEach((from, to) => {
            for (let axis = 0; axis < 3; axis++) {
                result.positions[to * 3 + axis] = this.positions[from * 3 + axis];
                result.normals[to * 3 + axis] = this.normals[from * 3 + axis];
            }
            result.colors[to] = this.colors[from];
            result.wear[to] = this.wear[from];
        });
        return result;
    }
    /** Smallest and largest coordinate along each axis. */
    getBounds(): { min: [number, number, number]; max: [number, number, number] } {
        const min: [number, number, number] = [Infinity, Infinity, Infinity];
        const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < this.positions.length; i++) {
            const axis = i % 3;
            min[axis] = Math.min(min[axis], this.positions[i]);
            max[axis] = Math.max(max[axis], this.positions[i]);
        }
        return { min, max };
    }
    /**
     * Breaks the cloud into chunks with ragged edges. Every voxel ends up in exactly one of them.
     * Small remains are given to a neighbour, so there can be fewer chunks than asked for.
     */
    shatter(pieces: number, random: VfxRandom): VoxelCloud[] {
        const seeds = this.pickSeeds(Math.min(pieces, this.count), random);
        const groups: number[][] = seeds.map(() => []);
        const { positions } = this;
        for (let i = 0; i < this.count; i++) {
            let best = 0;
            let nearest = Infinity;
            let second = Infinity;
            for (let s = 0; s < seeds.length; s++) {
                const seed = seeds[s] * 3;
                const dx = positions[i * 3] - positions[seed];
                const dy = positions[i * 3 + 1] - positions[seed + 1];
                const dz = positions[i * 3 + 2] - positions[seed + 2];
                const distance = Math.sqrt(dx * dx + dy * dy + dz * dz * 1.5) + random.next() * 1.6;
                if (distance < nearest) {
                    second = nearest;
                    nearest = distance;
                    best = s;
                }
                else {
                    second = Math.min(second, distance);
                }
            }
            this.wear[i] = Math.max(0, 1 - (second - nearest) / BREAK_WIDTH);
            groups[best].push(i);
        }
        return groups.filter((group) => group.length).map((group) => this.pick(group));
    }
    /** Voxels far away from each other, so that the chunks get similar sizes. */
    private pickSeeds(count: number, random: VfxRandom): number[] {
        const { positions } = this;
        const distances = new Float32Array(this.count).fill(Infinity);
        const seeds: number[] = [];
        let next = random.int(0, this.count - 1);
        while (seeds.length < count) {
            seeds.push(next);
            let farthest = -1;
            for (let i = 0; i < this.count; i++) {
                const distance = Math.hypot(positions[i * 3] - positions[next * 3],
                    positions[i * 3 + 1] - positions[next * 3 + 1], positions[i * 3 + 2] - positions[next * 3 + 2]);
                distances[i] = Math.min(distances[i], distance);
            }
            const last = next;
            for (let i = 0; i < this.count; i++) {
                const score = distances[i] * random.range(0.75, 1);
                if (score > farthest) {
                    farthest = score;
                    next = i;
                }
            }
            if (next === last) {
                break;
            }
        }
        return seeds;
    }
}
function pickOuter({ sizeX, sizeY, spans, sizeZ }: VoxelSection): Voxel[] {
    const voxels = spans.flatMap((span) => span.voxels);
    const line = sizeX + 2;
    const layer = line * (sizeY + 2);
    const filled = new Uint8Array(layer * (sizeZ + 2));
    const locate = ({ x, y, z }: Voxel) => x + 1 + (y + 1) * line + (z + 1) * layer;
    voxels.forEach((voxel) => filled[locate(voxel)] = 1);
    return voxels.filter((voxel) => {
        const at = locate(voxel);
        return !(filled[at - 1] && filled[at + 1] && filled[at - line] && filled[at + line] && filled[at - layer] && filled[at + layer]);
    });
}
