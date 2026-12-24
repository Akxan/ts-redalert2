import * as THREE from 'three';
import { createSolidMesh, type SolidMaterial } from '../../material/SolidMaterial';
import type { Figure } from '../../model/Figure';
import { FigureBatch } from '../../model/FigureBatch';
import type { LoadedModel, LoadedPack, Painted } from '../../model/ModelLibrary';
import type { Level } from '../../model/ModelPack';
import type { PoseTexture } from '../../model/PoseTexture';
/** Draws the figures that go up in blocks or come down. One sees into them, so they have materials of their own. */
export class SiteFigures {
    /** By model and state. */
    private readonly batches = new Map<LoadedModel, Map<string, FigureBatch>>();
    private readonly materials = new Map<LoadedPack, SolidMaterial>();
    private readonly first: SolidMaterial;
    private readonly blank: THREE.Mesh;
    /** @param group Belongs into the scene of the solid things @param picture Any one */
    constructor(private readonly group: THREE.Group, private readonly poses: PoseTexture, picture: THREE.Texture,
        private readonly createMaterial: (painted: Painted) => SolidMaterial) {
        // The shader is made ready with all others, not when the first building is placed.
        this.first = createMaterial({ picture });
        this.blank = createSolidMesh(new THREE.BufferGeometry(), this.first);
        this.blank.visible = false;
        group.add(this.blank);
    }
    /** @param slot First part in the pose texture @param state One that the model has @param level How fine it is drawn */
    push(figure: Figure, slot: number, state: string, level: Level): void {
        const { model, work } = figure;
        if (!work) {
            return;
        }
        if (work.slot < 0) {
            work.slot = this.poses.allocate(model.def.parts.length);
            work.needsUpload = true;
        }
        if (work.needsUpload) {
            this.poses.write(work.slot, work.values);
            work.needsUpload = false;
        }
        // Tells the shader where that is. For everybody else it is unfinished, as before.
        figure.built = -1 - work.slot;
        this.getBatch(model, state, level).push(figure, slot);
    }
    /** All figures of this frame are there. */
    end(): void {
        for (const states of this.batches.values()) {
            for (const batch of states.values()) {
                batch.end();
                batch.begin();
            }
        }
    }
    /** A figure is complete, or gone. */
    release(figure: Figure): void {
        const { work, model } = figure;
        if (work && work.slot >= 0) {
            this.poses.release(work.slot, model.def.parts.length);
        }
        figure.work = undefined;
        figure.built = 1;
    }
    dispose(): void {
        this.batches.forEach((states) => states.forEach((batch) => batch.dispose()));
        this.batches.clear();
        this.materials.forEach((material) => material.dispose());
        this.materials.clear();
        this.blank.geometry.dispose();
        this.first.dispose();
    }
    private getBatch(model: LoadedModel, state: string, level: Level): FigureBatch {
        const { batches, materials, group } = this, { source } = model, range = model.range(state, level);
        let states = batches.get(model);
        if (!states) {
            batches.set(model, (states = new Map()));
        }
        let batch = states.get(state);
        if (!batch) {
            let material = materials.get(source);
            if (!material) {
                materials.set(source, (material = this.createMaterial(source)));
            }
            states.set(state, (batch = new FigureBatch(source, range, material, model.range(state, 'core'))));
            group.add(batch.mesh);
        }
        else {
            batch.setRange(range);
        }
        return batch;
    }
}
