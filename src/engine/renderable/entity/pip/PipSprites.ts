import * as THREE from "three";
import { IndexedBitmap } from "@/data/Bitmap";
import type { Palette } from "@/data/Palette";
import { Coords } from "@/game/Coords";
import { BufferGeometryUtils } from "@/engine/gfx/BufferGeometryUtils";
import { SpriteUtils } from "@/engine/gfx/SpriteUtils";
import { TextureAtlas } from "@/engine/gfx/TextureAtlas";
import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { PaletteBasicMaterial } from "@/engine/gfx/material/PaletteBasicMaterial";
import { createGroupTexture, createIdleTexture, createLabelTexture, GROUP_BOX } from "./pipTextures";
interface ShpImage {
    x: number;
    y: number;
    width: number;
    height: number;
    imageData: Uint8Array;
}
interface ShpFile {
    width: number;
    height: number;
    numImages: number;
    getImage(index: number): ShpImage;
}
export interface PipImageFinder {
    find(name: string, useTheaterExtension: boolean): ShpFile;
}
interface HealthConditions {
    conditionYellow: number;
    conditionRed: number;
}
/** Frames of pips.shp */
export enum PipFrame {
    Empty = 0,
    Green = 1,
    Yellow = 2,
    Red = 4,
    FreeSlot = 6,
    TakenSlot = 7,
    Veteran = 13,
    UnitGreen = 15,
    UnitYellow = 16,
    UnitRed = 17
}
/** Frames of pips2.shp */
export enum CargoFrame {
    Empty = 0,
    Yellow = 2,
    Green = 3,
    Red = 4,
    Blue = 5,
    Ammo = 12,
    NoAmmo = 13
}
const BORDER_WIDTH = 1;
export const BUILDING_PIP_SPACING = 4 * Coords.ISO_WORLD_SCALE;
interface UnitBar {
    readonly maxPips: number;
    readonly texture: THREE.Texture;
    readonly material: THREE.Material;
    readonly geometries: Map<number, THREE.BufferGeometry>;
    readonly border: THREE.BufferGeometry;
}
/** Health, freight and ranks. */
export function createPipMaterial(map: THREE.Texture, palette: Palette): THREE.Material {
    return new PaletteBasicMaterial({ map, palette: TextureUtils.textureFromPalette(palette), alphaTest: 0.5, transparent: true, depthTest: false });
}
/** Numbers of groups and words over something that is selected. */
export function createLabelMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({
        map,
        alphaTest: 0.5,
        transparent: true,
        depthTest: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
    });
}
/** Pictures of the overlay from the game files, with the geometries and materials that all objects share. */
export class PipSprites {
    private static current?: PipSprites;
    readonly borders: ShpFile;
    readonly pips: ShpFile;
    readonly cargo: ShpFile;
    readonly material: THREE.Material;
    private readonly atlas = new TextureAtlas();
    private readonly bitmaps = new Map<ShpImage, IndexedBitmap>();
    private readonly geometries = new Map<ShpImage, THREE.BufferGeometry>();
    private readonly buildingBars = new Map<string, THREE.BufferGeometry>();
    private readonly unitBars = new Map<boolean, UnitBar>();
    private readonly labelMaterials = new Map<string, THREE.MeshBasicMaterial>();
    static acquire(imageFinder: PipImageFinder, palette: Palette, camera: THREE.Camera, conditions: HealthConditions): PipSprites {
        return (PipSprites.current ??= new PipSprites(imageFinder, palette, camera, conditions));
    }
    static clear(): void {
        PipSprites.current?.dispose();
        PipSprites.current = undefined;
    }
    private constructor(imageFinder: PipImageFinder, private readonly palette: Palette, private readonly camera: THREE.Camera, private readonly conditions: HealthConditions) {
        this.borders = imageFinder.find("pipbrd", false);
        this.pips = imageFinder.find("pips", false);
        this.cargo = imageFinder.find("pips2", false);
        const files = [this.borders, this.pips, this.cargo];
        for (const file of files) {
            for (let i = 0; i < file.numImages; i++) {
                const image = file.getImage(i);
                this.bitmaps.set(image, new IndexedBitmap(image.width, image.height, image.imageData));
            }
        }
        this.atlas.pack([...this.bitmaps.values()]);
        this.material = this.createPaletteMaterial(this.atlas.getTexture());
        for (const file of files) {
            for (let i = 0; i < file.numImages; i++) {
                const image = file.getImage(i);
                this.geometries.set(image, this.createGeometry(image, { x: 1, y: -1 }, {
                    x: image.x - Math.floor(file.width / 2),
                    y: image.y - Math.floor(file.height / 2),
                }));
            }
        }
    }
    private createPaletteMaterial(texture: THREE.Texture): THREE.Material {
        return createPipMaterial(texture, this.palette);
    }
    private createGeometry(image: ShpImage, align: { x: number; y: number }, offset = { x: 0, y: 0 }): THREE.BufferGeometry {
        return SpriteUtils.createSpriteGeometry({
            texture: this.atlas.getTexture(),
            textureArea: this.atlas.getImageRect(this.bitmaps.get(image)!),
            align,
            offset,
            camera: this.camera,
            scale: Coords.ISO_WORLD_SCALE,
        });
    }
    getPip(frame: PipFrame): THREE.BufferGeometry {
        return this.geometries.get(this.pips.getImage(frame))!;
    }
    getCargoPip(frame: CargoFrame): THREE.BufferGeometry {
        return this.geometries.get(this.cargo.getImage(frame))!;
    }
    /** Width and height of the bar above a unit, border included. */
    getUnitBarImage(isInfantry: boolean): ShpImage {
        return this.borders.getImage(isInfantry ? 1 : 0);
    }
    getUnitPipWidth(): number {
        return this.pips.getImage(PipFrame.UnitGreen).width;
    }
    getMaxUnitPips(isInfantry: boolean): number {
        return this.getUnitBar(isInfantry).maxPips;
    }
    getUnitBorder(isInfantry: boolean): THREE.BufferGeometry {
        return this.getUnitBar(isInfantry).border;
    }
    getUnitHealthMaterial(isInfantry: boolean): THREE.Material {
        return this.getUnitBar(isInfantry).material;
    }
    getUnitHealth(isInfantry: boolean, pips: number): THREE.BufferGeometry {
        const { texture, geometries } = this.getUnitBar(isInfantry);
        let geometry = geometries.get(pips);
        if (!geometry) {
            const { width, height } = this.getUnitBarImage(isInfantry);
            geometry = SpriteUtils.createSpriteGeometry({
                texture,
                textureArea: { x: 0, y: (pips - 1) * height, width, height },
                align: { x: 0, y: 0 },
                camera: this.camera,
                scale: Coords.ISO_WORLD_SCALE,
            });
            geometries.set(pips, geometry);
        }
        return geometry;
    }
    private getUnitBar(isInfantry: boolean): UnitBar {
        let bar = this.unitBars.get(isInfantry);
        if (!bar) {
            const image = this.getUnitBarImage(isInfantry);
            const maxPips = Math.floor((image.width - 2 * BORDER_WIDTH) / this.getUnitPipWidth());
            const texture = this.createUnitHealthTexture(image, maxPips);
            bar = {
                maxPips,
                texture,
                material: this.createPaletteMaterial(texture),
                geometries: new Map(),
                border: this.createGeometry(image, { x: 0, y: 0 }),
            };
            this.unitBars.set(isInfantry, bar);
        }
        return bar;
    }
    /** One row per number of pips. */
    private createUnitHealthTexture({ width, height }: ShpImage, maxPips: number): THREE.Texture {
        const bitmap = new IndexedBitmap(width, height * maxPips);
        for (let pips = 1; pips <= maxPips; pips++) {
            const pipImage = this.pips.getImage(this.getUnitPipFrame(pips / maxPips));
            const pipBitmap = this.bitmaps.get(pipImage)!;
            for (let i = 0; i < pips; i++) {
                bitmap.drawIndexedImage(pipBitmap, pipImage.width * i + BORDER_WIDTH, (pips - 1) * height + BORDER_WIDTH);
            }
        }
        const data = new Uint8Array(bitmap.width * bitmap.height * 4);
        for (let i = 0; i < bitmap.data.length; i++) {
            data[i * 4 + 3] = bitmap.data[i];
        }
        const texture = new THREE.DataTexture(data, bitmap.width, bitmap.height, THREE.RGBAFormat);
        texture.minFilter = THREE.NearestFilter;
        texture.magFilter = THREE.NearestFilter;
        texture.flipY = true;
        texture.colorSpace = THREE.LinearSRGBColorSpace;
        texture.needsUpdate = true;
        return texture;
    }
    private getUnitPipFrame(health: number): PipFrame {
        if (health > this.conditions.conditionYellow) {
            return PipFrame.UnitGreen;
        }
        return health > this.conditions.conditionRed ? PipFrame.UnitYellow : PipFrame.UnitRed;
    }
    getMaxBuildingPips(foundationHeight: number): number {
        return Math.floor((foundationHeight * Coords.getWorldTileSize()) / BUILDING_PIP_SPACING);
    }
    getBuildingHealth(foundationHeight: number, pips: number, health: number): THREE.BufferGeometry {
        let frame = PipFrame.Red;
        if (health > 100 * this.conditions.conditionYellow) {
            frame = PipFrame.Green;
        }
        else if (health > 100 * this.conditions.conditionRed) {
            frame = PipFrame.Yellow;
        }
        const key = `${frame}_${foundationHeight}_${pips}`;
        let geometry = this.buildingBars.get(key);
        if (!geometry) {
            const parts: THREE.BufferGeometry[] = [];
            const maxPips = this.getMaxBuildingPips(foundationHeight);
            for (let i = 0; i < maxPips; i++) {
                parts.push(this.getPip(i < pips ? frame : PipFrame.Empty).clone().translate(BUILDING_PIP_SPACING, 0, BUILDING_PIP_SPACING * (i + 0.5)));
            }
            geometry = BufferGeometryUtils.mergeBufferGeometries(parts);
            this.buildingBars.set(key, geometry);
        }
        return geometry;
    }
    getGroupMaterial(color: string): THREE.MeshBasicMaterial {
        return this.getLabelMaterial("group_" + color, () => createGroupTexture(color));
    }
    getTextMaterial(text: string, color: string): THREE.MeshBasicMaterial {
        return this.getLabelMaterial(text + "_" + color, () => createLabelTexture(text, color));
    }
    getIdleMaterial(): THREE.MeshBasicMaterial {
        return this.getLabelMaterial("idle", createIdleTexture);
    }
    private getLabelMaterial(key: string, createTexture: () => THREE.Texture): THREE.MeshBasicMaterial {
        let material = this.labelMaterials.get(key);
        if (!material) {
            material = createLabelMaterial(createTexture());
            this.labelMaterials.set(key, material);
        }
        return material;
    }
    createGroupGeometry(group: number, texture: THREE.Texture): THREE.BufferGeometry {
        const { width, height } = GROUP_BOX;
        return SpriteUtils.createSpriteGeometry({
            texture,
            textureArea: { x: group * width, y: 0, width, height },
            align: { x: 1, y: -1 },
            camera: this.camera,
            scale: Coords.ISO_WORLD_SCALE,
        });
    }
    createLabelGeometry(texture: THREE.Texture): THREE.BufferGeometry {
        return SpriteUtils.createSpriteGeometry({
            texture,
            align: { x: 0, y: 0 },
            camera: this.camera,
            scale: Coords.ISO_WORLD_SCALE,
        });
    }
    private dispose(): void {
        this.atlas.dispose();
        this.material.dispose();
        this.geometries.forEach((geometry) => geometry.dispose());
        this.buildingBars.forEach((geometry) => geometry.dispose());
        this.unitBars.forEach(({ border, geometries, material, texture }) => {
            border.dispose();
            geometries.forEach((geometry) => geometry.dispose());
            material.dispose();
            texture.dispose();
        });
        this.labelMaterials.forEach((material) => {
            material.map?.dispose();
            material.dispose();
        });
    }
}
