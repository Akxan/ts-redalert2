import { setLate } from '@/engine/gfx/rehearsal/cues';
import * as THREE from 'three';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import type { ViewPipeline } from '../../pipeline/ViewPipeline';
import { WATER_VERTEX_SHADER } from '../waterShader';
import { MIRROR_FRAGMENT_SHADER } from './mirrorShader';
/** Steps along the reflected line of sight per quality level, 0 = nothing is mirrored. */
const STEPS: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 0, [EffectsQuality.Medium]: 0, [EffectsQuality.High]: 10, [EffectsQuality.Ultra]: 18,
};
/** Banks, trees, bridges and ships in the water, drawn over the lit picture. */
export class WaterMirror {
    private readonly group = new THREE.Group();
    private readonly material: THREE.RawShaderMaterial;
    /**
     * @param uniforms Of the water and the banks
     * @param hasIce There is ice along the banks, which mirrors nothing
     */
    constructor(pipeline: ViewPipeline, uniforms: Record<string, THREE.IUniform>, hasIce: boolean) {
        const { lightState } = pipeline;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, fragmentShader: MIRROR_FRAGMENT_SHADER,
            vertexShader: `precision highp float;\nprecision highp sampler2D;\nuniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\n${WATER_VERTEX_SHADER}`,
            uniforms: {
                ...uniforms, ...pipeline.surfaceUniforms,
                uSunLight: { value: lightState.sun }, uShade: { value: lightState.shade }, uTint: { value: lightState.tint }, uOvercast: { value: 0 },
            },
            defines: { MIRROR_STEPS: 1, ...(hasIce && { MIRROR_ICE: '' }) },
            // It looks itself whether the water is seen. The last value of the picture says something else than how much it covers.
            transparent: true, depthTest: false, depthWrite: false,
            blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        this.group.matrixAutoUpdate = false;
        this.group.visible = false;
        setLate(this.group, true);
        pipeline.water.add(this.group);
    }
    /** @param geometry A piece of the water, stays with the caller */
    add(geometry: THREE.BufferGeometry): void {
        if (geometry.index!.count) {
            const mesh = new THREE.Mesh(geometry, this.material);
            mesh.matrixAutoUpdate = false;
            mesh.renderOrder = -10;
            mesh.raycast = () => { };
            this.group.add(mesh);
        }
    }
    /** A piece of the water has another shape. */
    swap(old: THREE.BufferGeometry, geometry: THREE.BufferGeometry): void {
        const mesh = this.group.children.find((child) => (child as THREE.Mesh).geometry === old) as THREE.Mesh | undefined;
        if (!mesh) {
            this.add(geometry);
        }
        else if (geometry.index!.count) {
            mesh.geometry = geometry;
        }
        else {
            this.group.remove(mesh);
        }
    }
    setQuality(tier: QualityTier): void {
        const steps = STEPS[tier];
        this.group.visible = steps > 0;
        if (steps && this.material.defines.MIRROR_STEPS !== steps) {
            this.material.defines.MIRROR_STEPS = steps;
            this.material.needsUpdate = true;
        }
    }
    /** @param overcast 0 clear sky .. 1 grey */
    update(overcast: number): void {
        this.material.uniforms.uOvercast.value = overcast;
    }
    dispose(): void {
        this.group.removeFromParent();
        this.group.clear();
        this.material.dispose();
    }
}
