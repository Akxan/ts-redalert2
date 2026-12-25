import * as THREE from 'three';
import { createSolidMesh, skipMeasuring, type SolidMaterial } from '../material/SolidMaterial';
import type { Figure } from './Figure';
import { writeFigure } from './figureNumbers';
import type { LoadedPack } from './ModelLibrary';
import type { Range } from './ModelPack';
import type { PoseTexture } from './PoseTexture';
/** Corners in one draw call: all pieces of the wrecks of one kind in a normal battle. */
const ROOM = 32768;
/** The numbers of a piece take the place of two parts in their texture, and leave a little of it empty. */
const PARTS = 2;
const FLOATS = 24;
/** Corners that a draw call needs at least to be one. */
const SAMPLE_ROOM = 6;
/** Where a piece lies in its heap, and what the graphics card knows of it. */
interface Place {
    block: Block;
    first: number;
    count: number;
    /** First part of its numbers. */
    row: number;
    numbers: Float32Array;
    isShown: boolean;
}
/**
 * All pieces that were cut out of the models of one pack, in as few draw calls as possible. Every one of them has a shape of its own, so that
 * they cannot be drawn as copies of each other: their corners lie one behind the other in shared buffers, and each corner knows the row
 * of the texture where the place and the look of its piece are.
 */
