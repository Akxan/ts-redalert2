import * as THREE from 'three';
import type { BatchedMesh } from './BatchedMesh';
import { cutSprite } from './cutSprite';
import { SlotUploads } from './SlotUploads';
import { facing } from '../facing';
import { PaletteBasicMaterial } from '../material/PaletteBasicMaterial';
import type { OrderedMaterial } from '../drawOrder';
/** What a slot shows at the moment. */
interface Slot {
    geometry?: THREE.BufferGeometry;
    x: number;
    y: number;
    z: number;
    hiddenHeight: number;
    red: number;
    green: number;
    blue: number;
    opacity: number;
    palette: number;
    readonly wear: THREE.Vector4;
}
/** Where a matrix has the numbers that turn and bend a picture. */
const LEAN_ELEMENTS = [0, 1, 2, 4, 5, 6, 8, 9, 10];
const LEAN_SIZE = LEAN_ELEMENTS.length;
/** Turns a picture towards the viewer. Nothing in the classic view. */
const towardsViewer = new THREE.Matrix4();
/** Where a material expects light and opacity of the single sprite. */
function getColorAttribute(material: THREE.Material): string | undefined {
    return material instanceof PaletteBasicMaterial ? 'vertexColorMult' : material.vertexColors ? 'color' : undefined;
}
export class MergedSpriteMesh extends THREE.Mesh {
    declare material: OrderedMaterial;
    private readonly slots: Slot[];
    /** Nine numbers per slot: where a unit along x, y and z takes its points. */
    private readonly leans: Float32Array;
    private readonly verticesPerItem: number;
    private readonly indicesPerItem: number | undefined;
    private readonly positions: SlotUploads;
    private readonly uvs: SlotUploads;
    private readonly colors?: SlotUploads;
    private readonly palettes?: SlotUploads;
    private readonly wears?: SlotUploads;
    /** Where the map for rust and snow is. */
    private readonly wearPlaces?: SlotUploads;
    private static createMergedGeometry(source: THREE.BufferGeometry, maxInstances: number, material: THREE.Material): THREE.BufferGeometry {
        const merged = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(source.attributes)) {
            const ArrayType = attribute.array.constructor as new (length: number) => THREE.TypedArray;
            merged.setAttribute(name, new THREE.BufferAttribute(new ArrayType(maxInstances * attribute.array.length), attribute.itemSize, attribute.normalized));
        }
        const vertices = source.getAttribute('position').count;
        const colorAttribute = getColorAttribute(material);
        if (colorAttribute) {
            merged.setAttribute(colorAttribute, new THREE.BufferAttribute(new Float32Array(vertices * maxInstances * 4), 4));
        }
        if ((material as any).palette) {
            merged.setAttribute('vertexPaletteOffset', new THREE.BufferAttribute(new Float32Array(vertices * maxInstances), 1));
        }
        if (source.getAttribute('wearPlace')) {
            merged.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(vertices * maxInstances * 4), 4));
        }
        if (source.index) {
            const { array } = source.index;
            const IndexArray = vertices * maxInstances > 65535 ? Uint32Array : Uint16Array;
            const index = new IndexArray(maxInstances * array.length);
            for (let i = 0; i < index.length; i++) {
                index[i] = array[i % array.length] + Math.floor(i / array.length) * vertices;
            }
            merged.setIndex(new THREE.BufferAttribute(index, 1));
        }
        return merged;
    }
    constructor(source: THREE.BufferGeometry, material: THREE.Material, public readonly maxInstances: number) {
        super(MergedSpriteMesh.createMergedGeometry(source, maxInstances, material));
        this.material = this.decorateMaterial(material.clone());
        this.material.copyOf = material;
        this.verticesPerItem = source.getAttribute('position').count;
        this.indicesPerItem = source.index?.count;
        this.leans = new Float32Array(maxInstances * LEAN_SIZE);
        this.frustumCulled = false;
        this.matrixAutoUpdate = false;
        this.slots = Array.from({ length: maxInstances }, () => ({ x: NaN, y: NaN, z: NaN, hiddenHeight: 0, red: NaN, green: NaN, blue: NaN, opacity: NaN, palette: NaN, wear: new THREE.Vector4(NaN) }));
        this.positions = this.trackUploads('position')!;
        this.uvs = this.trackUploads('uv')!;
        this.colors = this.trackUploads(getColorAttribute(material));
        this.palettes = this.trackUploads('vertexPaletteOffset');
        this.wears = this.trackUploads('wear');
        this.wearPlaces = this.trackUploads('wearPlace');
    }
    private trackUploads(name: string | undefined): SlotUploads | undefined {
        const attribute = name && this.geometry.getAttribute(name) as THREE.BufferAttribute | undefined;
        return attribute && new SlotUploads(attribute, this.verticesPerItem * attribute.itemSize);
    }
    private decorateMaterial(material: THREE.Material): THREE.Material {
        material.defines ??= {};
        if ((material as any).palette) {
            material.defines.VERTEX_PALETTE_OFFSET = '';
        }
        if (material instanceof PaletteBasicMaterial) {
            material.useVertexColorMult = true;
        }
        return material;
    }
    /** The vertices are in world space already, whatever the parents are. */
    updateMatrixWorld(): void { }
    /** Takes over `count` meshes. Returns false when the picture stays the same. */
    updateFromMeshes(meshes: readonly BatchedMesh[], start: number, count: number): boolean {
        if (count > this.maxInstances) {
            throw new RangeError('Exceeded maximum number of instances');
        }
        towardsViewer.makeRotationFromQuaternion(facing);
        for (let i = 0; i < count; i++) {
            const mesh = meshes[start + i], slot = this.slots[i];
            this.setShape(i, slot, mesh);
            if (this.colors) {
                this.setColor(i, slot, mesh);
            }
            if (this.palettes) {
                this.setPalette(i, slot, mesh.getPaletteIndex());
            }
            if (this.wears && !slot.wear.equals(mesh.wear)) {
                slot.wear.copy(mesh.wear);
                this.fill('wear', i, mesh.wear.toArray());
                this.wears.touch(i);
            }
        }
        const { drawRange } = this.geometry;
        const length = count * (this.indicesPerItem ?? this.verticesPerItem);
        const isResized = drawRange.count !== length;
        drawRange.count = length;
        const isMoved = this.positions.flush(), isRedrawn = this.uvs.flush();
        const isRecolored = this.colors?.flush(), isRepainted = this.palettes?.flush(), isWeathered = this.wears?.flush();
        this.wearPlaces?.flush();
        return Boolean(isResized || isMoved || isRedrawn || isRecolored || isRepainted || isWeathered);
    }
    /** Pictures of a sprite are never changed, only replaced. */
    private setShape(index: number, slot: Slot, mesh: BatchedMesh): void {
        const { geometry, matrixWorld, hiddenHeight } = mesh;
        const x = Math.fround(matrixWorld.elements[12]), y = Math.fround(matrixWorld.elements[13]), z = Math.fround(matrixWorld.elements[14]);
        const isReplaced = slot.geometry !== geometry, isBent = this.setLean(index, matrixWorld), isWading = slot.hiddenHeight > 0 || hiddenHeight > 0;
        const isMoved = isReplaced || isBent || slot.x !== x || slot.y !== y || slot.z !== z || (isWading && slot.hiddenHeight !== hiddenHeight);
        if (isMoved) {
            slot.x = x;
            slot.y = y;
            slot.z = z;
            const source = geometry.attributes.position.array, target = this.geometry.attributes.position.array;
            const size = this.verticesPerItem * 3, first = index * size;
            const lean = index * LEAN_SIZE, { leans } = this;
            for (let i = 0; i < size; i += 3) {
                const right = source[i], up = source[i + 1], ahead = source[i + 2];
                target[first + i] = right * leans[lean] + up * leans[lean + 3] + ahead * leans[lean + 6] + x;
                target[first + i + 1] = right * leans[lean + 1] + up * leans[lean + 4] + ahead * leans[lean + 7] + y;
                target[first + i + 2] = right * leans[lean + 2] + up * leans[lean + 5] + ahead * leans[lean + 8] + z;
            }
            this.positions.touch(index);
        }
        if (isReplaced || (isMoved && isWading)) {
            const source = geometry.attributes.uv.array;
            this.geometry.attributes.uv.array.set(source, index * source.length);
            this.uvs.touch(index);
        }
        if (isMoved && hiddenHeight > 0) {
            cutSprite(mesh, this.geometry.attributes.position.array, this.geometry.attributes.uv.array, index * this.verticesPerItem);
        }
        if (isReplaced) {
            slot.geometry = geometry;
            if (this.wearPlaces) {
                const { array } = geometry.attributes.wearPlace;
                this.geometry.attributes.wearPlace.array.set(array, index * array.length);
                this.wearPlaces.touch(index);
            }
        }
        slot.hiddenHeight = hiddenHeight;
    }
    /** The same numbers for all vertices of a slot. */
    private fill(name: string, index: number, values: readonly number[]): void {
        const { array } = this.geometry.attributes[name];
        const size = this.verticesPerItem * values.length, first = index * size;
        for (let i = 0; i < size; i++) {
            array[first + i] = values[i % values.length];
        }
    }
    /** Pictures are moved and bent. What else a matrix does belongs to the thing they are part of: they face the viewer all the same. Returns whether it changed. */
    private setLean(index: number, { elements }: THREE.Matrix4): boolean {
        const { leans } = this, first = index * LEAN_SIZE;
        const isBent = elements[0] === 1 && elements[10] === 1, source = isBent ? elements : towardsViewer.elements;
        let isChanged = false;
        for (let i = 0; i < LEAN_SIZE; i++) {
            const value = Math.fround(source[LEAN_ELEMENTS[i]]);
            isChanged ||= leans[first + i] !== value;
            leans[first + i] = value;
        }
        return isChanged;
    }
    private setColor(index: number, slot: Slot, mesh: BatchedMesh): void {
        const { x, y, z } = mesh.getExtraLight(), opacity = mesh.getOpacity();
        if (slot.red !== x || slot.green !== y || slot.blue !== z || slot.opacity !== opacity) {
            slot.red = x;
            slot.green = y;
            slot.blue = z;
            slot.opacity = opacity;
            const { array } = this.geometry.getAttribute(getColorAttribute(this.material)!);
            const size = this.verticesPerItem * 4, first = index * size;
            for (let i = first; i < first + size; i += 4) {
                array[i] = 1 + x;
                array[i + 1] = 1 + y;
                array[i + 2] = 1 + z;
                array[i + 3] = opacity;
            }
            this.colors!.touch(index);
        }
    }
    private setPalette(index: number, slot: Slot, palette: number): void {
        if (slot.palette !== palette) {
            slot.palette = palette;
            const { array } = this.geometry.attributes.vertexPaletteOffset;
            array.fill(palette, index * this.verticesPerItem, (index + 1) * this.verticesPerItem);
            this.palettes!.touch(index);
        }
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
}
