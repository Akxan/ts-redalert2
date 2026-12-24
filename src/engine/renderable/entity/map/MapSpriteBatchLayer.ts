import { Coords } from "@/game/Coords";
import { ImageFinder } from "@/engine/ImageFinder";
import { SnowHold } from "@/engine/gfx/material/snowCover";
import { swayOf, type Sway } from "@/engine/gfx/sway/swayOf";
import { wearOf } from "@/engine/gfx/weathering/wearOf";
import type { Wear } from "@/engine/gfx/weathering/weathering";
import { BatchShpBuilder } from "@/engine/renderable/builder/BatchShpBuilder";
import { ShpAggregator } from "@/engine/renderable/builder/ShpAggregator";
import { isManMade } from "@/engine/renderable/entity/map/manMade";
import { MapSpriteTranslation } from "@/engine/renderable/MapSpriteTranslation";
import { ShadowRenderable } from "@/engine/renderable/ShadowRenderable";
import { isNotNullOrUndefined } from "@/util/typeGuard";
import type { PaletteBasicMaterial } from "@/engine/gfx/material/PaletteBasicMaterial";
import * as THREE from "three";
interface BatchShpSpec {
    shpFile: any;
    frameNo: number;
    depth: number;
    flat: boolean;
    position: THREE.Vector3;
    offset: THREE.Vector2;
    lightMult?: THREE.Color;
    wear?: Wear;
    sway?: Sway;
}
interface ObjectSpecs {
    main: BatchShpSpec;
    shadow?: BatchShpSpec;
    /** Something else is drawn in its place. */
    isHidden?: boolean;
}
export class MapSpriteBatchLayer {
    private label: string;
    private spriteUseDepth: (obj: any) => number;
    private theater: any;
    private art: any;
    private imageFinder: ImageFinder;
    private camera: any;
    private lighting: any;
    private shpAggregator: ShpAggregator;
    private textureCache: Map<string, any>;
    private batchShpSpecsByObject: Map<any, ObjectSpecs>;
    private batchShpBuilders: Map<string, BatchShpBuilder[]>;
    private shadowBatchShpBuilders: BatchShpBuilder[];
    private batchedObjectRules: Set<any>;
    private aggregatedImageData: any;
    private target?: THREE.Object3D;
    public meshRenderOrder: number = 0;
    public meshNoDepth: boolean = false;
    /** For all objects of this layer except ore. */
    public snowHold: SnowHold = SnowHold.None;
    /** Its objects give way to the wind, each in its own way. */
    public sways: boolean = false;
    /** Otherwise ore is drawn as one field by somebody else. */
    private showsOre: boolean = true;
    constructor(label: string, batchedObjectRules: any[], spriteUseDepth: (obj: any) => number, theater: any, art: any, imageFinder: ImageFinder, camera: any, lighting: any, shpAggregator: ShpAggregator) {
        this.label = label;
        this.spriteUseDepth = spriteUseDepth;
        this.theater = theater;
        this.art = art;
        this.imageFinder = imageFinder;
        this.camera = camera;
        this.lighting = lighting;
        this.shpAggregator = shpAggregator;
        this.textureCache = new Map();
        this.batchShpSpecsByObject = new Map();
        this.batchShpBuilders = new Map();
        this.shadowBatchShpBuilders = [];
        this.batchedObjectRules = new Set(batchedObjectRules);
        this.aggregatedImageData = this.createAggregatedShpFile(`agg_${label}.shp`);
    }
    get3DObject(): THREE.Object3D | undefined {
        return this.target;
    }
    create3DObject(): void {
        let obj = this.get3DObject();
        if (!obj) {
            obj = new THREE.Object3D();
            obj.name = this.label;
            obj.matrixAutoUpdate = false;
            this.target = obj;
        }
    }
    private createAggregatedShpFile(filename: string): any {
        const shpFrameInfos = [...this.batchedObjectRules.values()]
            .map((rule) => {
            const objectArt = this.art.getObject(rule.name, rule.type);
            let imageData;
            try {
                imageData = this.imageFinder.findByObjectArt(objectArt);
            }
            catch (error) {
                if (error instanceof ImageFinder.MissingImageError)
                    return;
                throw error;
            }
            return ShpAggregator.getShpFrameInfo(imageData, objectArt.hasShadow);
        })
            .filter(isNotNullOrUndefined);
        return this.shpAggregator.aggregate(shpFrameInfos, filename);
    }
    update(deltaTime: number): void { }
    /** Without a list the light of the whole map has changed. */
    updateLighting(tiles?: any[]): void {
        const changedTiles = tiles && new Set(tiles);
        this.batchShpSpecsByObject.forEach((specs, obj) => {
            if (!changedTiles || changedTiles.has(obj.tile)) {
                specs.main.lightMult?.copy(this.lighting.compute(obj.art.lightingType, obj.tile));
            }
        });
        [...this.batchShpBuilders.values()]
            .flat()
            .forEach((builder) => builder.updateLighting());
    }
    shouldBeBatched(obj: any): boolean {
        // Crates are transient overlays with separate main and shadow SHP
        // frames. Render them individually so water crates do not depend on
        // the shared map-overlay batch for their visible image.
        return !obj.rules.crate && this.batchedObjectRules.has(obj.rules);
    }
    private getBatchKey(obj: any): string {
        return [obj.art.paletteType, obj.art.customPaletteName, this.getSnowHold(obj), !!obj.rules.tiberium].join("_");
    }
    private getSnowHold(obj: any): SnowHold {
        return obj.rules.tiberium ? SnowHold.None : this.snowHold;
    }
    addObject(obj: any): void {
        const main = this.buildBatchShpSpec(obj, this.aggregatedImageData);
        if (obj.isTerrain() && !isManMade(obj.name)) {
            main.wear = undefined;
        }
        const shadow = obj.art.hasShadow ? this.buildShadowBatchShpSpec(main, this.aggregatedImageData) : undefined;
        const specs: ObjectSpecs = { main, shadow };
        this.batchShpSpecsByObject.set(obj, specs);
        this.fillIn(obj, specs);
    }
    /** What is hidden still follows the match, so that it is right when it is shown again. */
    setObjectVisible(obj: any, isVisible: boolean): void {
        const specs = this.batchShpSpecsByObject.get(obj);
        if (specs && !specs.isHidden !== isVisible) {
            specs.isHidden = !isVisible;
            if (isVisible) {
                this.fillIn(obj, specs);
            }
            else {
                this.takeOut(obj, specs);
            }
        }
    }
    /** What this layer knows of ore stays, so that the mouse finds it and its pictures can come back. */
    setOreVisible(isVisible: boolean): void {
        if (this.showsOre === isVisible) {
            return;
        }
        this.showsOre = isVisible;
        this.batchShpSpecsByObject.forEach((specs, obj) => {
            if (obj.rules.tiberium && !specs.isHidden) {
                if (isVisible) {
                    this.fillIn(obj, specs);
                }
                else {
                    this.takeOut(obj, specs);
                }
            }
        });
    }
    private fillIn(obj: any, { main, shadow }: ObjectSpecs): void {
        if (obj.rules.tiberium && !this.showsOre) {
            return;
        }
        const batchKey = this.getBatchKey(obj);
        let builders = this.batchShpBuilders.get(batchKey);
        if (!builders) {
            builders = [];
            this.batchShpBuilders.set(batchKey, builders);
        }
        let availableBuilder = builders.find((builder) => !builder.isFull());
        if (!availableBuilder) {
            if (!this.get3DObject())
                throw new Error("Not implemented");
            const palette = this.theater.getPalette(obj.art.paletteType, obj.art.customPaletteName);
            const newBuilder = new BatchShpBuilder(this.aggregatedImageData.file, palette, this.camera, this.textureCache, undefined, undefined, undefined, Coords.ISO_WORLD_SCALE, this.getSnowHold(obj), this.sways);
            builders.push(newBuilder);
            const mesh = newBuilder.build();
            mesh.renderOrder = this.meshRenderOrder;
            if (obj.rules.tiberium) {
                (mesh.material as PaletteBasicMaterial).showCraters();
            }
            if (this.meshNoDepth) {
                const mat = mesh.material as THREE.Material;
                mat.depthTest = false;
                mat.depthWrite = false;
            }
            this.get3DObject()!.add(mesh);
            availableBuilder = newBuilder;
        }
        availableBuilder.add(main as any);
        if (shadow) {
            let shadowBuilder = this.shadowBatchShpBuilders.find((builder) => !builder.isFull());
            if (!shadowBuilder) {
                if (!this.get3DObject())
                    throw new Error("Not implemented");
                const newShadowBuilder = new BatchShpBuilder(this.aggregatedImageData.file, ShadowRenderable.getOrCreateShadowPalette(), this.camera, this.textureCache, 0.5, true, undefined, Coords.ISO_WORLD_SCALE, SnowHold.None, this.sways);
                this.shadowBatchShpBuilders.push(newShadowBuilder);
                const shadowMesh = newShadowBuilder.build();
                (shadowMesh.material as PaletteBasicMaterial).showShade();
                shadowMesh.renderOrder = this.meshRenderOrder;
                if (this.meshNoDepth) {
                    const mat = shadowMesh.material as THREE.Material;
                    mat.depthTest = false;
                    mat.depthWrite = false;
                }
                this.get3DObject()!.add(shadowMesh);
                shadowBuilder = newShadowBuilder;
            }
            shadowBuilder.add(shadow as any);
        }
    }
    private buildBatchShpSpec(obj: any, aggregatedData: any): BatchShpSpec {
        const foundation = obj.getFoundation();
        const spriteTranslation = new MapSpriteTranslation(foundation.width, foundation.height);
        const worldPosition = obj.position.worldPosition.clone();
        const { spriteOffset, anchorPointWorld } = spriteTranslation.compute();
        worldPosition.x += anchorPointWorld.x;
        worldPosition.z += anchorPointWorld.y;
        const imageData = this.imageFinder.findByObjectArt(obj.art);
        const imageIndex = aggregatedData.imageIndexes.get(imageData);
        if (imageIndex === undefined) {
            throw new Error("SHP file not found in aggregated image data");
        }
        return {
            shpFile: imageData,
            frameNo: imageIndex,
            depth: this.spriteUseDepth(obj),
            flat: obj.art.flat,
            position: worldPosition,
            offset: spriteOffset.clone().add(obj.art.getDrawOffset()),
            lightMult: this.lighting.compute(obj.art.lightingType, obj.tile),
            wear: wearOf(obj).body,
            sway: this.sways ? swayOf(obj) : undefined,
        };
    }
    private buildShadowBatchShpSpec(mainSpec: BatchShpSpec, aggregatedData: any): BatchShpSpec {
        const imageIndex = aggregatedData.imageIndexes.get(mainSpec.shpFile);
        if (imageIndex === undefined) {
            throw new Error("SHP file not found in aggregated image data");
        }
        const { sway } = mainSpec;
        return {
            ...mainSpec,
            position: mainSpec.position.clone().add(new THREE.Vector3(0, 0.1, 0)),
            flat: true,
            frameNo: imageIndex + aggregatedData.file.numImages / 2,
            lightMult: undefined,
            sway: sway && sway.give > 0 ? { ...sway, height: aggregatedData.file.getImage(imageIndex).height } : undefined,
        };
    }
    removeObject(obj: any): void {
        const specs = this.batchShpSpecsByObject.get(obj);
        if (specs) {
            this.takeOut(obj, specs);
            this.batchShpSpecsByObject.delete(obj);
        }
    }
    private takeOut(obj: any, { main, shadow }: ObjectSpecs): void {
        this.removeFrom(this.batchShpBuilders.get(this.getBatchKey(obj)) ?? [], main);
        if (shadow) {
            this.removeFrom(this.shadowBatchShpBuilders, shadow);
        }
    }
    private removeFrom(builders: BatchShpBuilder[], spec: BatchShpSpec): void {
        const builder = builders.find((builder) => builder.has(spec as any));
        builder?.remove(spec as any);
        if (builder?.isEmpty() && builders.length > 1) {
            this.get3DObject()?.remove(builder.build());
            builder.dispose();
            builders.splice(builders.indexOf(builder), 1);
        }
    }
    /** Takes the picture or the shadow of an object away, for effects that draw it in their own way, or brings it back. */
    setPartVisible(obj: any, part: "main" | "shadow", visible: boolean): void {
        const specs = this.batchShpSpecsByObject.get(obj), spec = specs?.[part];
        const builders = part === "main" ? this.batchShpBuilders.get(this.getBatchKey(obj)) ?? [] : this.shadowBatchShpBuilders;
        const current = spec && builders.find((builder) => builder.has(spec as any));
        if (!visible) {
            current?.remove(spec as any);
        }
        else if (spec && !current && !specs?.isHidden && (this.showsOre || !obj.rules.tiberium)) {
            builders.find((builder) => !builder.isFull())?.add(spec as any);
        }
    }
    hasObject(obj: any): boolean {
        return this.batchShpSpecsByObject.has(obj);
    }
    getObjectFrameCount(obj: any): number {
        const specs = this.batchShpSpecsByObject.get(obj);
        if (!specs) {
            throw new Error(`Batch SHP spec for object "${obj.name}" not found`);
        }
        return specs.main.shpFile.numImages * (specs.shadow ? 0.5 : 1);
    }
    setObjectFrame(obj: any, frameIndex: number): void {
        const specs = this.batchShpSpecsByObject.get(obj);
        if (!specs) {
            throw new Error(`Batch SHP spec for object "${obj.name}" not found`);
        }
        if (frameIndex >= specs.main.shpFile.numImages * (specs.shadow ? 0.5 : 1)) {
            return;
        }
        const baseImageIndex = this.aggregatedImageData.imageIndexes.get(specs.main.shpFile);
        specs.main.frameNo = baseImageIndex + frameIndex;
        if (specs.shadow) {
            specs.shadow.frameNo = specs.main.frameNo + this.aggregatedImageData.file.numImages / 2;
        }
        const batchKey = this.getBatchKey(obj);
        const mainBuilder = this.batchShpBuilders
            .get(batchKey)
            ?.find((builder) => builder.has(specs.main as any));
        mainBuilder?.update(specs.main as any);
        if (specs.shadow) {
            const shadowBuilder = this.shadowBatchShpBuilders.find((builder) => builder.has(specs.shadow as any));
            shadowBuilder?.update(specs.shadow as any);
        }
    }
    dispose(): void {
        [
            ...this.batchShpBuilders.values(),
            ...this.shadowBatchShpBuilders,
        ]
            .flat()
            .forEach((builder) => builder.dispose());
        [...this.textureCache.values()].forEach((texture) => texture.dispose());
        this.textureCache.clear();
    }
}
