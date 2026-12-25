import * as THREE from 'three';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import type { PaletteTexture } from '../material/PaletteTexture';
import { SolidMaterial } from '../material/SolidMaterial';
import { PhasedFigures } from '../phase/PhasedFigures';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
import { plantWind } from '../plants/plantWind';
import { Figure } from './Figure';
import { FigureBatch } from './FigureBatch';
import { Streamers } from './cloth/Streamers';
import { FIGURE_LOOKS, type FigureLook } from './figureLooks';
import { FigureSamples } from './FigureSamples';
import type { LoadedModel, LoadedPack, Painted } from './ModelLibrary';
import type { Level, ModelDef } from './ModelPack';
import { MODEL_FRAGMENT_SHADER, MODEL_VERTEX_SHADER } from './modelShader';
import { PieceHeap } from './PieceHeap';
import { Pose } from './Pose';
import { PoseTexture } from './PoseTexture';
import type { ViewArea } from '../camera/ViewArea';
import { hash } from '../things/hash';
import { SiteFigures } from '../things/site/SiteFigures';
/** How far a shadow reaches, per height of what throws it. */
const SHADOW_REACH = 1.05;
/** World units from the middle of a thing to its end at zoom 1. Of anything smaller one would see nothing but the line around it. */
const LINED = 13;
/** The same for marks on it: on anything smaller they are too small to see. */
const COATED = 40;
/**
 * Pixels of the picture per pixel of the game from which on one sees the finest things of a model: from zoom 1.75 on where the screen
 * shows two pixels for one. Every model has a point of its own, a little before or behind, so that they do not all change at once.
 */
const NEAR = 3.5;
const NEAR_SPREAD = 0.05;
/** So far one has to go back until they vanish again. */
const AWAY = 0.94;
/**
 * World units from the middle of a model to its end, for each pixel of the picture per pixel of the game, up to which its big shapes are all
 * one sees of it: people of eighteen pixels, whose triangles are smaller than the pixels, and small pieces.
 */
