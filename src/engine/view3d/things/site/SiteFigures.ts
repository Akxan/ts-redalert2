import * as THREE from 'three';
import { createSolidMesh, type SolidMaterial, type SolidShader } from '../../material/SolidMaterial';
import type { Figure } from '../../model/Figure';
import { FigureBatch } from '../../model/FigureBatch';
import type { LoadedModel, LoadedPack } from '../../model/ModelLibrary';
import type { PoseTexture } from '../../model/PoseTexture';
const SHADER: Partial<SolidShader> = { side: THREE.DoubleSide, defines: { SITE: '' } };
/** Draws the figures that go up in blocks or come down. One sees into them, so they have materials of their own. */
export class SiteFigures {
    /** By model and state. */
    private readonly batches = new Map<LoadedModel, Map<string, FigureBatch>>();
    private readonly materials = new Map<LoadedPack, SolidMaterial>();
    private readonly first: SolidMaterial;
    private readonly blank: THREE.Mesh;
    private isSimple = false;
    /** @param group Belongs into the scene of the solid things @param picture Any one */
    constructor(private readonly group: THREE.Group, private readonly poses: PoseTexture, picture: THREE.Texture,
        private readonly createMaterial: (picture: THREE.Texture, more: Partial<SolidShader>) => SolidMaterial) {
        // The shader is made ready with all others, not when the first building is placed.
        this.first = createMaterial(picture, SHADER);
        this.blank = createSolidMesh(new THREE.BufferGeometry(), this.first);
        this.blank.visible = false;
        group.add(this.blank);
    }
    /** @param slot First part in the pose texture @param state One that the model has */
    push(figure: Figure, slot: number, state: string): void {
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
        this.getBatch(model, state).push(figure, slot);
    }
    /** All figures of this frame are there. @param isSimple Only the big shapes of the models are drawn */
    end(isSimple: boolean): void {
        const { batches } = this;
        if (isSimple !== this.isSimple) {
            this.isSimple = isSimple;
            batches.forEach((states, model) => states.forEach((batch, state) => batch.setRange(model.range(state, isSimple ? 'core' : 'detail'))));
        }
        for (const states of batches.values()) {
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
    private getBatch(model: LoadedModel, state: string): FigureBatch {
        const { batches, materials, group } = this, { source } = model;
        let states = batches.get(model);
        if (!states) {
            batches.set(model, (states = new Map()));
        }
        let batch = states.get(state);
        if (!batch) {
            let material = materials.get(source);
            if (!material) {
                materials.set(source, (material = this.createMaterial(source.picture, SHADER)));
            }
            states.set(state, (batch = new FigureBatch(source, model.range(state, this.isSimple ? 'core' : 'detail'), material)));
            group.add(batch.mesh);
        }
        return batch;
    }
}