export class PieceHeap {
    private readonly blocks: Block[] = [];
    private readonly places = new Map<Figure, Place>();
    /** @param rows Texture with the numbers of the pieces, shared by all heaps */
    constructor(private readonly material: SolidMaterial, private readonly group: THREE.Group, private readonly rows: PoseTexture) { }
    get isEmpty(): boolean {
        return !this.places.size;
    }
    /** Draw calls without those of the shadows. */
    get calls(): number {
        return this.blocks.length;
    }
    has(figure: Figure): boolean {
        return this.places.has(figure);
    }
    /** @param range Corners of the piece in its pack */
    add(figure: Figure, source: LoadedPack, [start, count]: Range): void {
        let first = -1, block = this.blocks.find((known) => (first = known.take(count)) >= 0);
        if (!block) {
            block = new Block(this.material, Math.max(ROOM, count));
            first = block.take(count);
            this.blocks.push(block);
            this.group.add(block.mesh);
        }
        const row = this.rows.allocate(PARTS), numbers = new Float32Array(FLOATS);
        block.write(first, source, start, count, row);
        this.places.set(figure, { block, first, count, row, numbers, isShown: false });
        this.rows.write(row, numbers);
    }
    /**
     * @param isShown Can it or its shadow be seen?
     * @returns False if it does not lie here
     */
    update(figure: Figure, isShown: boolean, hasLine: boolean): boolean {
        const place = this.places.get(figure);
        if (!place) {
            return false;
        }
        const { numbers, row } = place;
        if (isShown) {
            if (writeFigure(numbers, 0, figure, 0, hasLine, true) || !place.isShown) {
                this.rows.write(row, numbers);
            }
        }
        else if (place.isShown) {
            // Without a size it is not drawn. The other numbers stay, so that it comes back at once.
            const { 3: size } = numbers;
            numbers[3] = 0;
            this.rows.write(row, numbers);
            numbers[3] = size;
        }
        place.isShown = isShown;
        return true;
    }
    remove(figure: Figure): void {
        const place = this.places.get(figure);
        if (!place) {
            return;
        }
        const { block, first, count, row, numbers } = place;
        this.places.delete(figure);
        // Its corners stay where they are until others take their room. What they look up there must not be seen meanwhile.
        block.write(first, undefined, 0, count, row);
        numbers.fill(0);
        this.rows.write(row, numbers);
        this.rows.release(row, PARTS);
        block.give(first, count);
        if (block.isEmpty) {
            this.blocks.splice(this.blocks.indexOf(block), 1);
            block.dispose();
        }
    }
    dispose(): void {
        for (const figure of [...this.places.keys()]) {
            this.remove(figure);
        }
    }
}
/** An empty heap that stays hidden. It lies in memory like a real one, but is small. */
export function createHeapSample(material: SolidMaterial): { mesh: THREE.Mesh; dispose(): void } {
    return new Block(material, SAMPLE_ROOM);
}
/** The corners of many pieces in one geometry. */
class Block {
    readonly mesh: THREE.Mesh;
    private readonly position: Int16Array;
    private readonly parts: Uint8Array;
    private readonly normals: Int8Array;
    private readonly texels: Float32Array;
    private readonly attributes: THREE.BufferAttribute[];
    /** Free room, from the first to the last. */
    private readonly holes: { first: number; count: number }[];
    constructor(material: SolidMaterial, private readonly room: number) {
        this.position = new Int16Array(room * 4);
        this.parts = new Uint8Array(room * 4);
        this.normals = new Int8Array(room * 4);
        this.texels = new Float32Array(room * 2);
        this.holes = [{ first: 0, count: room }];
        const position = new THREE.BufferAttribute(this.position, 4), aPart = new THREE.BufferAttribute(this.parts, 4);
        const aNormal = new THREE.BufferAttribute(this.normals, 4, true), aTexel = new THREE.BufferAttribute(this.texels, 2);
        aPart.gpuType = THREE.IntType;
        this.attributes = [position, aPart, aNormal, aTexel];
        this.attributes.forEach((attribute) => attribute.setUsage(THREE.DynamicDrawUsage));
        const geometry = skipMeasuring(new THREE.BufferGeometry());
        Object.entries({ position, aPart, aNormal, aTexel }).forEach(([name, attribute]) => geometry.setAttribute(name, attribute));
        geometry.setDrawRange(0, 0);
        this.mesh = createSolidMesh(geometry, material);
    }
    get isEmpty(): boolean {
        return this.holes[0]?.count === this.room;
    }
    /** @returns The first of so many free corners, -1 if there is no room for them */
    take(count: number): number {
        const index = this.holes.findIndex((hole) => hole.count >= count);
        if (index < 0) {
            return -1;
        }
        const hole = this.holes[index], { first } = hole;
        hole.first += count;
        hole.count -= count;
        if (!hole.count) {
            this.holes.splice(index, 1);
        }
        this.setEnd();
        return first;
    }
    give(first: number, count: number): void {
        const { holes } = this;
        let index = holes.findIndex((hole) => hole.first > first);
        index = index < 0 ? holes.length : index;
        holes.splice(index, 0, { first, count });
        // Holes beside each other are one.
        for (const at of [index, index - 1]) {
            const hole = holes[at], next = holes[at + 1];
            if (hole && next && hole.first + hole.count === next.first) {
                hole.count += next.count;
                holes.splice(at + 1, 1);
            }
        }
        this.setEnd();
    }
    /** @param source Where the corners come from. Without it they all lie in one point, which draws nothing */
    write(first: number, source: LoadedPack | undefined, start: number, count: number, row: number): void {
        const { position, parts, normals, texels } = this;
        if (source) {
            const { attributes, index } = source, from = [attributes.position, attributes.aPart, attributes.aNormal, attributes.aTexel].map(({ array }) => array), corners = index.array;
            for (let i = 0; i < count; i++) {
                const old = corners[start + i], at = (first + i) * 4;
                for (let k = 0; k < 4; k++) {
                    position[at + k] = from[0][old * 4 + k];
                    parts[at + k] = from[1][old * 4 + k];
                    normals[at + k] = from[2][old * 4 + k];
                }
                position[at + 3] = row;
                texels[(first + i) * 2] = from[3][old * 2];
                texels[(first + i) * 2 + 1] = from[3][old * 2 + 1];
            }
        }
        else {
            position.fill(0, first * 4, (first + count) * 4);
        }
        for (const attribute of source ? this.attributes : [this.attributes[0]]) {
            attribute.addUpdateRange(first * attribute.itemSize, count * attribute.itemSize);
            attribute.needsUpdate = true;
        }
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        this.mesh.removeFromParent();
    }
    /** What lies behind the last piece is not drawn. */
    private setEnd(): void {
        const last = this.holes[this.holes.length - 1];
        const end = last && last.first + last.count === this.room ? last.first : this.room;
        this.mesh.geometry.setDrawRange(0, end);
        this.mesh.visible = end > 0;
    }
}
