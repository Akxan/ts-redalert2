import * as THREE from 'three';
import { createSolidMesh, skipMeasuring, type SolidMaterial } from '../material/SolidMaterial';
import { signTurn } from '../model/afloat';
import type { Figure } from '../model/Figure';
import { packShares, packSoot } from '../model/figureNumbers';
import type { LoadedModel, LoadedPack, Painted } from '../model/ModelLibrary';
import type { Level, Range } from '../model/ModelPack';
import { packSickness } from '../model/sicknessShader';
import type { AfterImage, Phase } from './Phase';
import { PHASE_FIELDS } from './phase.glsl';
const FIELDS = ['aPlace', 'aTurn', 'aWear', 'aLook', 'aMore', ...PHASE_FIELDS];
const FLOATS = FIELDS.length * 4;
const FIRST_ROOM = 4;
/** After-images are slices of light without a line around them. */
const NO_LINE = 0;
function put(values: Float32Array, at: number, a: number, b: number, c: number, d: number): number {
    values[at] = a;
    values[at + 1] = b;
    values[at + 2] = c;
    values[at + 3] = d;
    return at + 4;
}
/** Figures of one model in one state that are on their way through time. They change in every frame, but only for some seconds. */
export class PhaseBatch {
    readonly mesh: THREE.Mesh;
    private count = 0;
    private room = 0;
    private values = new Float32Array(0);
    private buffer!: THREE.InstancedInterleavedBuffer;
    constructor(private readonly source: LoadedPack, material: SolidMaterial) {
        this.mesh = createSolidMesh(new THREE.BufferGeometry(), material);
        this.reserve(FIRST_ROOM);
    }
    begin(): void {
        this.count = 0;
    }
    push(figure: Figure, phase: Phase, slot: number, number: number, image?: AfterImage): void {
        if (this.count === this.room) {
            this.reserve(this.room * 2);
        }
        signTurn(figure);
        const { values } = this, { x, y, z } = image?.place ?? figure.place, turn = image?.turn ?? figure.turn, { core, span } = phase;
        let at = this.count++ * FLOATS;
        at = put(values, at, x, y, z, figure.scale);
        at = put(values, at, turn.x, turn.y, turn.z, turn.w);
        at = put(values, at, figure.rust, packSoot(figure), figure.mud, packShares(figure.snow, figure.ice));
        at = put(values, at, figure.team, number, figure.flash, figure.built);
        // The view shows things that are out of time as if they were made of glass. These fall into cubes instead.
        at = put(values, at, 1, (figure.hasPower ? 1 : 0) + packSickness(figure), slot, packShares(figure.wet, figure.dust));
        at = put(values, at, image ? 0 : phase.gone, phase.cube, phase.seed, image?.strength ?? 0);
        at = put(values, at, phase.charge, phase.frost, phase.glare, 0);
        at = put(values, at, core.x, core.y, core.z, 0);
        put(values, at, span.x, span.y, span.z, 0);
    }
    end(range: Range): void {
        const { mesh, count, buffer } = this;
        mesh.visible = count > 0;
        if (count) {
            const geometry = mesh.geometry as THREE.InstancedBufferGeometry;
            geometry.setDrawRange(...range);
            geometry.instanceCount = count;
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * FLOATS);
            buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        this.mesh.removeFromParent();
    }
    private reserve(room: number): void {
        const values = new Float32Array(room * FLOATS), { source, mesh } = this;
        values.set(this.values);
        this.values = values;
        this.room = room;
        this.buffer = new THREE.InstancedInterleavedBuffer(values, FLOATS, 1);
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        const geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
        geometry.setIndex(source.index);
        for (const [name, attribute] of Object.entries(source.attributes)) {
            geometry.setAttribute(name, attribute);
        }
        FIELDS.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
        const old = mesh.geometry;
        // The vertices are shared with other batches and must not go with it.
        old.setIndex(null);
        Object.keys(source.attributes).forEach((name) => old.deleteAttribute(name));
        old.dispose();
        mesh.geometry = geometry;
    }
}
interface Known {
    readonly batch: PhaseBatch;
    readonly model: LoadedModel;
    readonly state: string;
    /** What of the model is drawn in this frame. */
    range: Range;
}
/** Draws all figures that are on their way through time, see `Phase`. Costs nothing while there are none. */
export class PhasedFigures {
    private readonly known: Known[] = [];
    private readonly materials = new Map<THREE.Texture, SolidMaterial>();
    private isBusy = false;
    /**
     * @param group What is drawn goes in there
     * @param createMaterial Of models with the picture of a pack, with the define PHASE
     */
    constructor(private readonly group: THREE.Group, private readonly createMaterial: (painted: Painted) => SolidMaterial) { }
    begin(): void {
        if (this.isBusy) {
            this.known.forEach(({ batch }) => batch.begin());
        }
    }
    /** @param number For the line around it, 0 = none @param level How fine it is drawn */
    push(figure: Figure, phase: Phase, slot: number, state: string, number: number, level: Level): void {
        const { batch } = this.find(figure.model, state, level);
        this.isBusy = true;
        if (figure.isInView && phase.gone < 1) {
            batch.push(figure, phase, slot, number);
        }
        for (const image of phase.images) {
            batch.push(figure, phase, slot, NO_LINE, image);
        }
    }
    end(): void {
        if (this.isBusy) {
            this.isBusy = false;
            for (const { batch, range } of this.known) {
                batch.end(range);
                this.isBusy ||= batch.mesh.visible;
            }
        }
    }
    dispose(): void {
        this.known.forEach(({ batch }) => batch.dispose());
        this.known.length = 0;
        this.materials.forEach((material) => material.dispose());
        this.materials.clear();
    }
    private find(model: LoadedModel, state: string, level: Level): Known {
        const range = model.range(state, level);
        for (const known of this.known) {
            if (known.model === model && known.state === state) {
                known.range = range;
                return known;
            }
        }
        const { source } = model;
        let material = this.materials.get(source.picture);
        if (!material) {
            this.materials.set(source.picture, (material = this.createMaterial(source.base ?? source.twin ?? source)));
        }
        const known: Known = { batch: new PhaseBatch(source, material), model, state, range };
        this.known.push(known);
        this.group.add(known.batch.mesh);
        return known;
    }
}
