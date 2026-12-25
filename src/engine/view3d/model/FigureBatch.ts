import * as THREE from 'three';
import { IRON_FIELDS } from '../material/ironShell.glsl';
import { createSolidMesh, skipMeasuring, type SolidMaterial } from '../material/SolidMaterial';
import type { Figure } from './Figure';
import { FIGURE_FLOATS, put, writeFigure } from './figureNumbers';
import type { LoadedPack } from './ModelLibrary';
import type { Range } from './ModelPack';
/** The numbers that all figures have, and how a plant leans, see `swayShader`. */
const BATCH_FLOATS = FIGURE_FLOATS + 4;
const FIRST_ROOM = 8;
const FIELDS = ['aPlace', 'aTurn', 'aWear', 'aLook', 'aMore', 'aSway'];
const shell = new Float32Array(IRON_FIELDS.length * 4);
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
    /** Is one of the figures of this frame half built or full of holes? */
    private isTorn = false;
    /** Was it cut out of another model? */
    private readonly isPiece: boolean;
    private readonly fields: readonly string[];
    /** Of one figure. */
    private readonly floats: number;
    /**
     * @param shadowRange What throws the shadow, undefined if it has none
     * @param hasIron Do shells of iron cover its figures?
     * @param isClosed Are there no holes in the picture of what throws the shadow?
     */
    constructor(private readonly source: LoadedPack, private range: Range, material: SolidMaterial, shadowRange?: Range, private readonly hasIron = false, private readonly isClosed = false) {
        this.isPiece = !!source.base;
        this.fields = hasIron ? [...FIELDS, ...IRON_FIELDS] : FIELDS;
        this.floats = this.fields.length * 4;
        this.mesh = createSolidMesh(new THREE.BufferGeometry(), material, !!shadowRange);
        if (shadowRange) {
            // The map of the shadows is too coarse for the small things.
            this.mesh.onBeforeRender = (_renderer, _scene, _camera, geometry, half) => geometry.setDrawRange(...half === material.surface ? this.range : shadowRange);
        }
        this.reserve(FIRST_ROOM);
    }
    begin(): void {
        this.count = 0;
        this.isTorn = false;
    }
    /**
     * @param slot First part in the pose texture
     * @param hasLine Is there a dark line around it?
     */
    push(figure: Figure, slot: number, hasLine = true): void {
        if (this.count === this.room) {
            this.reserve(this.room * 2);
        }
        this.isTorn ||= figure.isWithering || figure.built < 1;
        const { values } = this, { sway } = figure, at = this.count++ * this.floats;
        this.hasChanged = writeFigure(values, at, figure, slot, hasLine, this.isPiece) || this.hasChanged;
        // Only plants sway, and whoever has the place of one after it stands still.
        if (sway || values[at + FIGURE_FLOATS] || values[at + FIGURE_FLOATS + 1] || values[at + FIGURE_FLOATS + 2] || values[at + FIGURE_FLOATS + 3]) {
            this.hasChanged = (sway ? put(values, at + FIGURE_FLOATS, sway.x, sway.y, sway.z, sway.w) : put(values, at + FIGURE_FLOATS, 0, 0, 0, 0)) || this.hasChanged;
        }
        if (this.hasIron) {
            figure.iron?.write(shell, 0);
            this.hasChanged = put(values, at + BATCH_FLOATS, shell[0], shell[1], shell[2], shell[3]) || this.hasChanged;
            this.hasChanged = put(values, at + BATCH_FLOATS + 4, shell[4], shell[5], shell[6], shell[7]) || this.hasChanged;
        }
    }
    /** Hands over what has changed since the last frame. */
    end(): void {
        const { mesh, count, buffer } = this;
        if (this.hasChanged) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * this.floats);
            buffer.needsUpdate = true;
            this.hasChanged = false;
        }
        if (count !== this.lastCount) {
            (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.lastCount = count;
        }
        mesh.visible = count > 0;
        mesh.userData.isClosed = this.isClosed && !this.isTorn;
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
    private reserve(room: number): void {
        const values = new Float32Array(room * this.floats);
        values.set(this.values);
        this.values = values;
        this.room = room;
        this.buffer = new THREE.InstancedInterleavedBuffer(values, this.floats, 1);
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        const geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
        geometry.setIndex(this.source.index);
        for (const [name, attribute] of Object.entries(this.source.attributes)) {
            geometry.setAttribute(name, attribute);
        }
        this.fields.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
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
