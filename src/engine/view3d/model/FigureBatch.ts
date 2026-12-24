import * as THREE from 'three';
import { createSolidMesh, skipMeasuring, type SolidMaterial } from '../material/SolidMaterial';
import type { Figure } from './Figure';
import type { LoadedPack } from './ModelLibrary';
import type { Range } from './ModelPack';
const FLOATS = 24;
const FIRST_ROOM = 8;
const FIELDS = ['aPlace', 'aTurn', 'aWear', 'aLook', 'aMore', 'aSway'];
/** Steps of two values that share a number: small enough for the eye, and few enough that a slow change is no work in every frame. */
const COARSE = 128;
const FINE = 64;
/** @param first 0..1.99, or less than 0 @param second 0..1 */
export function packShares(first: number, second: number): number {
    return first < 0 ? -1 : Math.min(255, Math.round(first * COARSE)) + Math.min(FINE - 1, Math.round(second * (FINE - 1))) / FINE;
}
/** All visible figures of one model in one state: a single draw call. */
export class FigureBatch {
    readonly mesh: THREE.Mesh;
    /** Figures of this frame. */
    count = 0;
    private room = 0;
    private values = new Float32Array(0);
    private buffer!: THREE.InstancedInterleavedBuffer;
    private hasChanged = false;
    private lastCount = 0;
    /** Was it cut out of another model? */
    private readonly isPiece: boolean;
    constructor(private readonly source: LoadedPack, private range: Range, material: SolidMaterial, castsShadow = true) {
        this.isPiece = !!source.base;
        this.mesh = createSolidMesh(new THREE.BufferGeometry(), material, castsShadow);
        this.reserve(FIRST_ROOM);
    }
    begin(): void {
        this.count = 0;
    }
    /**
     * @param slot First part in the pose texture
     * @param hasLine Is there a dark line around it?
     */
    push(figure: Figure, slot: number, hasLine = true): void {
        if (this.count === this.room) {
            this.reserve(this.room * 2);
        }
        const { place, turn, sway } = figure;
        let at = this.count++ * FLOATS;
        at = this.put(at, place.x, place.y, place.z, figure.scale);
        at = this.put(at, turn.x, turn.y, turn.z, turn.w);
        at = this.put(at, figure.rust, figure.soot, figure.mud, packShares(figure.snow, figure.ice));
        at = this.put(at, figure.team, hasLine ? figure.id : 0, figure.flash, this.isPiece ? packShares(figure.heat, figure.eaten) : figure.built);
        at = this.put(at, figure.opacity, figure.hasPower ? 1 : 0, slot, packShares(figure.wet, figure.dust));
        sway ? this.put(at, sway.x, sway.y, sway.z, sway.w) : this.put(at, 0, 0, 0, 0);
    }
    /** Hands over what has changed since the last frame. */
    end(): void {
        const { mesh, count, buffer } = this;
        if (this.hasChanged) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * FLOATS);
            buffer.needsUpdate = true;
            this.hasChanged = false;
        }
        if (count !== this.lastCount) {
            (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.lastCount = count;
        }
        mesh.visible = count > 0;
    }
    setRange(range: Range): void {
        this.range = range;
        this.mesh.geometry.setDrawRange(...range);
    }
    /** Shared vertices leave the graphics card too and come back when they are needed. */
    dispose(): void {
        this.mesh.geometry.dispose();
        this.mesh.removeFromParent();
    }
    private put(at: number, a: number, b: number, c: number, d: number): number {
        const { values } = this;
        // The array rounds, so compare what it holds.
        const x = Math.fround(a), y = Math.fround(b), z = Math.fround(c), w = Math.fround(d);
        if (values[at] !== x || values[at + 1] !== y || values[at + 2] !== z || values[at + 3] !== w) {
            values[at] = x;
            values[at + 1] = y;
            values[at + 2] = z;
            values[at + 3] = w;
            this.hasChanged = true;
        }
        return at + 4;
    }
    private reserve(room: number): void {
        const values = new Float32Array(room * FLOATS);
        values.set(this.values);
        this.values = values;
        this.room = room;
        this.buffer = new THREE.InstancedInterleavedBuffer(values, FLOATS, 1);
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        const geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
        geometry.setIndex(this.source.index);
        for (const [name, attribute] of Object.entries(this.source.attributes)) {
            geometry.setAttribute(name, attribute);
        }
        FIELDS.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
        geometry.setDrawRange(...this.range);
        geometry.instanceCount = this.lastCount;
        const old = this.mesh.geometry;
        // The vertices are shared with other batches and must not go with it.
        old.setIndex(null);
        Object.keys(this.source.attributes).forEach((name) => old.deleteAttribute(name));
        old.dispose();
        this.mesh.geometry = geometry;
        this.hasChanged = true;
    }
}
