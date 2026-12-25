import * as THREE from 'three';
import { createSolidMesh, type SolidMaterial } from '../../material/SolidMaterial';
/** Something out of a field of ore that is not in its place there. Whoever has it moves it and calls `LooseThings.change`. */
export class LooseThing<Look> {
    /** Of its origin in the world, and how it is turned. */
    readonly place = new THREE.Vector3();
    readonly turn = new THREE.Quaternion();
    /** What the weather has left on it, 0..1. */
    snow = 0;
    dust = 0;
    /** Its number among those that are drawn, -1 if it is not. */
    slot = -1;
    /** @param look What makes it this one and no other */
    constructor(readonly look: Look) { }
}
/** All of one kind that fly, roll, ride on a miner or lie about: one draw call, with the shader of those that are still in the field. */
export abstract class LooseThings<Look> {
    readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
    protected readonly numbers: THREE.InstancedInterleavedBuffer;
    private readonly things: LooseThing<Look>[] = [];
    private hasChanged = false;
    /**
     * @param material That of the field with LOOSE defined
     * @param floats Numbers per thing. The first seven are its place and its turn, `aPlace` and `aTurn`
     * @param most Things at the same time. Whoever makes them has a smaller budget
     */
    constructor(private readonly material: SolidMaterial, protected readonly geometries: readonly THREE.InstancedBufferGeometry[], private readonly floats: number, private readonly most: number) {
        const numbers = this.numbers = new THREE.InstancedInterleavedBuffer(new Float32Array(most * floats), floats);
        numbers.setUsage(THREE.DynamicDrawUsage);
        for (const geometry of geometries) {
            geometry.setAttribute('aPlace', new THREE.InterleavedBufferAttribute(numbers, 3, 0));
            geometry.setAttribute('aTurn', new THREE.InterleavedBufferAttribute(numbers, 4, 3));
        }
        this.mesh = createSolidMesh(geometries[0], material) as typeof this.mesh;
        this.mesh.visible = false;
    }
    /** The numbers behind its place and its turn. */
    protected abstract write(thing: LooseThing<Look>, numbers: Float32Array, at: number, index: number): void;
    get count(): number {
        return this.things.length;
    }
    /** @returns False if there are too many, then it stays unseen */
    add(thing: LooseThing<Look>): boolean {
        if (thing.slot < 0) {
            if (this.things.length >= this.most) {
                return false;
            }
            thing.slot = this.things.push(thing) - 1;
        }
        this.hasChanged = true;
        return true;
    }
    remove(thing: LooseThing<Look>): void {
        const { things } = this, { slot } = thing;
        if (things[slot] === thing) {
            const last = things.pop()!;
            if (last !== thing) {
                things[slot] = last;
                last.slot = slot;
            }
            this.hasChanged = true;
        }
        thing.slot = -1;
    }
    /** Some of them have moved. */
    change(): void {
        this.hasChanged = true;
    }
    /** Call once per frame after everybody has moved his things. As long as all of them lie still it does nothing. */
    update(): void {
        if (!this.hasChanged) {
            return;
        }
        this.hasChanged = false;
        const { things, numbers, floats, mesh, geometries } = this, array = numbers.array as Float32Array, { length } = things;
        for (let i = 0; i < length; i++) {
            const thing = things[i], { place, turn } = thing, at = i * floats;
            array[at] = place.x;
            array[at + 1] = place.y;
            array[at + 2] = place.z;
            array[at + 3] = turn.x;
            array[at + 4] = turn.y;
            array[at + 5] = turn.z;
            array[at + 6] = turn.w;
            this.write(thing, array, at + 7, i);
        }
        mesh.visible = length > 0;
        for (const geometry of geometries) {
            geometry.instanceCount = length;
        }
        if (length) {
            this.send(numbers, length * floats);
            this.sendMore(length);
        }
    }
    dispose(): void {
        this.geometries.forEach((geometry) => geometry.dispose());
        this.material.dispose();
    }
    /** For other buffers than `numbers`. */
    protected sendMore(_count: number): void { }
    protected send(buffer: THREE.InterleavedBuffer | THREE.BufferAttribute, count: number): void {
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, count);
        buffer.needsUpdate = true;
    }
}
