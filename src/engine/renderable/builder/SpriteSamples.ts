import * as THREE from 'three';
import { Palette } from '@/data/Palette';
import { ShpFile } from '@/data/ShpFile';
import { ShpImage } from '@/data/ShpImage';
import { BatchedMesh, BatchMode } from '@/engine/gfx/batch/BatchedMesh';
import type { MeshBatch } from '@/engine/gfx/batch/MeshBatch';
import { MeshInstancingBatch } from '@/engine/gfx/batch/MeshInstancingBatch';
import { MeshMergingBatch } from '@/engine/gfx/batch/MeshMergingBatch';
import { SnowHold } from '@/engine/gfx/material/snowCover';
import { OverlayUtils } from '@/engine/gfx/OverlayUtils';
import { TextureUtils } from '@/engine/gfx/TextureUtils';
import { AlphaRenderable } from '../AlphaRenderable';
import { ShadowRenderable } from '../ShadowRenderable';
import { createLampMaterial } from '../entity/building/lampMaterial';
import { createLabelMaterial, createPipMaterial } from '../entity/pip/PipSprites';
import { BlobShadow } from '../entity/unit/BlobShadow';
import { setLate } from '@/engine/gfx/rehearsal/cues';
import { ShpBuilder } from './ShpBuilder';
import { createVoxelMaterial } from './VxlBatchedBuilder';
/** What units, effects and the map are drawn with. The rest looks the same to a graphics card. */
const HOLDS = [SnowHold.None, SnowHold.Roofs, SnowHold.Leaves];
/**
 * One empty picture of each kind that units, effects and the map may show. Nobody ever sees them, but as long as they are in a scene the
 * graphics card can get ready for all kinds before the first real one comes in the middle of a fight.
 */
export class SpriteSamples {
    readonly group = new THREE.Group();
    private readonly file = createFile();
    private readonly palette = new Palette(new Array(768).fill(0));
    private readonly batches: MeshBatch[] = [];
    private readonly sources: { dispose(): void }[] = [];
    /** @param isSolid In the 3D view models stand for trees, walls and ships */
    constructor(private readonly camera: THREE.Camera, useInstancing: boolean, isSolid = false) {
        const { group } = this;
        group.name = 'sprite_samples';
        group.visible = group.matrixAutoUpdate = false;
        for (const isTransparent of [false, true]) {
            HOLDS.forEach((hold) => this.add(this.createPicture(isTransparent, hold, true), isSolid && (hold === SnowHold.Leaves || isTransparent && hold === SnowHold.Roofs)));
            this.add(this.createPicture(isTransparent, SnowHold.None, false), isSolid && !isTransparent);
        }
        [new ShadowRenderable(this.file, camera, { x: 0, y: 0 }), new AlphaRenderable(this.file, camera, { x: 0, y: 0 })].forEach((picture) => this.addPicture(picture));
        // What a player does for the first time during a fight: selects somebody, looks how far a tower reaches, builds something with a lamp.
        const map = TextureUtils.textureFromPalette(this.palette), square = new THREE.PlaneGeometry(1, 1), circle = OverlayUtils.createGroundCircle(1, 0);
        const pip = createPipMaterial(map, this.palette), labels = [pip, createLabelMaterial(map), createLampMaterial(map, false), createLampMaterial(map, true)];
        [circle, new BatchedMesh(square, pip, BatchMode.Merging), ...labels.map((material) => new THREE.Mesh(square, material))].forEach((sample) => this.add(sample));
        this.sources.push(square, ...labels, circle.geometry, circle.material as THREE.Material);
        if (useInstancing) {
            // A ship ends at the water, which makes another shader of it.
            [[], [new THREE.Plane()]].forEach((planes) => this.add(this.createModel(planes), isSolid && planes.length > 0));
            const blob = new BlobShadow(undefined, 1, true);
            blob.create3DObject();
            this.add(blob.get3DObject()!);
        }
    }
    dispose(): void {
        this.group.removeFromParent();
        [...this.batches, ...this.sources].forEach((part) => part.dispose());
    }
    private createPicture(isTransparent: boolean, hold: SnowHold, isBatched: boolean): THREE.Mesh {
        const builder = new ShpBuilder(this.file, this.palette, this.camera);
        builder.setBatched(isBatched);
        if (isBatched) {
            builder.setBatchPalettes([this.palette]);
        }
        builder.setSnowHold(hold);
        builder.setForceTransparent(isTransparent);
        this.sources.push(builder);
        return builder.build();
    }
    private addPicture(picture: ShadowRenderable | AlphaRenderable): void {
        if (picture instanceof ShadowRenderable) {
            picture.setBatched(true);
        }
        picture.create3DObject();
        this.sources.push(picture);
        this.add(picture.get3DObject() as THREE.Mesh);
    }
    /** Whoever begins with soldiers alone sees the first vehicle later. */
    private createModel(clippingPlanes: THREE.Plane[]): THREE.Mesh {
        const geometry = new THREE.BufferGeometry();
        ['position', 'normal', 'color'].forEach((name) => geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(9), 3)));
        geometry.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2]), 1));
        const material = createVoxelMaterial(TextureUtils.textureFromPalettes([this.palette]), 1), mesh = new BatchedMesh(geometry, material);
        mesh.castShadow = true;
        mesh.setClippingPlanes(clippingPlanes);
        this.sources.push(geometry, material);
        return mesh;
    }
    /**
     * What is drawn together with others is put into a batch as in the match.
     * @param comesLate See `setLate`
     */
    private add(mesh: THREE.Mesh | THREE.Line, comesLate = false): void {
        const object = mesh instanceof BatchedMesh ? this.createBatch(mesh) : mesh;
        object.visible = !comesLate;
        setLate(object, comesLate);
        this.group.add(object);
    }
    private createBatch(mesh: BatchedMesh): THREE.Object3D {
        const batch = new (mesh.batchMode === BatchMode.Instancing ? MeshInstancingBatch : MeshMergingBatch)(1);
        batch.castShadow = mesh.castShadow;
        batch.clippingPlanes = mesh.getClippingPlanes();
        batch.create3DObject();
        batch.setMeshes([mesh]);
        this.batches.push(batch);
        return batch.get3DObject()!;
    }
}
/** The second image is the shadow of the first one. */
function createFile(): ShpFile {
    const image = new ShpImage(new Uint8Array(1), 1, 1);
    return Object.assign(new ShpFile(), { width: 1, height: 1, numImages: 2, images: [image, image] });
}
