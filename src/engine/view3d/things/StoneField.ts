import * as THREE from 'three';
import { RockSort } from '@/engine/vfx/breach/fall/breakBoulder';
import type { StoneStage } from '@/engine/vfx/breach/fall/RockFall';
import { Coat, type Stone } from '@/engine/vfx/breach/fall/Stone';
import type { StoneBody } from '@/engine/vfx/breach/fall/StoneBody';
import { createSolidMesh, SolidMaterial } from '../material/SolidMaterial';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
import { SORT_SHIFT, STONE_FRAGMENT_SHADER, STONE_VERTEX_SHADER, STONES_PER_ROW } from './stoneShader';
const ROWS = 16;
/** Stones at once, on all of the map. */
const MOST = STONES_PER_ROW * ROWS;
/** Two texels for each: its turn; its way, and in one number soot and dust. */
const FLOATS = 8;
/** World units from the middle to the furthest corner from which on a stone has a dark line around it, and its sides are not flat. */
const LINED = 15, ROUGH = 24;
/** How far the middle of a side can stand out or in, as a share of its size. */
const BUMP = 0.07;
/** Where an effect can put solid things of its own, and the values that all their shaders share. */
export interface SolidStage {
    readonly group: THREE.Group;
    readonly uniforms: ViewUniforms;
}
/** Below the ground this far there is nothing but rock, in world units. */
const ROCK_ONLY = 1000;
type HeightAt = (x: number, z: number) => number;
/** Stones cut out of the rock, as solid things of the 3D view. All that broke off at once are a single mesh. */
export class StoneField implements StoneStage {
    private readonly data = new Float32Array(MOST * FLOATS);
    private readonly texture = new THREE.DataTexture(this.data, STONES_PER_ROW * 2, ROWS, THREE.RGBAFormat, THREE.FloatType);
    private readonly material: SolidMaterial;
    private readonly meshes = new Map<number, { mesh: THREE.Mesh; count: number }>();
    constructor(private readonly stage: SolidStage) {
        const { uClimate, uPixel3 } = stage.uniforms;
        this.texture.needsUpdate = true;
        this.material = new SolidMaterial({ vertex: STONE_VERTEX_SHADER, fragment: STONE_FRAGMENT_SHADER, uniforms: { uClimate, uPixel3, uStones: { value: this.texture } } });
        // Drawn from the beginning, though nobody sees it: the graphics card shall not build the shader when the first cliff falls.
        this.addMesh(-1, 0, new Mould(3));
    }
    add(stones: readonly Stone[], topAt: HeightAt, sort = RockSort.Cliff): number {
        const first = this.findRoom(stones.length);
        if (first < 0) {
            return -1;
        }
        const mould = new Mould(stones.reduce((sum, stone) => sum + stone.reduce((corners, { points }) => corners + points.length, 0), 0));
        stones.forEach((stone, i) => {
            mould.add(stone, first + i, topAt, sort);
            this.hide(first + i);
        });
        this.addMesh(first, stones.length, mould);
        return first;
    }
    place(stone: number, { x, y, z, qx, qy, qz, qw, homeX, homeY, homeZ, soot, dust }: StoneBody): void {
        const { data } = this, at = stone * FLOATS;
        const ax = qy * homeZ - qz * homeY + qw * homeX, ay = qz * homeX - qx * homeZ + qw * homeY, az = qx * homeY - qy * homeX + qw * homeZ;
        data[at] = qx;
        data[at + 1] = qy;
        data[at + 2] = qz;
        data[at + 3] = qw;
        data[at + 4] = x - homeX - 2 * (qy * az - qz * ay);
        data[at + 5] = y - homeY - 2 * (qz * ax - qx * az);
        data[at + 6] = z - homeZ - 2 * (qx * ay - qy * ax);
        data[at + 7] = Math.round(Math.min(1, soot) * 255) + Math.min(0.996, dust);
        this.texture.needsUpdate = true;
    }
    hide(stone: number): void {
        this.data.fill(0, stone * FLOATS, stone * FLOATS + 4);
        this.texture.needsUpdate = true;
    }
    release(first: number): void {
        const { mesh } = this.meshes.get(first) ?? {};
        this.meshes.delete(first);
        mesh?.removeFromParent();
        mesh?.geometry.dispose();
    }
    dispose(): void {
        [...this.meshes.keys()].forEach((first) => this.release(first));
        this.material.dispose();
        this.texture.dispose();
    }
    /** @returns Number of the first of so many free places in a row, -1 if there are none */
    private findRoom(count: number): number {
        const taken = [...this.meshes].filter(([first]) => first >= 0).sort(([a], [b]) => a - b);
        let first = 0;
        for (const [other, { count: size }] of taken) {
            if (other - first >= count) {
                break;
            }
            first = other + size;
        }
        return count && first + count <= MOST ? first : -1;
    }
    private addMesh(first: number, count: number, mould: Mould): void {
        const mesh = createSolidMesh(mould.finish(), this.material);
        this.meshes.set(first, { mesh, count });
        this.stage.group.add(mesh);
    }
}
/** Turns stones into triangles. */
class Mould {
    private readonly places: Float32Array;
    private readonly faces: Int8Array;
    private readonly rims: Float32Array;
    private readonly stones: Uint8Array;
    private count = 0;
    constructor(private readonly room: number) {
        this.places = new Float32Array(room * 4);
        this.faces = new Int8Array(room * 4);
        this.rims = new Float32Array(room);
        this.stones = new Uint8Array(room * 4);
    }
    add(stone: Stone, number: number, topAt: HeightAt, sort: RockSort): void {
        let reach = 0;
        const [ox, oy, oz] = stone[0].points;
        for (const { points } of stone) {
            for (let i = 0; i < points.length; i += 3) {
                reach = Math.max(reach, Math.hypot(points[i] - ox, points[i + 1] - oy, points[i + 2] - oz));
            }
        }
        stone.forEach(({ points, nx, ny, nz, coat }, n) => {
            const count = points.length / 3, luck = hashOf(number * 31 + n);
            let x = 0, y = 0, z = 0;
            for (let i = 0; i < points.length; i += 3) {
                x += points[i] / count;
                y += points[i + 1] / count;
                z += points[i + 2] / count;
            }
            // World units from the middle to the nearest edge.
            let rim = Infinity;
            for (let i = 0; i < points.length; i += 3) {
                const next = (i + 3) % points.length, ex = points[next] - points[i], ey = points[next + 1] - points[i + 1], ez = points[next + 2] - points[i + 2];
                const dx = x - points[i], dy = y - points[i + 1], dz = z - points[i + 2], size = Math.hypot(ex, ey, ez) || 1;
                rim = Math.min(rim, Math.hypot(ey * dz - ez * dy, ez * dx - ex * dz, ex * dy - ey * dx) / size);
            }
            const bump = coat === Coat.Fresh && rim > ROUGH ? (luck - 0.5) * 2 * BUMP * rim * 2 : 0;
            const mx = x + nx * bump, my = y + ny * bump, mz = z + nz * bump, depthAt = (px: number, py: number, pz: number) => Math.min(ROCK_ONLY, topAt(px, pz) - py);
            const bits = (reach > LINED * 2 ? 1 : 0) | Math.floor(luck * 127) << 1, kind = coat | sort << SORT_SHIFT;
            for (let i = 0; i < points.length; i += 3) {
                const next = (i + 3) % points.length;
                const ax = points[i], ay = points[i + 1], az = points[i + 2], bx = points[next], by = points[next + 1], bz = points[next + 2];
                let fx = nx, fy = ny, fz = nz;
                if (bump) {
                    const ux = ax - mx, uy = ay - my, uz = az - mz, vx = bx - mx, vy = by - my, vz = bz - mz;
                    fx = uy * vz - uz * vy;
                    fy = uz * vx - ux * vz;
                    fz = ux * vy - uy * vx;
                    const size = Math.hypot(fx, fy, fz) || 1;
                    fx /= size;
                    fy /= size;
                    fz /= size;
                }
                this.put(mx, my, mz, depthAt(mx, my, mz), fx, fy, fz, rim, number, kind, bits);
                this.put(ax, ay, az, depthAt(ax, ay, az), fx, fy, fz, 0, number, kind, bits);
                this.put(bx, by, bz, depthAt(bx, by, bz), fx, fy, fz, 0, number, kind, bits);
            }
        });
    }
    finish(): THREE.BufferGeometry {
        const { room } = this, geometry = new THREE.BufferGeometry();
        const stones = new THREE.BufferAttribute(this.stones, 4);
        stones.gpuType = THREE.IntType;
        geometry.setAttribute('aPlace', new THREE.BufferAttribute(this.places, 4));
        geometry.setAttribute('aFace', new THREE.BufferAttribute(this.faces, 4, true));
        geometry.setAttribute('aRim', new THREE.BufferAttribute(this.rims, 1));
        geometry.setAttribute('aStone', stones);
        geometry.setDrawRange(0, room);
        return geometry;
    }
    private put(x: number, y: number, z: number, depth: number, nx: number, ny: number, nz: number, rim: number, number: number, kind: number, bits: number): void {
        const at = this.count++, four = at * 4;
        this.places[four] = x;
        this.places[four + 1] = y;
        this.places[four + 2] = z;
        this.places[four + 3] = depth;
        this.faces[four] = Math.round(nx * 127);
        this.faces[four + 1] = Math.round(ny * 127);
        this.faces[four + 2] = Math.round(nz * 127);
        this.rims[at] = rim;
        this.stones[four] = number & 255;
        this.stones[four + 1] = number >> 8;
        this.stones[four + 2] = kind;
        this.stones[four + 3] = bits;
    }
}
function hashOf(value: number): number {
    return (Math.imul(value + 11, 0x9e3779b1) >>> 0) / 0xffffffff;
}
