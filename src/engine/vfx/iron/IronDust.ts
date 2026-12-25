import * as THREE from "three";
import { createSolidMesh, skipMeasuring, SolidMaterial } from "@/engine/view3d/material/SolidMaterial";
import type { ViewUniforms } from "@/engine/view3d/pipeline/ViewUniforms";
import type { VfxRandom } from "../core/VfxRandom";
import { DUST_FRAGMENT, DUST_VERTEX, MOST_HULLS } from "./dustShader";
import { FloorPicture } from "./FloorPicture";
export enum DustKind {
    Strike = 0,
    Coils = 1,
    Orbit = 2
}
/** Pieces that the largest cloud has. */
export const MOST_PIECES = 4200;
const CORNERS = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
const SIDES = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3];
/** What all clouds of iron have in common on the graphics card. */
export class DustBank {
    readonly corner = new THREE.BufferAttribute(new Float32Array(CORNERS), 3);
    readonly index = new THREE.BufferAttribute(new Uint16Array(SIDES), 1);
    readonly seeds: THREE.InterleavedBufferAttribute[];
    constructor(random: VfxRandom) {
        const buffer = new THREE.InstancedInterleavedBuffer(Float32Array.from({ length: MOST_PIECES * 8 }, () => random.next()), 8, 1);
        this.seeds = [0, 4].map((offset) => new THREE.InterleavedBufferAttribute(buffer, 4, offset));
    }
    createGeometry(): THREE.InstancedBufferGeometry {
        const geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
        geometry.setIndex(this.index);
        geometry.setAttribute("aCorner", this.corner);
        geometry.setAttribute("aSeed", this.seeds[0]);
        geometry.setAttribute("aMore", this.seeds[1]);
        return geometry;
    }
}
/** Iron dust and scrap that one magnetic field moves. */
export class IronDust {
    readonly mesh: THREE.Mesh;
    /** See `DUST_VERTEX`. */
    readonly stage = new THREE.Vector4();
    readonly place = new THREE.Vector3();
    readonly hulls = Array.from({ length: MOST_HULLS }, () => new THREE.Vector4());
    readonly crowds = Array.from({ length: MOST_HULLS }, () => new THREE.Vector4());
    readonly floor = new FloorPicture();
    private readonly material: SolidMaterial;
    private readonly geometry: THREE.InstancedBufferGeometry;
    constructor(bank: DustBank, kind: DustKind, { uTime, uPixel3 }: ViewUniforms) {
        this.material = new SolidMaterial({
            vertex: DUST_VERTEX, fragment: DUST_FRAGMENT,
            uniforms: {
                uKind: { value: kind }, uPlace: { value: this.place }, uStage: { value: this.stage }, uHulls: { value: this.hulls }, uCrowds: { value: this.crowds },
                uTime, uPixel3, ...this.floor.uniforms,
            },
        });
        this.geometry = bank.createGeometry();
        this.mesh = createSolidMesh(this.geometry, this.material);
        this.count = 0;
    }
    /** Pieces that are drawn. */
    set count(count: number) {
        this.geometry.instanceCount = Math.min(MOST_PIECES, count);
        this.mesh.visible = count > 0;
    }
    /** @param isShared Other clouds still need the corners and the numbers */
    dispose(isShared: boolean): void {
        const { geometry } = this;
        this.mesh.removeFromParent();
        if (isShared) {
            geometry.setIndex(null);
            Object.keys(geometry.attributes).forEach((name) => geometry.deleteAttribute(name));
        }
        geometry.dispose();
        this.material.dispose();
        this.floor.dispose();
    }
}
