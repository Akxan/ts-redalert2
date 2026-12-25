import { setLate } from '@/engine/gfx/rehearsal/cues';
import * as THREE from 'three';
import { ShpTextureAtlas } from './ShpTextureAtlas';
import { SpriteUtils } from '../../gfx/SpriteUtils';
import { TextureUtils } from '../../gfx/TextureUtils';
import { SlotUploads } from '../../gfx/batch/SlotUploads';
import { PaletteBasicMaterial } from '../../gfx/material/PaletteBasicMaterial';
import { SnowHold } from '../../gfx/material/snowCover';
import type { Sway } from '../../gfx/sway/swayOf';
import { SWAY_ROOM, toSwayPlace } from '../../gfx/sway/swayShader';
import { setWearPlace } from '../../gfx/weathering/picturePlace';
import { PLAIN_WEAR, type Wear } from '../../gfx/weathering/weathering';
import { ShpFile } from '../../../data/ShpFile';
interface BatchItem {
    [key: string]: any;
    position: THREE.Vector3;
    shpFile: ShpFile;
    depth: boolean;
    flat: boolean;
    frameNo: number;
    offset: {
        x: number;
        y: number;
    };
    lightMult?: THREE.Vector3;
    /** Not for plants. */
    wear?: Wear;
    sway?: Sway;
}
/** Memory is taken in steps from here on, since few maps come close to `batchSize`. */
const FIRST_CAPACITY = 256;
/** The two halves of a sprite made by `SpriteUtils.createSpriteGeometry`. */
const SPRITE_TRIANGLES = [0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5];
const NEUTRAL_LIGHT = new THREE.Vector3(1, 1, 1);
const FIRM: Sway = { x: 0, z: 0, give: 0 };
/** One vertex attribute of all sprites in a batch. */
class SpriteAttribute {
    private readonly values: Float32Array;
    /** Values of one sprite. */
    private readonly size: number;
    private readonly uploads: SlotUploads;
    constructor(geometry: THREE.BufferGeometry, name: string, itemSize: number, capacity: number, previous?: SpriteAttribute) {
        this.size = SpriteUtils.VERTICES_PER_SPRITE * itemSize;
        this.values = new Float32Array(capacity * this.size);
        if (previous) {
            this.values.set(previous.values);
        }
        const attribute = new THREE.BufferAttribute(this.values, itemSize);
        geometry.setAttribute(name, attribute);
        this.uploads = new SlotUploads(attribute, this.size);
    }
    set(slot: number, values: ArrayLike<number>): void {
        this.values.set(values, slot * this.size);
        this.upload(slot);
    }
    /** For attributes with the same colour on all vertices. */
    setColor(slot: number, { x, y, z }: THREE.Vector3): void {
        const { values, size } = this, start = slot * size;
        if (values[start] !== Math.fround(x) || values[start + 1] !== Math.fround(y) || values[start + 2] !== Math.fround(z)) {
            for (let i = start; i < start + size; i += 3) {
                values[i] = x;
                values[i + 1] = y;
                values[i + 2] = z;
            }
            this.upload(slot);
        }
    }
    /** The same numbers for all vertices. */
    setAll(slot: number, numbers: readonly number[]): void {
        const { values, size } = this, start = slot * size;
        for (let i = 0; i < size; i++) {
            values[start + i] = numbers[i % numbers.length];
        }
        this.upload(slot);
    }
    clear(slot: number): void {
        this.values.fill(0, slot * this.size, (slot + 1) * this.size);
        this.upload(slot);
    }
    private upload(slot: number): void {
        this.uploads.touch(slot);
        this.uploads.flush();
    }
}
export class BatchShpBuilder {
    private shpFile: ShpFile;
    private palette: any;
    private camera: THREE.Camera;
    private textureCache: Map<ShpFile, ShpTextureAtlas>;
    private opacity: number;
    private transparent: boolean;
    private batchSize: number;
    private scale: number;
    private snowHold: SnowHold;
    /** Sprites are drawn in the order of their slots. They get one when the mesh is built. */
    private slotByItem = new Map<BatchItem, number | undefined>();
    private freeSlots: number[] = [];
    private usedSlots: number = 0;
    private capacity: number = 0;
    private atlas?: ShpTextureAtlas;
    private mesh?: THREE.Mesh<THREE.BufferGeometry, PaletteBasicMaterial>;
    private positions!: SpriteAttribute;
    private uvs!: SpriteAttribute;
    private lights!: SpriteAttribute;
    private wears?: SpriteAttribute;
    private wearPlaces?: SpriteAttribute;
    private swayPlaces?: SpriteAttribute;
    private swayImages?: SpriteAttribute;
    /** @param sways Some of the sprites have a `sway` */
    constructor(shpFile: ShpFile, palette: any, camera: THREE.Camera, textureCache: Map<any, any>, opacity: number = 1, transparent: boolean = false, batchSize: number = 10000, scale: number = 1, snowHold: SnowHold = SnowHold.None, private readonly sways: boolean = false) {
        this.shpFile = shpFile;
        this.palette = palette;
        this.camera = camera;
        this.textureCache = textureCache;
        this.opacity = opacity;
        this.transparent = transparent;
        this.batchSize = batchSize;
        this.scale = scale;
        this.snowHold = snowHold;
    }
    private initTexture(): void {
        if (this.textureCache.has(this.shpFile)) {
            this.atlas = this.textureCache.get(this.shpFile)!;
        }
        else {
            const atlas = new ShpTextureAtlas().fromShpFile(this.shpFile);
            this.textureCache.set(this.shpFile, atlas);
            this.atlas = atlas;
        }
    }
    private getSpriteGeometryOptions(item: BatchItem) {
        const image = this.shpFile.getImage(item.frameNo);
        const offset = {
            x: image.x - item.shpFile.width / 2 + item.offset.x,
            y: image.y - item.shpFile.height / 2 + item.offset.y,
        };
        return {
            texture: this.atlas!.getTexture(),
            textureArea: this.atlas!.getTextureArea(item.frameNo),
            flat: item.flat,
            depth: item.depth,
            align: { x: 1, y: -1 },
            offset: offset,
            camera: this.camera,
            scale: this.scale,
        };
    }
    setPalette(palette: any): void {
        this.palette = palette;
        if (this.mesh) {
            this.mesh.material.palette = TextureUtils.textureFromPalette(palette);
        }
    }
    build(): THREE.Mesh {
        if (this.mesh) {
            return this.mesh;
        }
        this.initTexture();
        const material = new PaletteBasicMaterial({
            map: this.atlas!.getTexture(),
            palette: TextureUtils.textureFromPalette(this.palette),
            alphaTest: this.transparent ? 0.05 : 0.5,
            flatShading: true,
            transparent: this.transparent,
            opacity: this.opacity,
            useVertexColorMult: true,
            snowHold: this.snowHold,
            sways: this.sways,
        });
        const mesh = new THREE.Mesh(this.createGeometry(Math.max(FIRST_CAPACITY, this.slotByItem.size)), material);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        mesh.visible = false;
        // It stays like that in the 3D view if there are models for all that it shows.
        setLate(mesh, true);
        this.mesh = mesh;
        for (const item of this.slotByItem.keys()) {
            this.show(item);
        }
        return mesh;
    }
    private createGeometry(capacity: number): THREE.BufferGeometry {
        this.capacity = Math.min(capacity, this.batchSize);
        const geometry = new THREE.BufferGeometry();
        this.positions = new SpriteAttribute(geometry, "position", 3, this.capacity, this.positions);
        this.uvs = new SpriteAttribute(geometry, "uv", 2, this.capacity, this.uvs);
        this.lights = new SpriteAttribute(geometry, "vertexColorMult", 3, this.capacity, this.lights);
        if (this.snowHold !== SnowHold.None) {
            this.wears = new SpriteAttribute(geometry, "wear", 4, this.capacity, this.wears);
            this.wearPlaces = new SpriteAttribute(geometry, "wearPlace", 4, this.capacity, this.wearPlaces);
        }
        if (this.sways) {
            this.swayPlaces = new SpriteAttribute(geometry, "swayPlace", 4, this.capacity, this.swayPlaces);
            this.swayImages = new SpriteAttribute(geometry, "swayImage", 4, this.capacity, this.swayImages);
        }
        const triangles = SPRITE_TRIANGLES.length, vertices = SpriteUtils.VERTICES_PER_SPRITE;
        const IndexArray = this.capacity * vertices > 65535 ? Uint32Array : Uint16Array;
        const index = new IndexArray(this.capacity * triangles);
        for (let i = 0; i < index.length; i++) {
            index[i] = SPRITE_TRIANGLES[i % triangles] + Math.floor(i / triangles) * vertices;
        }
        geometry.setIndex(new THREE.BufferAttribute(index, 1));
        return geometry;
    }
    private grow(mesh: THREE.Mesh): void {
        const previous = mesh.geometry;
        mesh.geometry = this.createGeometry(this.capacity * 2);
        // Decides the drawing order between translucent meshes, which must not change on the way.
        mesh.geometry.boundingSphere = previous.boundingSphere;
        previous.dispose();
    }
    add(item: BatchItem): void {
        if (!this.slotByItem.has(item)) {
            if (this.isFull()) {
                throw new Error("Batch is full");
            }
            this.slotByItem.set(item, undefined);
            if (this.mesh) {
                this.show(item);
            }
        }
    }
    private show(item: BatchItem): void {
        const mesh = this.mesh!;
        const slot = this.freeSlots.pop() ?? this.usedSlots++;
        if (slot >= this.capacity) {
            this.grow(mesh);
        }
        this.slotByItem.set(item, slot);
        mesh.geometry.setDrawRange(0, this.usedSlots * SPRITE_TRIANGLES.length);
        mesh.visible = true;
        this.setSprite(slot, item);
    }
    private setSprite(slot: number, item: BatchItem): void {
        const { x, y, z } = item.position;
        const options = this.getSpriteGeometryOptions(item);
        const geometry = SpriteUtils.createSpriteGeometry(item.sway ? withRoom(options) : options).translate(x, y, z);
        this.positions.set(slot, geometry.attributes.position.array);
        this.uvs.set(slot, geometry.attributes.uv.array);
        if (this.wearPlaces) {
            setWearPlace(geometry, options, item.wear && this.shpFile.getImage(item.frameNo), this.palette);
            this.wearPlaces.set(slot, geometry.attributes.wearPlace.array);
            this.wears!.setAll(slot, (item.wear ?? PLAIN_WEAR).toArray());
        }
        if (this.swayPlaces) {
            const { x, y, width, height } = options.textureArea, { sway = FIRM } = item;
            this.swayPlaces.setAll(slot, toSwayPlace(sway, -options.offset.x, -options.offset.y));
            this.swayImages!.setAll(slot, [x, y, width, height]);
        }
        this.setLight(slot, item);
    }
    private setLight(slot: number, { lightMult = NEUTRAL_LIGHT }: BatchItem): void {
        this.lights.setColor(slot, lightMult);
    }
    has(item: BatchItem): boolean {
        return this.slotByItem.has(item);
    }
    remove(item: BatchItem): void {
        const slot = this.slotByItem.get(item);
        this.slotByItem.delete(item);
        if (slot !== undefined) {
            // Without any area the sprite costs no pixels.
            this.positions.clear(slot);
            this.freeSlots.push(slot);
            this.mesh!.visible = !this.isEmpty();
        }
    }
    update(item: BatchItem): void {
        const slot = this.slotByItem.get(item);
        if (slot !== undefined) {
            this.setSprite(slot, item);
        }
    }
    isFull(): boolean {
        return this.slotByItem.size === this.batchSize;
    }
    isEmpty(): boolean {
        return this.slotByItem.size === 0;
    }
    updateLighting(): void {
        this.slotByItem.forEach((slot, item) => {
            if (slot !== undefined) {
                this.setLight(slot, item);
            }
        });
    }
    dispose(): void {
        this.mesh?.geometry.dispose();
        this.mesh?.material.dispose();
    }
}
/** The same picture with room to bend on both sides. The shader leaves it empty. */
function withRoom<T extends { textureArea: { x: number; y: number; width: number; height: number }; offset: { x: number; y: number } }>(options: T): T {
    const { textureArea: area, offset } = options;
    return { ...options, textureArea: { ...area, x: area.x - SWAY_ROOM, width: area.width + 2 * SWAY_ROOM }, offset: { x: offset.x - SWAY_ROOM, y: offset.y } };
}
