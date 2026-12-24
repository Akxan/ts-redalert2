import * as THREE from 'three';
import { SHADOW_REACH } from '../light/Sun';
import type { PaletteTexture } from '../material/PaletteTexture';
import { skipMeasuring, SolidMaterial, type SolidShader } from '../material/SolidMaterial';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
import { Crowd, CROWD_HEAD, join, leave, type Kind, type Listed } from './Crowd';
import { Figure } from './Figure';
import { FigureCells, type Standing } from './FigureCells';
import { writeFigure } from './figureNumbers';
import type { LoadedModel, LoadedPack, ModelLibrary } from './ModelLibrary';
import type { Range } from './ModelPack';
import { MODEL_FRAGMENT_SHADER, MODEL_VERTEX_SHADER } from './modelShader';
import { PieceHeap } from './PieceHeap';
import { Pose } from './Pose';
import { FLOATS_PER_PART, PARTS_PER_FIGURE, PoseTexture } from './PoseTexture';
import { Roster } from './Roster';
import { SharedShapes } from './SharedShapes';
import type { ViewArea } from '../camera/ViewArea';
/** World units from the middle of a thing to its end at zoom 1. Of anything smaller one would see nothing but the line around it. */
const LINED = 13;
/** The same for marks on it: on anything smaller they are too small to see. */
const COATED = 40;
const NO_COATS: readonly LoadedModel[] = [];
interface ModelEntry {
    /** By state. */
    readonly kinds: Map<string, Kind>;
    /** Pose at rest, shared by all figures that do not move their parts. Less than 0: there is none. */
    readonly restSlot: number;
    readonly centre: THREE.Vector3;
    readonly radius: number;
    readonly height: number;
}
/** What the field knows of a figure. */
interface Appearance extends Standing, Listed {
    readonly figure: Figure;
    /** The list that it is on while one can see it, and those of the marks on it. */
    kind?: Kind;
    readonly coats: Kind[];
    /** World units from its middle to its end. */
    size: number;
    hasLine: boolean;
    isCoated: boolean;
}
/** All figures on the map and how they get onto the graphics card. Only what has changed, moved or come into view is work. */
export class FigureField {
    /** Belongs into the scene of the solid things. */
    readonly group = new THREE.Group();
    private readonly figures = new Map<Figure, Appearance>();
    /** Those that have changed since the last frame. */
    private readonly touched: Figure[] = [];
    private readonly cells = new FigureCells<Appearance>((one) => this.appear(one, this.getEntry(one.figure.model)));
    private readonly entries = new Map<LoadedModel, ModelEntry>();
    /** By pack. */
    private readonly crowds = new Map<LoadedPack, Crowd>();
    /** What was cut out of the models of a pack and is shown by several figures. It shows its inside too. */
    private readonly parts = new Map<LoadedPack, Crowd>();
    /** What lies on figures like paint, by its picture. */
    private readonly coats = new Map<THREE.Texture, Crowd>();
    private readonly coatKinds = new Map<LoadedModel, Kind>();
    /** Where the vertices are of those whose models are made during the match. */
    private readonly shapes = new Map<Crowd, SharedShapes>();
    private readonly materials: SolidMaterial[] = [];
    private readonly poses = new PoseTexture();
    /** Place and look of every figure that somebody has seen. */
    private readonly numbers = new PoseTexture();
    private readonly roster = new Roster();
    private isRosterOld = false;
    /** Pieces of wrecks by the pack that they were cut out of. */
    private readonly heaps = new Map<LoadedPack, PieceHeap>();
    private readonly heapRows = new PoseTexture();
    private readonly middle = new THREE.Vector3();
    private zoom = 1;
    private nextId = 0;
    private nextOrder = 0;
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
        const figure = new Figure(model, this.nextId, color === undefined ? this.palette.team(0x9a9a92) : this.palette.team(color), this.touched);
        this.figures.set(figure, {
            figure, order: this.nextOrder++, row: -1, coats: [], x: 0, y: 0, z: 0, radius: 0, isNear: false, at: 0, size: 0, hasLine: false, isCoated: false,
        });
        return figure;
    }
    remove(figure: Figure): void {
        const one = this.figures.get(figure);
        if (!one) {
            return;
        }
        this.hide(one);
        this.figures.delete(figure);
        this.cells.take(one);
        if (one.row >= 0) {
            this.numbers.release(one.row, PARTS_PER_FIGURE);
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
        const entry = this.entries.get(model), coat = this.coatKinds.get(model);
        if (entry) {
            this.entries.delete(model);
            entry.kinds.forEach((kind) => this.drop(kind, model));
            if (entry.restSlot >= 0) {
                this.poses.release(entry.restSlot, model.def.parts.length);
            }
        }
        if (coat) {
            this.coatKinds.delete(model);
            this.drop(coat, model);
        }
    }
    /** Shows only the big shapes of all models. For weak devices. */
    get simple(): boolean {
        return this.usesCore;
    }
    set simple(isSimple: boolean) {
        if (isSimple !== this.usesCore) {
            this.usesCore = isSimple;
            for (const [model, { kinds }] of this.entries) {
                kinds.forEach((kind, state) => {
                    const [first, count] = this.locate(kind.crowd, model, model.range(state, isSimple ? 'core' : 'detail'));
                    kind.first = first;
                    kind.count = count;
                });
            }
            this.isRosterOld = true;
        }
    }
    /** What rests knows after this whether it is in the picture. Call it once the camera is where it will be, before anything moves. */
    look(area: ViewArea): void {
        this.cells.look(area);
    }
    update(area: ViewArea, zoom: number): void {
        const { touched, cells } = this, hasZoomed = zoom !== this.zoom;
        this.zoom = zoom;
        for (const figure of touched) {
            figure.isTouched = false;
            const one = this.figures.get(figure);
            if (one) {
                const entry = this.getEntry(figure.model);
                this.measure(one, entry);
                cells.put(one, area);
                this.appear(one, entry);
            }
        }
        touched.length = 0;
        cells.look(area);
        if (hasZoomed) {
            this.lookCloser();
        }
        if (this.isRosterOld) {
            this.enlist();
        }
        this.poses.flush();
        this.numbers.flush();
        this.heapRows.flush();
    }
    handleContextRestored(): void {
        this.poses.invalidate();
        this.numbers.invalidate();
        this.heapRows.invalidate();
        this.roster.flush();
    }
    dispose(): void {
        for (const crowd of this.allCrowds()) {
            crowd.dispose();
        }
        this.heaps.forEach((heap) => heap.dispose());
        this.materials.forEach((material) => material.dispose());
        this.crowds.forEach((_, { picture }) => this.library.release(picture));
        this.coats.forEach((_, picture) => picture.dispose());
        this.poses.dispose();
        this.numbers.dispose();
        this.heapRows.dispose();
        this.roster.dispose();
        for (const known of [this.figures, this.entries, this.crowds, this.parts, this.coats, this.coatKinds, this.shapes, this.heaps]) {
            known.clear();
        }
        this.materials.length = this.touched.length = 0;
    }
    /** Finds out where it is and how far it reaches. */
    private measure(one: Appearance, { centre, radius, height }: ModelEntry): void {
        const { figure } = one, { scale } = figure;
        const { x, y, z } = this.middle.copy(centre).multiplyScalar(scale).applyQuaternion(figure.turn).add(figure.place);
        one.x = x;
        one.y = y;
        one.z = z;
        one.radius = (radius + height * SHADOW_REACH) * scale;
        one.size = figure.reach ?? radius * scale;
    }
    /** Writes down how somebody looks who has changed or who comes into view, or takes him off his lists if he cannot be seen. */
    private appear(one: Appearance, entry: ModelEntry): void {
        const { figure } = one, { model } = figure, reach = one.size * this.zoom;
        const isInView = (figure.isInView = one.isNear && figure.isVisible && !figure.isReplaced);
        one.hasLine = reach > LINED;
        one.isCoated = reach > COATED;
        if (model.isUnique) {
            this.getHeap(figure).update(figure, isInView, one.hasLine);
            return;
        }
        if (!isInView) {
            this.hide(one);
            return;
        }
        if (one.row < 0) {
            one.row = this.numbers.allocate(PARTS_PER_FIGURE);
        }
        const slot = this.findSlot(figure, entry);
        if (writeFigure(this.numbers.values, one.row * FLOATS_PER_PART, figure, slot, one.hasLine, !!model.source.base)) {
            this.numbers.mark(one.row, PARTS_PER_FIGURE);
        }
        const kind = this.getKind(model, entry, model.def.states?.[figure.state] ? figure.state : '');
        if (one.kind !== kind) {
            if (one.kind) {
                leave(one.kind, one);
            }
            join(kind, one);
            one.kind = kind;
            this.isRosterOld = true;
        }
        this.wear(one, one.isCoated && figure.coats || NO_COATS);
    }
    private wear(one: Appearance, models: readonly LoadedModel[]): void {
        const { coats } = one;
        if (models.length === coats.length && models.every((model, i) => this.coatKinds.get(model) === coats[i])) {
            return;
        }
        coats.forEach((kind) => leave(kind, one));
        coats.length = 0;
        for (const model of models) {
            const kind = this.getCoat(model);
            join(kind, one);
            coats.push(kind);
        }
        this.isRosterOld = true;
    }
    /** Its numbers stay where they are until it comes back. */
    private hide(one: Appearance): void {
        if (one.kind) {
            leave(one.kind, one);
            one.kind = undefined;
            this.isRosterOld = true;
        }
        if (one.coats.length) {
            this.wear(one, NO_COATS);
        }
    }
    /** The view is nearer or further away, so that some get a line around them or lose it. */
    private lookCloser(): void {
        for (const one of this.figures.values()) {
            const reach = one.size * this.zoom;
            if (one.figure.isInView && (one.hasLine !== reach > LINED || one.isCoated !== reach > COATED)) {
                this.appear(one, this.getEntry(one.figure.model));
            }
        }
    }
    private enlist(): void {
        this.isRosterOld = false;
        this.roster.clear();
        for (const crowd of this.allCrowds()) {
            crowd.enlist(this.roster);
        }
        this.roster.flush();
    }
    private allCrowds(): Crowd[] {
        return [...this.crowds.values(), ...this.parts.values(), ...this.coats.values()];
    }
    private findSlot(figure: Figure, entry: ModelEntry): number {
        if (!figure.hasOwnPose) {
            return entry.restSlot;
        }
        const { pose } = figure, isNew = figure.slot < 0;
        if (isNew) {
            figure.slot = this.poses.allocate(figure.model.def.parts.length);
        }
        if (isNew || pose.needsUpload) {
            this.poses.write(figure.slot, pose.matrices);
            pose.needsUpload = false;
        }
        return figure.slot;
    }
    private getEntry(model: LoadedModel): ModelEntry {
        return this.entries.get(model) ?? this.createEntry(model);
    }
    private createEntry(model: LoadedModel): ModelEntry {
        const { bounds: [x0, y0, z0, x1, y1, z1], parts } = model.def;
        const entry: ModelEntry = {
            kinds: new Map(), restSlot: model.isUnique ? -1 : this.poses.allocate(parts.length),
            centre: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
            radius: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, height: y1 - y0,
        };
        if (entry.restSlot >= 0) {
            this.poses.write(entry.restSlot, new Pose(model.def).matrices);
        }
        this.entries.set(model, entry);
        return entry;
    }
    private getKind(model: LoadedModel, { kinds }: ModelEntry, state: string): Kind {
        let kind = kinds.get(state);
        if (!kind) {
            const crowd = this.getCrowd(model.source);
            kind = crowd.add(...this.locate(crowd, model, model.range(state, this.usesCore ? 'core' : 'detail')));
            kinds.set(state, kind);
        }
        return kind;
    }
    private getCoat(model: LoadedModel): Kind {
        let kind = this.coatKinds.get(model);
        if (!kind) {
            const { source } = model;
            let crowd = this.coats.get(source.picture);
            if (!crowd) {
                crowd = this.createCrowd(source, true, undefined, false);
                // What lies below it is drawn first.
                crowd.mesh.renderOrder = 1;
                this.coats.set(source.picture, crowd);
            }
            kind = crowd.add(...this.locate(crowd, model, model.def.range));
            this.coatKinds.set(model, kind);
        }
        return kind;
    }
    /** Nobody shows this kind any more. Who still does gets it anew. */
    private drop(kind: Kind, { source }: LoadedModel): void {
        for (const one of [...kind.shown] as Appearance[]) {
            this.hide(one);
            one.figure.touch();
        }
        kind.crowd.remove(kind);
        this.shapes.get(kind.crowd)?.remove(source);
        this.isRosterOld = true;
    }
    /** Where the corners of a model lie in the buffers of its crowd. They are put there if they are made during the match. */
    private locate(crowd: Crowd, { source }: LoadedModel, [first, count]: Range): Range {
        const shapes = this.shapes.get(crowd);
        if (!shapes) {
            return [first, count];
        }
        const start = shapes.add(source);
        crowd.mesh.geometry = shapes.geometry;
        return [start + first, count];
    }
    private getCrowd(source: LoadedPack): Crowd {
        const { base } = source, crowds = base ? this.parts : this.crowds, pack = base ?? source;
        let crowd = crowds.get(pack);
        if (!crowd) {
            crowd = this.createCrowd(source, !!base, base && { side: THREE.DoubleSide, defines: { PIECE: '' } });
            crowds.set(pack, crowd);
        }
        return crowd;
    }
    /** @param isGrowing Its models are made during the match */
    private createCrowd(source: LoadedPack, isGrowing: boolean, more?: Partial<SolidShader>, castsShadow = true): Crowd {
        const material = this.createMaterial(source.picture, this.numbers, { head: CROWD_HEAD, ...more });
        const shapes = isGrowing ? new SharedShapes(source) : undefined;
        const crowd = new Crowd(shapes?.geometry ?? createGeometry(source), material, castsShadow);
        if (shapes) {
            this.shapes.set(crowd, shapes);
        }
        this.group.add(crowd.mesh);
        return crowd;
    }
    /** The heap that a piece lies in. It is put there when it is shown for the first time. */
    private getHeap(figure: Figure): PieceHeap {
        const { model, state } = figure, base = getBase(model);
        let heap = this.heaps.get(base);
        if (!heap) {
            const material = this.createMaterial(base.picture, this.heapRows, { side: THREE.DoubleSide, defines: { PIECE: '', HEAP: '' } });
            this.heaps.set(base, (heap = new PieceHeap(material, this.group, this.heapRows)));
        }
        if (!heap.has(figure)) {
            heap.add(figure, model.source, model.range(state, 'detail'));
        }
        return heap;
    }
    private createMaterial(picture: THREE.Texture, numbers: PoseTexture, more?: Partial<SolidShader>): SolidMaterial {
        const { uTime, uWind, uClimate, uFrost, uPixel3 } = this.uniforms;
        const material = new SolidMaterial({
            vertex: MODEL_VERTEX_SHADER, fragment: MODEL_FRAGMENT_SHADER,
            uniforms: {
                uTime, uWind, uClimate, uFrost, uPixel3, uPoses: this.poses.uniform, uFigures: numbers.uniform, uRoster: this.roster.uniform, uFirst: { value: 0 },
                uPicture: { value: picture }, uPalette: { value: this.palette.texture }, uSurfaces: this.palette.surfaces,
                uCoarsest: { value: Math.max(1, picture.mipmaps?.length ?? 0) - 1 },
            },
            ...more,
        });
        this.materials.push(material);
        return material;
    }
}
/** The pack whose picture a piece shows. */
function getBase({ source }: LoadedModel): LoadedPack {
    return source.base ?? source;
}
/** The vertices of a pack, as many times as a crowd wants them. */
function createGeometry({ index, attributes }: LoadedPack): THREE.InstancedBufferGeometry {
    const geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
    geometry.setIndex(index);
    Object.entries(attributes).forEach(([name, attribute]) => geometry.setAttribute(name, attribute));
    return geometry;
}
