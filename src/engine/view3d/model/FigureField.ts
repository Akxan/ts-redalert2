import * as THREE from 'three';
import type { PaletteTexture } from '../material/PaletteTexture';
import { SolidMaterial, type SolidShader } from '../material/SolidMaterial';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
import { Figure } from './Figure';
import { FigureBatch } from './FigureBatch';
import type { LoadedModel, LoadedPack, ModelLibrary } from './ModelLibrary';
import { MODEL_FRAGMENT_SHADER, MODEL_VERTEX_SHADER } from './modelShader';
import { Pose } from './Pose';
import { PoseTexture } from './PoseTexture';
import type { ViewArea } from '../camera/ViewArea';
/** How far a shadow reaches, per height of what throws it. */
const SHADOW_REACH = 1.05;
/** World units from the middle of a thing to its end at zoom 1. Of anything smaller one would see nothing but the line around it. */
const LINED = 13;
/** The same for marks on it: on anything smaller they are too small to see. */
const COATED = 40;
const NO_COATS: readonly LoadedModel[] = [];
interface ModelEntry {
    batches: Map<string, FigureBatch>;
    /** The same for figures below a shell of iron. */
    ironed: Map<string, FigureBatch>;
    /** Pose at rest, shared by all figures that do not move their parts. */
    restSlot: number;
    centre: THREE.Vector3;
    radius: number;
    height: number;
}
/** All figures on the map and how they get onto the graphics card. */
export class FigureField {
    /** Belongs into the scene of the solid things. */
    readonly group = new THREE.Group();
    private readonly figures = new Set<Figure>();
    private readonly entries = new Map<LoadedModel, ModelEntry>();
    private readonly materials = new Map<LoadedPack, SolidMaterial>();
    /** For pieces that were cut out of the models of a pack: they show their inside too. */
    private readonly pieceMaterials = new Map<LoadedPack, SolidMaterial>();
    private readonly ironMaterials = new Map<LoadedPack, SolidMaterial>();
    /** What lies on figures like paint, and its materials by picture. Both once more for what iron hides. */
    private readonly coats = new Map<LoadedModel, FigureBatch>();
    private readonly coatMaterials = new Map<THREE.Texture, SolidMaterial>();
    private readonly hiddenCoats = new Map<LoadedModel, FigureBatch>();
    private readonly hiddenCoatMaterials = new Map<THREE.Texture, SolidMaterial>();
    private readonly poses = new PoseTexture();
    private readonly centre = new THREE.Vector3();
    private nextId = 0;
    private usesCore = false;
    constructor(private readonly library: ModelLibrary, private readonly palette: PaletteTexture, private readonly uniforms: ViewUniforms) {
        this.group.matrixAutoUpdate = false;
    }
    get size(): number {
        return this.figures.size;
    }
    has(name: string): boolean {
        return !!this.library.get(name);
    }
    /** Row of an owner's colour, 0xRRGGBB. */
    team(color: number): number {
        return this.palette.team(color);
    }
    /**
     * @param name Image name of the game in upper case
     * @param color Colour of the owner, 0xRRGGBB
     * @returns undefined if there is no such model
     */
    add(name: string, color?: number): Figure | undefined {
        const model = this.library.get(name);
        return model && this.show(model, color);
    }
    /** @param model Also one that is not in the library, such as a piece that was cut out of another */
    show(model: LoadedModel, color?: number): Figure {
        // Neighbours need different numbers, or there is no line between them.
        this.nextId = this.nextId % 255 + 1;
        const figure = new Figure(model, this.nextId, color === undefined ? this.palette.team(0x9a9a92) : this.palette.team(color));
        this.figures.add(figure);
        return figure;
    }
    remove(figure: Figure): void {
        if (this.figures.delete(figure) && figure.slot >= 0) {
            this.poses.release(figure.slot, figure.model.def.parts.length);
            figure.slot = -1;
        }
    }
    /** Takes a model that is not in the library off the graphics card. No figure may show it any more. */
    forget(model: LoadedModel): void {
        const entry = this.entries.get(model);
        if (entry) {
            entry.batches.forEach((batch) => batch.dispose());
            entry.ironed.forEach((batch) => batch.dispose());
            this.poses.release(entry.restSlot, model.def.parts.length);
            this.entries.delete(model);
        }
        for (const coats of [this.coats, this.hiddenCoats]) {
            coats.get(model)?.dispose();
            coats.delete(model);
        }
    }
    /** Shows only the big shapes of all models. For weak devices. */
    get simple(): boolean {
        return this.usesCore;
    }
    set simple(isSimple: boolean) {
        if (isSimple !== this.usesCore) {
            this.usesCore = isSimple;
            for (const [model, { batches, ironed }] of this.entries) {
                const setRange = (batch: FigureBatch, state: string) => batch.setRange(model.range(state, isSimple ? 'core' : 'detail'));
                batches.forEach(setRange);
                ironed.forEach(setRange);
            }
        }
    }
    update(area: ViewArea, zoom: number): void {
        for (const { batches, ironed } of this.entries.values()) {
            batches.forEach((batch) => batch.begin());
            ironed.forEach((batch) => batch.begin());
        }
        this.coats.forEach((coat) => coat.begin());
        this.hiddenCoats.forEach((coat) => coat.begin());
        for (const figure of this.figures) {
            const entry = this.entries.get(figure.model) ?? this.createEntry(figure.model);
            figure.isInView = figure.isVisible && !figure.isReplaced && this.isNear(figure, entry, area);
            if (figure.isInView) {
                const state = figure.model.def.states?.[figure.state] ? figure.state : '', slot = this.findSlot(figure, entry);
                const reach = (figure.reach ?? entry.radius * figure.scale) * zoom, hasLine = reach > LINED;
                this.getBatch(figure.model, entry, state, !!figure.iron).push(figure, slot, hasLine);
                for (const coat of reach > COATED && !figure.iron?.isClosed && figure.coats || NO_COATS) {
                    this.getCoat(coat, !!figure.iron).push(figure, slot, hasLine);
                }
            }
        }
        for (const { batches, ironed } of this.entries.values()) {
            batches.forEach((batch) => batch.end());
            ironed.forEach((batch) => batch.end());
        }
        this.coats.forEach((coat) => coat.end());
        this.hiddenCoats.forEach((coat) => coat.end());
        this.poses.flush();
    }
    handleContextRestored(): void {
        this.poses.invalidate();
    }
    dispose(): void {
        for (const { batches, ironed } of this.entries.values()) {
            batches.forEach((batch) => batch.dispose());
            ironed.forEach((batch) => batch.dispose());
        }
        this.entries.clear();
        this.materials.forEach((material, { picture }) => {
            material.dispose();
            this.library.release(picture);
        });
        this.materials.clear();
        for (const materials of [this.pieceMaterials, this.ironMaterials, this.hiddenCoatMaterials]) {
            materials.forEach((material: SolidMaterial) => material.dispose());
            materials.clear();
        }
        for (const coats of [this.coats, this.hiddenCoats]) {
            coats.forEach((coat) => coat.dispose());
            coats.clear();
        }
        this.coatMaterials.forEach((material, picture) => {
            material.dispose();
            picture.dispose();
        });
        this.coatMaterials.clear();
        this.figures.clear();
        this.poses.dispose();
    }
    private isNear(figure: Figure, { centre, radius, height }: ModelEntry, area: ViewArea): boolean {
        const { scale } = figure;
        const middle = this.centre.copy(centre).multiplyScalar(scale).applyQuaternion(figure.turn).add(figure.place);
        return area.isNear(middle, (radius + height * SHADOW_REACH) * scale);
    }
    private findSlot(figure: Figure, entry: ModelEntry): number {
        if (!figure.hasOwnPose) {
            return entry.restSlot;
        }
        const { pose } = figure;
        if (figure.slot < 0) {
            figure.slot = this.poses.allocate(figure.model.def.parts.length);
            pose.needsUpload = true;
        }
        if (pose.needsUpload) {
            this.poses.write(figure.slot, pose.matrices);
            pose.needsUpload = false;
        }
        return figure.slot;
    }
    private createEntry(model: LoadedModel): ModelEntry {
        const { bounds: [x0, y0, z0, x1, y1, z1], parts } = model.def;
        const entry: ModelEntry = {
            batches: new Map(), ironed: new Map(), restSlot: this.poses.allocate(parts.length),
            centre: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
            radius: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, height: y1 - y0,
        };
        this.poses.write(entry.restSlot, new Pose(model.def).matrices);
        this.entries.set(model, entry);
        return entry;
    }
    private getBatch(model: LoadedModel, { batches, ironed }: ModelEntry, state: string, hasIron: boolean): FigureBatch {
        const known = hasIron ? ironed : batches;
        let batch = known.get(state);
        if (!batch) {
            batch = new FigureBatch(model.source, model.range(state, this.usesCore ? 'core' : 'detail'), hasIron ? this.getIronMaterial(model.source) : this.getMaterial(model.source), true, hasIron);
            known.set(state, batch);
            this.group.add(batch.mesh);
        }
        return batch;
    }
    /** @param isHidden Wherever there is iron */
    private getCoat(model: LoadedModel, isHidden: boolean): FigureBatch {
        const coats = isHidden ? this.hiddenCoats : this.coats, materials = isHidden ? this.hiddenCoatMaterials : this.coatMaterials;
        let coat = coats.get(model);
        if (!coat) {
            const { source, def } = model;
            let material = materials.get(source.picture);
            if (!material) {
                materials.set(source.picture, (material = this.createMaterial(source.picture, isHidden ? { defines: { IRON: '', COAT: '' } } : undefined)));
            }
            coat = new FigureBatch(source, def.range, material, false, isHidden);
            // What lies below it is drawn first.
            coat.mesh.renderOrder = 1;
            coats.set(model, coat);
            this.group.add(coat.mesh);
        }
        return coat;
    }
    private getIronMaterial(pack: LoadedPack): SolidMaterial {
        const source = pack.base ?? pack;
        let material = this.ironMaterials.get(source);
        if (!material) {
            // Figures of iron break, and show their inside then.
            this.ironMaterials.set(source, (material = this.createMaterial(source.picture, { defines: { IRON: '' }, side: THREE.DoubleSide })));
        }
        return material;
    }
    private getMaterial(pack: LoadedPack): SolidMaterial {
        const source = pack.base ?? pack, materials = pack.base ? this.pieceMaterials : this.materials;
        let material = materials.get(source);
        if (!material) {
            material = this.createMaterial(source.picture, pack.base && { side: THREE.DoubleSide, defines: { PIECE: '' } });
            materials.set(source, material);
        }
        return material;
    }
    private createMaterial(picture: THREE.Texture, more?: Partial<SolidShader>): SolidMaterial {
        const { uTime, uWind, uClimate, uFrost, uPixel3 } = this.uniforms;
        return new SolidMaterial({
            vertex: MODEL_VERTEX_SHADER, fragment: MODEL_FRAGMENT_SHADER,
            uniforms: {
                uTime, uWind, uClimate, uFrost, uPixel3, uPoses: this.poses.uniform, uPicture: { value: picture },
                uPalette: { value: this.palette.texture }, uSurfaces: this.palette.surfaces, uCoarsest: { value: Math.max(1, picture.mipmaps?.length ?? 0) - 1 },
            },
            ...more,
        });
    }
}
