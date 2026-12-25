import * as THREE from "three";
import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import { COVERING_IN_VEIL, type Veil } from "@/engine/view3d/pipeline/Veil";
import { viewFrame } from "../../core/ViewFrame";
import { getBillows } from "../dust/billows";
import { createScene, type SceneUniforms, updateScene } from "../scene";
import type { MistField } from "./MistField";
import { BANKS, createMistFragment, MIST_VERTEX, SHREDS, STREAM_SECONDS } from "./mistShader";
/** Steps through the fog. Each of them looks at the field once and at the noise two to six times. */
const STEPS: Readonly<Record<QualityTier, number>> = {
    [EffectsQuality.Minimal]: 2, [EffectsQuality.Low]: 3, [EffectsQuality.Medium]: 4, [EffectsQuality.High]: 6, [EffectsQuality.Ultra]: 8,
};
/** What fills the air. */
export interface MistStyle {
    /** World units after which there is only a third of it left. */
    readonly depth: number;
    /** The most of the background that it hides, 0 to 1. */
    readonly cover: number;
    /** 0 = even, 1 = heaps with clear air between them. */
    readonly torn: number;
    /** World units until the noise repeats, and how much longer than wide its shreds are. */
    readonly size: number;
    readonly stretch: number;
    /** 0 to 1 each, as in full daylight. */
    readonly color: readonly [red: number, green: number, blue: number];
}
/** Draws the fog and the blown sand of the 3D view in one pass over the whole picture, in larger pixels. */
export class MistLayer {
    private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
    private readonly uniforms: SceneUniforms;
    /** Drawn once with nothing in it, so that its shader is ready when the first fog comes. */
    private isReady = false;
    /** @param wayX Where the wind blows during the whole match, a direction of length 1 */
    constructor(veil: Veil, field: MistField, mapWidth: number, mapHeight: number, wayX: number, wayZ: number, renderOrder: number) {
        this.uniforms = {
            ...createScene(), uVeil: veil.grid, uBillows: { value: getBillows() }, uField: { value: field.texture }, uFieldScale: { value: new THREE.Vector3(1 / mapWidth, 1 / mapHeight, field.highest) },
            uMist: { value: new THREE.Vector4(0, 300, 0.5, 1) }, uAlbedo: { value: new THREE.Vector3(1, 1, 1) }, uGrain: { value: new THREE.Vector4(wayX, wayZ, 1, 1) },
            uDrift: { value: new THREE.Vector4() }, uLevels: { value: [] },
        };
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
        const material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: MIST_VERTEX, fragmentShader: createMistFragment(), uniforms: this.uniforms, defines: { STEPS: 2 },
            depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, ...COVERING_IN_VEIL,
        });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.visible = false;
        this.mesh.renderOrder = renderOrder;
        veil.scene.add(this.mesh);
        this.mesh.onBeforeRender = () => {
            updateScene(this.uniforms);
            material.uniformsNeedUpdate = true;
        };
    }
    setQuality(tier: QualityTier): void {
        const { material } = this.mesh, steps = STEPS[tier];
        material.defines = tier >= EffectsQuality.Medium ? { STEPS: steps, LIT: 1 } : { STEPS: steps };
        material.needsUpdate = true;
        this.uniforms.uLevels.value = Array.from({ length: steps }, (_, i) => -Math.log(1 - (i + 0.5) / steps));
        this.isReady = false;
    }
    /**
     * @param amount 0 to 1
     * @param way World units that the wind has carried it since the beginning
     * @param time Seconds of the match
     */
    update(amount: number, { depth, cover, torn, size, stretch, color }: MistStyle, way: number, time: number): void {
        const { uniforms, mesh } = this, isShown = viewFrame.isSolid && !!viewFrame.surfaces, along = way / (size * stretch);
        mesh.visible = isShown && (amount > 0.01 || !this.isReady);
        if (!mesh.visible) {
            return;
        }
        this.isReady = true;
        uniforms.uMist.value.set(amount, depth, amount > 0.01 ? cover : 0.0001, torn);
        uniforms.uAlbedo.value.set(...color);
        uniforms.uGrain.value.z = stretch;
        uniforms.uGrain.value.w = 1 / size;
        // Shreds are faster than the heaps that they belong to, and whole banks slower. All of them begin again after one round of the noise.
        uniforms.uDrift.value.set(along % 1, (along * SHREDS * 1.25) % 1, (along * BANKS * 0.8) % 1, (time / STREAM_SECONDS) % 1);
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
        this.mesh.removeFromParent();
    }
}
