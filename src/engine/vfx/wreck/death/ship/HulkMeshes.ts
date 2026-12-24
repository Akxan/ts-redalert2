import * as THREE from "three";
import { PIXEL_IN_WORLD } from "../../../core/SpriteBatch";
import type { VfxContext } from "../../../core/VfxContext";
import type { HulkOptions } from "./Hulk";
import { createDeepMaterial, createHullUniforms, HullMaterial, type HullUniforms } from "./HullMaterial";
import type { HullPart } from "./HullShape";
/** Below everything that swims on the water. */
const DEEP_ORDER = -0.35;
/** The hull is drawn before the solid pieces that fly around it. */
const ORDER = 0;
/** World units above the water where the red paint begins. */
const PAINT = -2;
const point = new THREE.Vector3();
const viewport = new THREE.Vector4();
/** A ship of the classic view or half of it: the models of the match with a break, soot and a bottom. */
export class HulkMeshes {
    private group = new THREE.Group();
    private uniforms: HullUniforms;
    private materials: THREE.Material[] = [];
    constructor(private ctx: VfxContext, { shape, keel, bottom, level, cut, hole, hasDepth }: HulkOptions) {
        const uniforms = (this.uniforms = createHullUniforms(level, keel ? PAINT : -Infinity, bottom));
        if (cut) {
            uniforms.uCut.value.set(cut.x, cut.side);
        }
        if (hole) {
            uniforms.uHole.value.set(hole.x, hole.y, hole.z, hole.radius);
        }
        const parts = shape.parts.filter((each) => holds(each, cut));
        if (keel) {
            parts.push({ ...shape.parts.find(({ isOnDeck }) => !isOnDeck)!, geometry: keel, place: new THREE.Matrix4() });
        }
        for (const part of parts) {
            this.addMesh(part, new HullMaterial(part, part.isOnDeck ? { ...uniforms, uCut: { value: new THREE.Vector2() } } : uniforms), ORDER);
            if (hasDepth) {
                this.addMesh(part, createDeepMaterial(part, uniforms), DEEP_ORDER).onBeforeRender = this.measurePixel;
            }
        }
        this.group.name = "vfx_hulk";
        this.group.matrixAutoUpdate = false;
        ctx.root.add(this.group);
    }
    move(place: THREE.Matrix4): void {
        this.group.matrix.copy(place);
        this.group.matrixWorldNeedsUpdate = true;
    }
    paint(soot: number, heat: number, tint: number): void {
        const { uSoot, uHeat, uTint } = this.uniforms;
        uTint.value.setRGB((tint & 255) / 128, ((tint >> 8) & 255) / 128, ((tint >> 16) & 255) / 128, THREE.NoColorSpace);
        uSoot.value = soot;
        uHeat.value = heat;
    }
    dispose(): void {
        this.ctx.root.remove(this.group);
        this.materials.forEach((material) => material.dispose());
    }
    private addMesh(part: HullPart, material: THREE.Material, order: number): THREE.Mesh {
        const mesh = new THREE.Mesh(part.geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(part.place);
        mesh.frustumCulled = false;
        mesh.renderOrder = order;
        mesh.raycast = () => { };
        this.materials.push(material);
        this.group.add(mesh);
        return mesh;
    }
    private measurePixel = (renderer: THREE.WebGLRenderer, _scene: THREE.Scene, camera: THREE.Camera): void => {
        renderer.getCurrentViewport(viewport);
        this.uniforms.uPixel.value = Math.max(1, (viewport.z * camera.projectionMatrix.elements[0] * PIXEL_IN_WORLD) / 2);
    };
}
/** Towers stay on the half that they stand on. */
function holds({ isOnDeck, place }: HullPart, cut: HulkOptions["cut"]): boolean {
    return !cut || !isOnDeck || (point.setFromMatrixPosition(place).x - cut.x) * cut.side > 0;
}
