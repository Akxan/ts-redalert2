import { setLate } from "@/engine/gfx/rehearsal/cues";
import * as THREE from "three";
import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import { COVERING_IN_VEIL, findGrain, Veil } from "@/engine/view3d/pipeline/Veil";
import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { COVERING, createScene, type SceneUniforms, updateScene } from "../scene";
import { getBillows } from "./billows";
import type { DustClouds } from "./DustClouds";
import type { DustLight } from "./DustLight";
import { CLOUD_FRAGMENT, CLOUD_VERTEX, createShadowFragment, FLOATS, SHADOW_VERTEX, WORN_STEPS } from "./dustShader";
/** Steps through every cloud, each of them looks at the noise four times. */
const STEPS: Readonly<Record<QualityTier, number>> = {
    [EffectsQuality.Minimal]: 1, [EffectsQuality.Low]: 1, [EffectsQuality.Medium]: 2, [EffectsQuality.High]: 3, [EffectsQuality.Ultra]: 4,
};
/** Below what is thrown and what burns, so that stones and flames are seen in the dust. Shadows lie below the dust itself. */
const ORDER = 2.95;
const SHADOW_ORDER = 2.9;
/** Thinner than this nobody sees a cloud, and it is not drawn. */
const UNSEEN = 0.02;
/** Places in the order from back to front. */
const RANKS = 1024;
/** Draws the clouds of dust in the 3D view: from back to front in one call and in larger pixels, and below them their shadows in another one. */
export class DustLayer {
    readonly root = new THREE.Object3D();
    private readonly veil = new Veil(ORDER);
    private readonly values: Float32Array;
    private readonly buffer: THREE.InstancedInterleavedBuffer;
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly clouds: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
    private readonly shadows: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
    private readonly uniforms: SceneUniforms = { ...createScene(), uBillows: { value: null }, uPixelSize: { value: 1 }, uVeil: this.veil.grid };
    private readonly ranks: Uint16Array;
    private readonly seen: Uint16Array;
    private readonly order: Uint16Array;
    private readonly starts = new Uint32Array(RANKS + 1);
    private readonly depths: Float32Array;
    /** Drawn once without anything in it, so that its shaders are ready when the first dust flies. */
    private isReady = false;
    private hasShadows = true;
    constructor(private readonly dust: DustClouds, private readonly light: DustLight) {
        const { capacity } = dust;
        this.values = new Float32Array(capacity * FLOATS);
        this.ranks = new Uint16Array(capacity);
        this.seen = new Uint16Array(capacity);
        this.order = new Uint16Array(capacity);
        this.depths = new Float32Array(capacity);
        this.buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        this.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3));
        this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
        ["aPlace", "aForm", "aBody", "aColor", "aGlow"].forEach((name, i) => this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
        this.geometry.instanceCount = 0;
        this.uniforms.uBillows.value = getBillows();
        this.shadows = this.createMesh(SHADOW_VERTEX, createShadowFragment(SURFACE_INPUT), COVERING);
        this.shadows.renderOrder = SHADOW_ORDER;
        this.clouds = this.createMesh(CLOUD_VERTEX, CLOUD_FRAGMENT, COVERING_IN_VEIL);
        this.root.matrixAutoUpdate = false;
        this.root.visible = false;
        this.clouds.visible = false;
        this.veil.scene.add(this.clouds);
        this.root.add(this.shadows, this.veil.cover);
        [this.shadows, this.clouds].forEach((mesh) => setLate(mesh, true));
    }
    setQuality(tier: QualityTier): void {
        this.clouds.material.defines = { STEPS: STEPS[tier] };
        this.clouds.material.needsUpdate = true;
        this.hasShadows = tier >= EffectsQuality.Medium;
        this.veil.grain = findGrain(tier);
        this.isReady = false;
    }
    /** Hands over what is in the view. */
    draw(view: ViewWindow): void {
        const { root, geometry, shadows, clouds, veil } = this, { surfaces, stage } = viewFrame, isShown = viewFrame.isSolid && !!surfaces;
        const count = isShown && this.dust.count ? this.fill(view) : 0;
        geometry.instanceCount = count;
        clouds.visible = root.visible = isShown && (count > 0 || !this.isReady);
        shadows.visible = this.hasShadows;
        veil.follow(stage);
        if (!root.visible) {
            return;
        }
        this.isReady = true;
        if (count) {
            this.buffer.clearUpdateRanges();
            this.buffer.addUpdateRange(0, count * FLOATS);
            this.buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.geometry.dispose();
        this.clouds.material.dispose();
        this.shadows.material.dispose();
        this.veil.dispose(viewFrame.stage);
        this.root.removeFromParent();
    }
    /** @returns How many of them are seen */
    private fill(view: ViewWindow): number {
        const { dust, light: { glow }, values, seen, order } = this, { x, y, z, size, long, tall, wayX, wayZ, roll, seed, color, floor } = dust;
        const back = viewFrame.surfaces!.uBack.value as THREE.Vector3;
        let count = 0, nearest = -Infinity, farthest = Infinity;
        this.veil.beginBox(view);
        for (let i = 0; i < dust.count; i++) {
            if (dust.thicknessOf(i) > UNSEEN && view.contains(x[i], y[i], z[i], size[i] * long[i] / PIXEL_IN_WORLD + (y[i] - floor[i]) * 0.2)) {
                const depth = this.depths[i] = x[i] * back.x + y[i] * back.y + z[i] * back.z;
                nearest = Math.max(nearest, depth);
                farthest = Math.min(farthest, depth);
                seen[count++] = i;
                this.veil.include(x[i], y[i], z[i], size[i] * Math.max(1, long[i], tall[i]));
            }
        }
        this.sort(count, farthest, nearest);
        for (let n = 0, at = 0; n < count; n++, at += FLOATS) {
            const i = order[n], hue = color[i];
            values[at] = x[i];
            values[at + 1] = y[i];
            values[at + 2] = z[i];
            values[at + 3] = size[i];
            values[at + 4] = wayX[i];
            values[at + 5] = wayZ[i];
            values[at + 6] = long[i];
            values[at + 7] = tall[i];
            values[at + 8] = dust.thicknessOf(i);
            values[at + 9] = roll[i];
            // Whole numbers: how far it is torn, the rest is its own number.
            values[at + 10] = Math.floor(dust.wornOf(i) * WORN_STEPS) + seed[i] * 0.999;
            values[at + 11] = dust.light[i];
            values[at + 12] = (hue >> 16 & 255) / 255;
            values[at + 13] = (hue >> 8 & 255) / 255;
            values[at + 14] = (hue & 255) / 255;
            values[at + 15] = dust.dark[i];
            values[at + 16] = glow[i * 3];
            values[at + 17] = glow[i * 3 + 1];
            values[at + 18] = glow[i * 3 + 2];
            values[at + 19] = floor[i];
        }
        return count;
    }
    /** From back to front, by counting how many have each rank. */
    private sort(count: number, farthest: number, nearest: number): void {
        const { seen, order, ranks, starts, depths } = this, scale = (RANKS - 1) / Math.max(1, nearest - farthest);
        starts.fill(0);
        for (let n = 0; n < count; n++) {
            const rank = ranks[n] = Math.floor((depths[seen[n]] - farthest) * scale);
            starts[rank + 1]++;
        }
        for (let rank = 1; rank <= RANKS; rank++) {
            starts[rank] += starts[rank - 1];
        }
        for (let n = 0; n < count; n++) {
            order[starts[ranks[n]]++] = seen[n];
        }
    }
    private createMesh(vertexShader: string, fragmentShader: string, blending: THREE.ShaderMaterialParameters): THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial> {
        const material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: this.uniforms, defines: { STEPS: 2 },
            depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, ...blending,
        });
        const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>(this.geometry, material);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = () => this.updateUniforms(material);
        return mesh;
    }
    private updateUniforms(material: THREE.RawShaderMaterial): void {
        const { uniforms } = this;
        updateScene(uniforms);
        uniforms.uPixelSize.value = uniforms.uFrame.value.z * this.veil.grain;
        material.uniformsNeedUpdate = true;
    }
}