const TINY = 62;
/** From the middle of a person to the end. Dogs and giants are larger, but their triangles are as small. */
const PERSON = 50;
/** So much nearer people and animals already do so in a crowd, whose small triangles cost a graphics card more than all the rest. */
const CROWD = 2.1;
const NO_COATS: readonly LoadedModel[] = [];
export interface ModelEntry {
    readonly model: LoadedModel;
    /** What a figure is asked for in every frame. The descriptions of the models all look different, so it takes long to find it there. */
    readonly isUnique: boolean;
    readonly airy: ModelDef['airy'];
    readonly states: ModelDef['states'];
    /** Its model has left the graphics card. */
    isForgotten: boolean;
    /** Where it lies if it is a piece. */
    heap?: PieceHeap;
    batches: Map<string, FigureBatch>;
    /** The same for figures below a shell of iron. */
    ironed: Map<string, FigureBatch>;
    /** Pose at rest, shared by all figures that do not move their parts. Less than 0: there is none. */
    restSlot: number;
    centre: THREE.Vector3;
    radius: number;
    height: number;
    /** Pixels of the picture per pixel of the game from which on it shows its finest things, and whether it does. */
    near: number;
    isNear: boolean;
    /** The same for its big shapes: up to there it shows nothing else, and in a crowd up to a later moment if it has legs. */
    tiny: number;
    isTiny: boolean;
    isAlive: boolean;
}
const begin = (batch: FigureBatch): void => batch.begin(), end = (batch: FigureBatch): void => batch.end();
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
    private readonly phased: PhasedFigures;
    private readonly scarMaterials = new Map<THREE.Texture, SolidMaterial>();
    private readonly poses = new PoseTexture();
    /** Pieces of wrecks by the pack that they were cut out of. */
    private readonly heaps = new Map<LoadedPack, PieceHeap>();
    private readonly heapRows = new PoseTexture();
    private readonly heapMaterials = new Map<LoadedPack, SolidMaterial>();
    private readonly centre = new THREE.Vector3();
    private samples?: FigureSamples;
    private readonly streamers = new Streamers();
    private nextId = 0;
    /** Pixels of the picture per pixel of the game. */
    private sharpness = 0;
    private finest: Level = 'detail';
    private fixed?: Level;
    /** Are so many people in the picture that nobody looks at a single one? */
    isCrowded = false;
    /** Buildings that go up in blocks or come down. */
    readonly sites: SiteFigures;
    constructor(private readonly palette: PaletteTexture, readonly uniforms: ViewUniforms) {
        this.sites = new SiteFigures(this.group, this.poses, palette.texture, (painted) => this.createMaterial(painted, 'site'));
        this.group.matrixAutoUpdate = false;
        this.phased = new PhasedFigures(this.group, (painted) => this.createMaterial(painted, 'phased'));
    }
    get size(): number {
        return this.figures.size;
    }
    /** Row of an owner's colour, 0xRRGGBB. */
    team(color: number): number {
        return this.palette.team(color);
    }
    /**
     * @param model Also one that is not in the library, such as a piece that was cut out of another
     * @param color Colour of the owner, 0xRRGGBB
     */
    show(model: LoadedModel, color?: number): Figure {
        // Neighbours need different numbers, or there is no line between them.
        this.nextId = this.nextId % 255 + 1;
        const figure = new Figure(model, this.nextId, color === undefined ? this.palette.team(0x9a9a92) : this.palette.team(color));
        this.figures.add(figure);
        return figure;
    }
    remove(figure: Figure): void {
        if (!this.figures.delete(figure)) {
            return;
        }
        if (figure.slot >= 0) {
            this.poses.release(figure.slot, figure.model.def.parts.length);
            figure.slot = -1;
        }
        if (figure.model.isUnique) {
            this.heaps.get(getBase(figure.model))?.remove(figure);
        }
    }
    /** Takes a model that is not in the library off the graphics card. No figure may show it any more. */
    forget(model: LoadedModel): void {
        const entry = this.entries.get(model);
        if (entry) {
            entry.batches.forEach((batch) => batch.dispose());
            entry.ironed.forEach((batch) => batch.dispose());
            if (entry.restSlot >= 0) {
                this.poses.release(entry.restSlot, model.def.parts.length);
            }
            entry.isForgotten = true;
            this.entries.delete(model);
        }
        for (const coats of [this.coats, this.hiddenCoats]) {
            coats.get(model)?.dispose();
            coats.delete(model);
        }
    }
    /** Are only the big shapes shown? */
    get simple(): boolean {
        return this.finest === 'core';
    }
    /** The finest things that the device can draw: only the big shapes on a weak one, everything from near on a strong one. */
    setFinest(finest: Level): void {
        if (finest !== this.finest) {
            this.finest = finest;
            this.arrangeAll();
        }
    }
    /** For pictures of models: this level and no other, however near or far they are. */
    fix(level?: Level): void {
        this.fixed = level;
        this.arrangeAll();
    }
    /** @param sharpness Pixels of the picture per pixel of the game at zoom 1 */
    update(area: ViewArea, zoom: number, sharpness = 1): void {
        this.sharpness = zoom * sharpness;
        this.phased.begin();
        for (const [model, entry] of this.entries) {
            const isNear = this.sharpness > entry.near * (entry.isNear ? AWAY : 1), isTiny = this.isTiny(entry), { batches, ironed } = entry;
            if (isNear !== entry.isNear || isTiny !== entry.isTiny) {
                entry.isNear = isNear;
                entry.isTiny = isTiny;
                this.arrange(model, entry);
            }
            batches.forEach(begin);
            ironed.forEach(begin);
        }
        this.coats.forEach((coat) => coat.begin());
        this.hiddenCoats.forEach((coat) => coat.begin());
        this.streamers.begin(this.uniforms.uTime.value, this.simple);
        for (const figure of this.figures) {
            let { entry } = figure;
            if (!entry || entry.model !== figure.model || entry.isForgotten) {
                figure.entry = entry = this.entries.get(figure.model) ?? this.createEntry(figure.model);
            }
            figure.isInView = figure.isVisible && !figure.isReplaced && this.isSeen(figure, entry, area);
            if (entry.isUnique) {
                const reach = (figure.reach ?? entry.radius * figure.scale) * zoom;
                const heap = entry.heap ??= this.getHeap(figure.model);
                if (!heap.update(figure, figure.isInView, reach > LINED)) {
                    // It is put there when it is drawn for the first time.
                    heap.add(figure, figure.model.source, figure.model.range(figure.state, 'detail'));
                    heap.update(figure, figure.isInView, reach > LINED);
                }
                for (const coat of figure.isInView && reach > COATED && figure.coats || NO_COATS) {
                    this.getCoat(coat, false).push(figure, this.findOwnSlot(figure, entry), reach > LINED);
                }
            }
            else if (figure.phase) {
                const state = figure.state && entry.states?.[figure.state] ? figure.state : '';
                this.phased.push(figure, figure.phase, this.findSlot(figure, entry), state, entry.radius * figure.scale * zoom > LINED ? figure.id : 0, this.findLevel(entry));
            }
            else if (figure.isInView) {
                entry.airy && this.streamers.update(figure, entry.airy);
                const state = figure.state && entry.states?.[figure.state] ? figure.state : '', slot = this.findSlot(figure, entry);
                if (figure.work) {
                    // Marks would hang in the air where the wall below them is gone.
                    this.sites.push(figure, slot, state, this.findLevel(entry));
                    continue;
                }
                const reach = (figure.reach ?? entry.radius * figure.scale) * zoom, hasLine = reach > LINED;
                this.getBatch(figure.model, entry, state, !!figure.iron).push(figure, slot, hasLine);
                for (const coat of reach > COATED && !figure.iron?.isClosed && figure.coats || NO_COATS) {
                    this.getCoat(coat, !!figure.iron).push(figure, slot, hasLine);
                }
            }
        }
        for (const { batches, ironed } of this.entries.values()) {
            batches.forEach(end);
            ironed.forEach(end);
        }
        this.sites.end();
        this.coats.forEach((coat) => coat.end());
        this.hiddenCoats.forEach((coat) => coat.end());
        this.phased.end();
        this.poses.flush();
        this.heapRows.flush();
    }
    handleContextRestored(): void {
        this.poses.invalidate();
        this.heapRows.invalidate();
    }
    dispose(): void {
        for (const { batches, ironed } of this.entries.values()) {
            batches.forEach((batch) => batch.dispose());
            ironed.forEach((batch) => batch.dispose());
        }
        this.entries.clear();
        this.samples?.dispose();
        this.samples = undefined;
        this.phased.dispose();
        this.materials.forEach((material) => material.dispose());
        this.materials.clear();
        this.heaps.forEach((heap) => heap.dispose());
        this.heaps.clear();
        for (const materials of [this.pieceMaterials, this.heapMaterials, this.ironMaterials, this.hiddenCoatMaterials]) {
            materials.forEach((material: SolidMaterial) => material.dispose());
            materials.clear();
        }
        this.heapRows.dispose();
        for (const coats of [this.coats, this.hiddenCoats]) {
            coats.forEach((coat) => coat.dispose());
            coats.clear();
        }
        this.coatMaterials.forEach((material, picture) => {
            material.dispose();
            picture.dispose();
        });
        this.coatMaterials.clear();
        this.scarMaterials.forEach((material) => material.dispose());
        this.scarMaterials.clear();
        this.figures.clear();
        this.sites.dispose();
        this.poses.dispose();
    }
    private isSeen(figure: Figure, { centre, radius, height }: ModelEntry, area: ViewArea): boolean {
        const { scale } = figure;
        const middle = this.centre.copy(centre).multiplyScalar(scale).applyQuaternion(figure.turn).add(figure.place);
        const reach = (radius + height * SHADOW_REACH) * scale;
        return area.isNear(middle, reach) && !area.isDark?.(middle.x, middle.z, reach);
    }
    private isTiny({ tiny, isTiny, isAlive }: Pick<ModelEntry, 'tiny' | 'isTiny' | 'isAlive'>): boolean {
        return this.sharpness < tiny * (isAlive && this.isCrowded ? CROWD : 1) / (isTiny ? AWAY : 1);
    }
    private findLevel({ isNear, isTiny }: ModelEntry): Level {
        const { finest } = this;
        return this.fixed ?? (isTiny ? 'core' : finest === 'fine' && !isNear ? 'detail' : finest);
    }
    private arrange(model: LoadedModel, entry: ModelEntry): void {
        const level = this.findLevel(entry), setRange = (batch: FigureBatch, state: string) => batch.setRange(model.range(state, level));
        entry.batches.forEach(setRange);
        entry.ironed.forEach(setRange);
    }
    private arrangeAll(): void {
        this.entries.forEach((entry, model) => this.arrange(model, entry));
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
    /** The heap knows the poses of its pieces by itself, only what lies on them asks for a place among those of the others. */
    private findOwnSlot(figure: Figure, entry: ModelEntry): number {
        if (!figure.hasOwnPose && entry.restSlot < 0) {
            entry.restSlot = this.poses.allocate(figure.model.def.parts.length);
            this.poses.write(entry.restSlot, new Pose(figure.model.def).matrices);
        }
        return this.findSlot(figure, entry);
    }
    private createEntry(model: LoadedModel): ModelEntry {
        const { bounds: [x0, y0, z0, x1, y1, z1], parts, kind } = model.def, isAlive = kind === 'person' || kind === 'animal';
        const spread = 1 + (hash(this.entries.size, parts.length) - 0.5) * 2 * NEAR_SPREAD, near = NEAR * spread;
        const radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, tiny = TINY / Math.max(1, isAlive ? Math.min(PERSON, radius) : radius) * spread;
        const entry: ModelEntry = {
            model, isUnique: !!model.isUnique, airy: model.def.airy, states: model.def.states, isForgotten: false,
            batches: new Map(), ironed: new Map(), restSlot: model.isUnique ? -1 : this.poses.allocate(parts.length),
            centre: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
            radius, height: y1 - y0, near, isNear: this.sharpness > near, tiny, isAlive, isTiny: this.isTiny({ tiny, isAlive, isTiny: false }),
        };
        if (entry.restSlot >= 0) {
            this.poses.write(entry.restSlot, new Pose(model.def).matrices);
        }
        this.entries.set(model, entry);
        this.samples ??= new FigureSamples(this.group, model.source.base ?? model.source, (painted, look) => this.createMaterial(painted, look));
        return entry;
    }
    private getBatch(model: LoadedModel, entry: ModelEntry, state: string, hasIron: boolean): FigureBatch {
        const known = hasIron ? entry.ironed : entry.batches, { source } = model;
        let batch = known.get(state);
        if (!batch) {
            batch = new FigureBatch(source, model.range(state, this.findLevel(entry)), hasIron ? this.getIronMaterial(source) : this.getMaterial(source), model.range(state, 'core'), hasIron, !hasIron && model.def.isClosed);
            known.set(state, batch);
            this.group.add(batch.mesh);
        }
        return batch;
    }
    /** The heap that a piece lies in. */
    private getHeap(model: LoadedModel): PieceHeap {
        const base = getBase(model);
        let heap = this.heaps.get(base);
        if (!heap) {
            let material = this.heapMaterials.get(base);
            if (!material) {
                material = this.createMaterial(base, 'heap');
                this.heapMaterials.set(base, material);
            }
            this.heaps.set(base, (heap = new PieceHeap(material, this.group, this.heapRows)));
        }
        return heap;
    }
    /**
     * What lies on a piece of a wreck is eaten by the same fire.
     * @param isHidden Wherever there is iron
     */
    private getCoat(model: LoadedModel, isHidden: boolean): FigureBatch {
        const coats = isHidden ? this.hiddenCoats : this.coats, materials = isHidden ? this.hiddenCoatMaterials : model.source.base ? this.scarMaterials : this.coatMaterials;
        let coat = coats.get(model);
        if (!coat) {
            const { source, def } = model;
            let material = materials.get(source.picture);
            if (!material) {
                materials.set(source.picture, (material = this.createMaterial(source, isHidden ? 'ironedCoat' : source.base ? 'scar' : 'usual')));
            }
            coat = new FigureBatch(source, def.range, material, undefined, isHidden);
            // What lies below it is drawn first.
            coat.mesh.renderOrder = 1;
            coats.set(model, coat);
            this.group.add(coat.mesh);
        }
        return coat;
    }
    private getIronMaterial(pack: LoadedPack): SolidMaterial {
        const source = pack.base ?? pack.twin ?? pack;
        let material = this.ironMaterials.get(source);
        if (!material) {
            this.ironMaterials.set(source, (material = this.createMaterial(source, 'iron')));
        }
        return material;
    }
    private getMaterial(pack: LoadedPack): SolidMaterial {
        const source = pack.base ?? pack.twin ?? pack, materials = pack.base ? this.pieceMaterials : this.materials;
        let material = materials.get(source);
        if (!material) {
            material = this.createMaterial(source, pack.base ? 'piece' : 'usual');
            materials.set(source, material);
        }
        return material;
    }
    private createMaterial({ picture, sizes }: Painted, look: FigureLook): SolidMaterial {
        const { uTime, uWind, uClimate, uFrost, uPixel3 } = this.uniforms, { uPoison, uPoisonScale, uPoisonLight } = landPoison.uniforms;
        return new SolidMaterial({
            vertex: MODEL_VERTEX_SHADER, fragment: MODEL_FRAGMENT_SHADER,
            uniforms: {
                uTime, uWind, uPlants: plantWind.uniform, uClimate, uFrost, uPixel3, uPoison, uPoisonScale, uPoisonLight, uPoses: this.poses.uniform, uHeap: this.heapRows.uniform, uPicture: { value: picture },
                uPalette: { value: this.palette.texture }, uSurfaces: this.palette.surfaces,
                uShrink: sizes?.uShrink ?? { value: 1 }, uCoarsest: sizes?.uCoarsest ?? { value: Math.max(1, picture.mipmaps?.length ?? 0) - 1 },
            },
            ...FIGURE_LOOKS[look],
        });
    }
}
/** The pack whose picture a piece shows. */
function getBase({ source }: LoadedModel): LoadedPack {
    return source.base ?? source;
}
