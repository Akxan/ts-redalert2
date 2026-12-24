import * as THREE from 'three';
import { skipMeasuring } from '../material/SolidMaterial';
import type { LoadedPack } from './ModelLibrary';
import { Room } from './Room';
/** Room at first. It doubles whenever something does not fit in. */
const VERTICES = 4096;
const CORNERS = 16384;
interface Place {
    vertex: number;
    vertices: number;
    corner: number;
    corners: number;
}
/**
 * Shapes that are made during the match and have buffers of their own, such as the marks of hits. Here they lie one behind the other
 * in buffers for all of them: that is what it takes to draw them with one call. All must be made of the same kind of numbers.
 */
export class SharedShapes {
    /** Another one after `add()` has had to make more room. */
    geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
    private readonly places = new Map<LoadedPack, Place>();
    private readonly vertices = new Room(VERTICES);
    private readonly corners = new Room(CORNERS);
    private vertexCount = VERTICES;
    private cornerCount = CORNERS;
    constructor(sample: LoadedPack) {
        this.geometry = this.createGeometry(sample.attributes);
    }
    get size(): number {
        return this.places.size;
    }
    /** @returns The number of its first corner */
    add(source: LoadedPack): number {
        const known = this.places.get(source);
        if (known) {
            return known.corner;
        }
        const { attributes, index } = source, vertices = attributes.position.count, corners = index.count;
        let vertex = this.vertices.take(vertices), corner = this.corners.take(corners);
        while (vertex < 0 || corner < 0) {
            this.grow(vertex < 0, corner < 0);
            vertex = vertex < 0 ? this.vertices.take(vertices) : vertex;
            corner = corner < 0 ? this.corners.take(corners) : corner;
        }
        for (const [name, { array, itemSize }] of Object.entries(attributes)) {
            const target = this.geometry.getAttribute(name) as THREE.BufferAttribute;
            target.array.set(array, vertex * itemSize);
            target.addUpdateRange(vertex * itemSize, vertices * itemSize);
            target.needsUpdate = true;
        }
        const target = this.geometry.index!;
        for (let i = 0; i < corners; i++) {
            target.array[corner + i] = index.array[i] + vertex;
        }
        target.addUpdateRange(corner, corners);
        target.needsUpdate = true;
        this.places.set(source, { vertex, vertices, corner, corners });
        return corner;
    }
    remove(source: LoadedPack): void {
        const place = this.places.get(source);
        if (place) {
            this.places.delete(source);
            this.vertices.give(place.vertex, place.vertices);
            this.corners.give(place.corner, place.corners);
        }
    }
    dispose(): void {
        this.geometry.dispose();
    }
    private grow(needsVertices: boolean, needsCorners: boolean): void {
        if (needsVertices) {
            this.vertices.grow((this.vertexCount *= 2));
        }
        if (needsCorners) {
            this.corners.grow((this.cornerCount *= 2));
        }
        const old = this.geometry, geometry = (this.geometry = this.createGeometry(old.attributes as Record<string, THREE.BufferAttribute>));
        for (const [name, { array }] of Object.entries(old.attributes)) {
            (geometry.getAttribute(name) as THREE.BufferAttribute).array.set(array);
        }
        geometry.index!.array.set(old.index!.array);
        old.dispose();
    }
    private createGeometry(attributes: Record<string, THREE.BufferAttribute>): THREE.InstancedBufferGeometry {
        const geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
        for (const [name, { array, itemSize, normalized, gpuType }] of Object.entries(attributes)) {
            const attribute = new THREE.BufferAttribute(new (array.constructor as Float32ArrayConstructor)(this.vertexCount * itemSize), itemSize, normalized);
            attribute.gpuType = gpuType;
            geometry.setAttribute(name, attribute.setUsage(THREE.DynamicDrawUsage));
        }
        geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(this.cornerCount), 1).setUsage(THREE.DynamicDrawUsage));
        geometry.instanceCount = 0;
        return geometry;
    }
}
