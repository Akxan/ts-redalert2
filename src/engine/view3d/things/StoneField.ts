import * as THREE from 'three';
import { TextureParts } from '@/engine/gfx/TextureParts';
import { RockSort } from '@/engine/vfx/breach/fall/breakBoulder';
import type { StoneStage } from '@/engine/vfx/breach/fall/RockFall';
import type { Stone } from '@/engine/vfx/breach/fall/Stone';
import type { StoneBody } from '@/engine/vfx/breach/fall/StoneBody';
import { createSolidMesh, SolidMaterial } from '../material/SolidMaterial';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
import { SORT_SHIFT, STONE_FRAGMENT_SHADER, STONE_VERTEX_SHADER, STONES_PER_ROW } from './stoneShader';
const ROWS = 48;
/** Stones at once, on all of the map: twenty cliffs of three cells within a minute, or a nuclear strike on a long one. */
const MOST = STONES_PER_ROW * ROWS;
/** Two texels for each: its turn; its way, and in one number snow, soot and dust. */
const FLOATS = 8;
/** Numbers in one row of the texture, which is sent as a whole when one of its stones moves. */
const ROW = STONES_PER_ROW * FLOATS;
/** World units from the middle to the furthest corner from which on a stone has a dark line around it. */
const LINED = 15;
/** Where an effect can put solid things of its own, and the values that all their shaders share. */
export interface SolidStage {
    readonly group: THREE.Group;
    readonly uniforms: ViewUniforms;
    /** Changes a new material for this place, where the light does not come afterwards for the whole picture. */
    finish?(material: SolidMaterial): void;
}
/** Below the ground this far there is nothing but rock, in world units. */
const ROCK_ONLY = 1000;
type HeightAt = (x: number, z: number) => number;
/** Stones that broke off together. */
interface Pile {
    mesh: THREE.Mesh;
    /** Where the corners of each stone begin, and at last their number. */
    starts: number[];
}
/** Stones cut out of the rock, as solid things of the 3D view. All that broke off at once are a single mesh. */
export class StoneField implements StoneStage {
    private readonly data = new Float32Array(MOST * FLOATS);
    private readonly texture = new THREE.DataTexture(this.data, STONES_PER_ROW * 2, ROWS, THREE.RGBAFormat, THREE.FloatType);
    private readonly material: SolidMaterial;
    private readonly parts = new TextureParts(this.texture);
    /** 1 for each row that has changed since the texture was sent. */
    private readonly rows = new Uint8Array(ROWS);
    private readonly meshes = new Map<number, Pile>();
    /** The pile that each stone is in. */
    private readonly piles: (Pile | undefined)[] = Array(MOST).fill(undefined);
    constructor(private readonly stage: SolidStage) {
        const { uClimate, uPixel3 } = stage.uniforms, { texture } = this, { onUpdate } = texture;
        texture.onUpdate = (sent) => {
            onUpdate?.(sent);
            this.rows.fill(0);
        };
        this.material = new SolidMaterial({ vertex: STONE_VERTEX_SHADER, fragment: STONE_FRAGMENT_SHADER, uniforms: { uClimate, uPixel3, uStones: { value: this.texture } } });
        stage.finish?.(this.material);
        // Drawn from the beginning, though nobody sees it: the graphics card shall not build the shader when the first cliff falls.
        const first = createSolidMesh(new Mould(3).finish(), this.material);
        this.meshes.set(-1, { mesh: first, starts: [0] });
        stage.group.add(first);
    }
    add(stones: readonly Stone[], topAt: HeightAt, sort = RockSort.Cliff): number {
        const first = this.findRoom(stones.length);
        if (first < 0) {
            return -1;
        }
        const mould = new Mould(stones.reduce((sum, stone) => sum + stone.reduce((corners, { points }) => corners + points.length, 0), 0)), starts = [0];
        stones.forEach((stone, i) => {
            mould.add(stone, first + i, topAt, sort);
            starts.push(mould.size);
            this.hide(first + i);
        });
        const mesh = createSolidMesh(mould.finish(), this.material);
        mould.measure(mesh.geometry.boundingSphere!);
        mesh.frustumCulled = true;
        this.stage.group.add(mesh);
        this.take(first, { mesh, starts });
        return first;
    }
    place(stone: number, { x, y, z, qx, qy, qz, qw, homeX, homeY, homeZ, soot, dust, snow, reach, parts }: StoneBody): void {
        const { data } = this, at = stone * FLOATS;
        const ax = qy * homeZ - qz * homeY + qw * homeX, ay = qz * homeX - qx * homeZ + qw * homeY, az = qx * homeY - qy * homeX + qw * homeZ;
        data[at] = qx;
        data[at + 1] = qy;
        data[at + 2] = qz;
        data[at + 3] = qw;
        data[at + 4] = x - homeX - 2 * (qy * az - qz * ay);
        data[at + 5] = y - homeY - 2 * (qz * ax - qx * az);
        data[at + 6] = z - homeZ - 2 * (qx * ay - qy * ax);
        data[at + 7] = Math.round(Math.min(1, snow) * 63) * 256 + Math.round(Math.min(1, soot) * 127) + (parts.length > 1 ? 0 : 128) + Math.min(0.996, dust);
        this.send(stone);
        const sphere = this.piles[stone]?.mesh.geometry.boundingSphere;
        if (sphere) {
            const { center } = sphere, dx = x - center.x, dy = y - center.y, dz = z - center.z, far = dx * dx + dy * dy + dz * dz, least = sphere.radius - reach;
            if (least < 0 || far > least * least) {
                sphere.radius = Math.sqrt(far) + reach;
            }
        }
    }
    hide(stone: number): void {
        this.data.fill(0, stone * FLOATS, stone * FLOATS + 4);
        this.send(stone);
    }
    release(first: number): void {
        const pile = this.meshes.get(first);
        if (!pile) {
            return;
        }
        this.meshes.delete(first);
        this.piles.fill(undefined, first, first + pile.starts.length - 1);
        pile.mesh.removeFromParent();
        pile.mesh.geometry.dispose();
    }
    pack(first: number, kept: readonly number[]): number {
        const pile = this.meshes.get(first)!, { mesh, starts } = pile, old = mesh.geometry, turns = kept.map((stone) => this.data.slice(stone * FLOATS, (stone + 1) * FLOATS));
        // Its own place is free by now, and one further to the front leaves no gaps that are too small for a wall.
        this.meshes.delete(first);
        this.piles.fill(undefined, first, first + starts.length - 1);
        const to = this.findRoom(kept.length), begins = [0], geometry = new THREE.BufferGeometry();
        kept.forEach((stone, i) => begins.push(begins[i] + starts[stone - first + 1] - starts[stone - first]));
        for (const [name, attribute] of Object.entries(old.attributes) as [string, THREE.BufferAttribute][]) {
            const { array, itemSize, normalized, gpuType } = attribute, copy = new (array.constructor as Uint8ArrayConstructor)(begins[kept.length] * itemSize);
            kept.forEach((stone, i) => copy.set(array.subarray(starts[stone - first] * itemSize, starts[stone - first + 1] * itemSize) as Uint8Array, begins[i] * itemSize));
            const packed = new THREE.BufferAttribute(copy, itemSize, normalized);
            packed.gpuType = gpuType;
            geometry.setAttribute(name, packed);
        }
        const { array } = geometry.attributes.aStone;
        kept.forEach((_, i) => {
            for (let corner = begins[i]; corner < begins[i + 1]; corner++) {
                array[corner * 4] = (to + i) & 255;
                array[corner * 4 + 1] = (to + i) >> 8;
            }
            this.data.set(turns[i], (to + i) * FLOATS);
            this.send(to + i);
        });
        geometry.setDrawRange(0, begins[kept.length]);
        geometry.boundingSphere = old.boundingSphere;
        mesh.geometry = geometry;
        old.dispose();
        this.take(to, { mesh, starts: begins });
        return to;
    }
    /** The graphics card has forgotten everything. */
    invalidate(): void {
        this.parts.sendAll();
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
        for (const [other, { starts }] of taken) {
            if (other - first >= count) {
                break;
            }
            first = other + starts.length - 1;
        }
        return count && first + count <= MOST ? first : -1;
    }
    private take(first: number, pile: Pile): void {
        this.meshes.set(first, pile);
        this.piles.fill(pile, first, first + pile.starts.length - 1);
    }
    private send(stone: number): void {
        const row = Math.floor(stone / STONES_PER_ROW);
        if (!this.rows[row]) {
            this.rows[row] = 1;
            this.parts.add(row * ROW, ROW);
        }
    }
}
/** Turns stones into triangles. */
class Mould {
    private readonly places: Float32Array;
    private readonly faces: Int8Array;
    private readonly rims: Float32Array;
    private readonly stones: Uint8Array;
    /** Corners until now. */
    size = 0;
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
        // By its place in the rock, so that it looks the same when it gets another number.
        const own = Math.round(ox * 7 + oy * 31 + oz * 13);
        stone.forEach(({ points, nx, ny, nz, coat }, n) => {
            const count = points.length / 3, luck = hashOf(own * 31 + n);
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
            const depthAt = (px: number, py: number, pz: number) => Math.min(ROCK_ONLY, topAt(px, pz) - py);
            const bits = (reach > LINED * 2 ? 1 : 0) | Math.floor(luck * 127) << 1, kind = coat | sort << SORT_SHIFT;
            for (let i = 0; i < points.length; i += 3) {
                const next = (i + 3) % points.length;
                const ax = points[i], ay = points[i + 1], az = points[i + 2], bx = points[next], by = points[next + 1], bz = points[next + 2];
                this.put(x, y, z, depthAt(x, y, z), nx, ny, nz, rim, number, kind, bits);
                this.put(ax, ay, az, depthAt(ax, ay, az), nx, ny, nz, 0, number, kind, bits);
                this.put(bx, by, bz, depthAt(bx, by, bz), nx, ny, nz, 0, number, kind, bits);
            }
        });
    }
    /** @param sphere Gets everything into it, with the stones where they were in the rock */
    measure(sphere: THREE.Sphere): void {
        const { places, size } = this, low = new THREE.Vector3(Infinity, Infinity, Infinity), high = low.clone().negate();
        for (let i = 0; i < size * 4; i += 4) {
            low.set(Math.min(low.x, places[i]), Math.min(low.y, places[i + 1]), Math.min(low.z, places[i + 2]));
            high.set(Math.max(high.x, places[i]), Math.max(high.y, places[i + 1]), Math.max(high.z, places[i + 2]));
        }
        sphere.center.addVectors(low, high).multiplyScalar(0.5);
        sphere.radius = low.distanceTo(high) / 2;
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
        const at = this.size++, four = at * 4;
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
