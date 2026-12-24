import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { BatchedMesh } from "@/engine/gfx/batch/BatchedMesh";
import { NO_GEOMETRY, makeGeometryLate } from "@/engine/gfx/lateGeometry";
import { VxlBuilder } from "@/engine/renderable/builder/VxlBuilder";
import { measureVoxels } from "@/engine/renderable/builder/vxlGeometry/measureVoxels";
import { PalettePhongMaterial } from "@/engine/gfx/material/PalettePhongMaterial";
import { placeModel } from "@/engine/gfx/weathering/modelPlace";
import type { Wear } from "@/engine/gfx/weathering/weathering";
import type { Section } from "@/data/vxl/Section";
import { VxlFile } from "@/data/VxlFile";
import { HvaFile } from "@/data/HvaFile";
import { Palette } from "@/data/Palette";
import * as THREE from "three";
/** Share of the height of a model that splashes of mud reach at most. The top stays clean. */
const DIRT_REACH = 0.8;
export class VxlBatchedBuilder extends VxlBuilder {
    private static materialCache = new Map<THREE.Texture, {
        material: PalettePhongMaterial;
        usages: number;
    }>();
    private vxlFile: VxlFile;
    private hvaFile?: HvaFile;
    private palettes: Palette[];
    private palette: Palette;
    private vxlGeometryPool: any;
    private clippingPlanes: THREE.Plane[] = [];
    private opacity: number = 1;
    private castShadow: boolean = true;
    private materialCacheKey?: THREE.Texture;
    private extraLight: any;
    private extent?: { bottom: number; top: number };
    private hasEngine?: boolean;
    /** What nobody has looked at so far. */
    private readonly unseen = new Map<THREE.Mesh, Section>();
    /** @param isSeen Whether the model will be drawn. If not, it is built only when somebody asks for its geometry. */
    constructor(vxlFile: VxlFile, hvaFile: HvaFile | undefined, palettes: Palette[], palette: Palette, vxlGeometryPool: any, camera: any, private readonly isSeen: () => boolean = () => true) {
        super(camera);
        this.vxlFile = vxlFile;
        this.hvaFile = hvaFile;
        this.palettes = palettes;
        this.palette = palette;
        this.vxlGeometryPool = vxlGeometryPool;
    }
    createVxlMeshes(): Map<string, BatchedMesh> {
        const texture = TextureUtils.textureFromPalettes(this.palettes);
        const material = this.useMaterial(texture);
        this.materialCacheKey = texture;
        const paletteIndex = this.getPaletteIndex(this.palette);
        const sections = this.vxlFile.sections;
        const meshes = new Map<string, BatchedMesh>();
        const isSeen = this.isSeen();
        sections.forEach((section: any, index: number) => {
            const geometry = isSeen ? this.vxlGeometryPool.get(section) : NO_GEOMETRY;
            const mesh = new BatchedMesh(geometry, material);
            if (!isSeen) {
                this.unseen.set(mesh, section);
                makeGeometryLate(mesh, () => this.buildLate(mesh, section));
            }
            let matrix = section.transfMatrix;
            const hvaSection = this.hvaFile?.sections[index];
            if (hvaSection) {
                matrix = section.scaleHvaMatrix(hvaSection.getMatrix(0));
            }
            mesh.applyMatrix4(matrix);
            meshes.set(section.name, mesh);
            mesh.castShadow = this.castShadow;
            mesh.setPaletteIndex(paletteIndex);
            if (this.extraLight) {
                mesh.setExtraLight(this.extraLight);
            }
            mesh.setOpacity(this.opacity);
            mesh.setClippingPlanes(this.clippingPlanes);
        });
        return meshes;
    }
    private buildLate(mesh: THREE.Mesh, section: Section): THREE.BufferGeometry {
        const geometry = this.vxlGeometryPool.get(section);
        this.unseen.delete(mesh);
        if (this.hasEngine !== undefined) {
            placeModel(geometry, section, this.palette, this.hasEngine);
        }
        return geometry;
    }
    protected override boxOf(mesh: THREE.Mesh): THREE.Box3 | null {
        const section = this.unseen.get(mesh);
        return section ? measureVoxels(section) : super.boxOf(mesh);
    }
    private useMaterial(texture: THREE.Texture): PalettePhongMaterial {
        let cached = VxlBatchedBuilder.materialCache.get(texture);
        let material: PalettePhongMaterial;
        if (cached) {
            material = cached.material;
            cached.usages++;
        }
        else {
            material = new PalettePhongMaterial({
                palette: texture,
                paletteCount: this.palettes.length,
                vertexColors: true,
                transparent: true
            });
            cached = { material, usages: 1 };
            VxlBatchedBuilder.materialCache.set(texture, cached);
        }
        return material;
    }
    private freeMaterial(): void {
        const cached = VxlBatchedBuilder.materialCache.get(this.materialCacheKey);
        if (cached) {
            if (cached.usages === 1) {
                VxlBatchedBuilder.materialCache.delete(this.materialCacheKey);
                cached.material.dispose();
            }
            else {
                cached.usages--;
            }
        }
    }
    private getPaletteIndex(palette: Palette): number {
        const index = this.palettes.findIndex((p) => p.hash === palette.hash);
        if (index === -1) {
            throw new Error("Provided palette not found in the list of available palettes");
        }
        return index;
    }
    setPalette(palette: Palette): void {
        this.palette = palette;
        if (this.object && this.sections) {
            const index = this.getPaletteIndex(palette);
            this.sections.forEach((section: any) => section.setPaletteIndex(index));
        }
    }
    setExtraLight(light: any): void {
        this.extraLight = light;
        if (this.object && this.sections) {
            this.sections.forEach((section: any) => section.setExtraLight(light));
        }
    }
    /**
     * Mud on the lower part of the model.
     * @param amount 0 = clean, 1 = as high as it gets
     * @param dampness 1 = fresh and dark, 0 = dried to light dust
     */
    setDirt(amount: number, dampness: number): void {
        if (!this.sections) {
            return;
        }
        const { bottom, top } = this.extent ??= this.measure();
        const edge = bottom + (top - bottom) * DIRT_REACH * amount;
        this.sections.forEach((section: any) => {
            // From the space of the model into that of the section, both have their z axis up.
            const { 10: scale, 14: height } = section.matrix.elements;
            section.dirt.set(amount > 0 && scale > 0.1 ? (edge - height) / scale : -Infinity, dampness);
        });
    }
    override setWear(wear: Wear, hasEngine: boolean = false): void {
        this.hasEngine = hasEngine;
        for (const section of this.vxlFile.sections) {
            const mesh = this.sections?.get(section.name) as BatchedMesh | undefined;
            if (mesh) {
                mesh.wear = wear;
                if (!this.unseen.has(mesh)) {
                    placeModel(mesh.geometry, section, this.palette, hasEngine);
                }
            }
        }
    }
    /** Lowest and highest point of all sections together. */
    private measure(): { bottom: number; top: number } {
        const all = new THREE.Box3();
        const box = new THREE.Box3();
        this.sections!.forEach((mesh) => all.union(box.copy(this.boxOf(mesh)!).applyMatrix4(mesh.matrix)));
        return { bottom: all.min.z, top: all.max.z };
    }
    setShadow(castShadow: boolean): void {
        this.castShadow = castShadow;
        this.sections?.forEach((section: any) => {
            section.castShadow = castShadow;
        });
    }
    setClippingPlanes(planes: any[]): void {
        this.clippingPlanes = planes;
        if (this.object && this.sections) {
            this.sections.forEach((section: any) => section.setClippingPlanes(planes));
        }
    }
    setOpacity(opacity: number): void {
        this.opacity = opacity;
        if (this.object && this.sections) {
            this.sections.forEach((section: any) => section.setOpacity(opacity));
        }
    }
    dispose(): void {
        if (this.object) {
            this.freeMaterial();
            this.object = undefined;
        }
    }
}
