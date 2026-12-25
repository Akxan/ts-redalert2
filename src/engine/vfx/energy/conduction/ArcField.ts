import { setLate } from "@/engine/gfx/rehearsal/cues";
import * as THREE from "three";
import { viewFrame } from "../../core/ViewFrame";
import { createPrimer } from "../shaderPrimer";
import { ARC_FRAGMENT, ARC_VERTEX } from "./arcShader";
import { MOST_NODES, type CurrentTree } from "./CurrentTree";
const FLOATS = 12;
/** After smoke and light, before health bars and the shroud. */
const ORDER = 8.6;
/** What is additive and leaves the marks of the picture alone. Each shader looks itself for what stands in front, the depth test is there for clouds, see `HEADROOM`. */
export const ADDED_LIGHT: THREE.MaterialParameters = {
    transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};
/** How a strike looks at a moment, see `ARC_VERTEX`. */
export interface StrikeLook {
    age: number;
    light: number;
    broken: number;
    seed: number;
    pace: number;
    /** Half the width of the main channel and the reach of its glow, in world units. */
    width: number;
    glow: number;
    time: number;
}
/** The ways of one strike on the graphics card. */
class Slot {
    readonly mesh: THREE.Mesh;
    readonly strike = new THREE.Vector4();
    readonly channel = new THREE.Vector4();
    private readonly values = new Float32Array(MOST_NODES * FLOATS);
    private readonly buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
    private readonly geometry = new THREE.InstancedBufferGeometry();
    constructor(material: THREE.RawShaderMaterial, corners: THREE.BufferAttribute) {
        const { geometry, buffer } = this;
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aCorner", corners);
        geometry.setAttribute("aFrom", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
        geometry.setAttribute("aTo", new THREE.InterleavedBufferAttribute(buffer, 4, 4));
        geometry.setAttribute("aLook", new THREE.InterleavedBufferAttribute(buffer, 4, 8));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        geometry.instanceCount = 0;
        const mesh = (this.mesh = new THREE.Mesh(geometry, material));
        mesh.renderOrder = ORDER;
        mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
        mesh.raycast = () => { };
        setLate(mesh, true);
        mesh.onBeforeRender = () => {
            material.uniforms.uStrike.value.copy(this.strike);
            material.uniforms.uChannel.value.copy(this.channel);
            material.uniformsNeedUpdate = true;
        };
    }
    write({ count, x, y, z, parent, time, weight, wet, branch, heat }: CurrentTree): void {
        const { values, buffer, geometry } = this;
        let at = 0;
        for (let node = 1; node < count; node++, at += FLOATS) {
            const from = parent[node], own = weight[node];
            values[at] = x[from];
            values[at + 1] = y[from];
            values[at + 2] = z[from];
            values[at + 3] = time[from];
            values[at + 4] = x[node];
            values[at + 5] = y[node];
            values[at + 6] = z[node];
            values[at + 7] = time[node];
            // A side branch does not begin as wide as the one it leaves.
            values[at + 8] = Math.min(weight[from], own * 1.2);
            values[at + 9] = own;
            values[at + 10] = branch[node] / 255;
            values[at + 11] = heat[node] ? -1 : wet[node] >= 0.9 ? 1 : 0;
        }
        geometry.instanceCount = Math.max(0, count - 1);
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, at);
        buffer.needsUpdate = true;
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
    }
}
/** Draws the arcs of the 3D view. A strike is written once, after that the shader lets it grow, flicker and break up. */
export class ArcField {
    private readonly slots: (Slot | undefined)[] = [];
    private readonly corners = new THREE.BufferAttribute(new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), 2);
    private material?: THREE.RawShaderMaterial;
    private primer?: THREE.Mesh;
    /** Of the 3D view it was made for. */
    private surfaces?: object;
    constructor(private readonly root: THREE.Object3D) { }
    /** Has its shader made before the match is shown. */
    rehearse(): void {
        this.prepare();
    }
    /** Call it once per frame. @returns Whether there is a 3D view to draw in */
    prepare(): boolean {
        const { surfaces } = viewFrame;
        if (!viewFrame.isSolid || !surfaces) {
            return false;
        }
        if (this.surfaces !== surfaces) {
            this.dispose();
            this.surfaces = surfaces;
            this.material = new THREE.RawShaderMaterial({
                ...ADDED_LIGHT, glslVersion: THREE.GLSL3, vertexShader: ARC_VERTEX, fragmentShader: ARC_FRAGMENT,
                uniforms: { ...surfaces, uStrike: { value: new THREE.Vector4() }, uChannel: { value: new THREE.Vector4() } },
            });
            this.root.add(this.primer = createPrimer(this.material));
        }
        return true;
    }
    write(slot: number, tree: CurrentTree): void {
        if (this.material) {
            let made = this.slots[slot];
            if (!made) {
                made = this.slots[slot] = new Slot(this.material, this.corners);
                this.root.add(made.mesh);
            }
            made.write(tree);
        }
    }
    show(slot: number, { age, light, broken, seed, pace, width, glow, time }: Readonly<StrikeLook>): void {
        const made = this.slots[slot];
        if (made) {
            made.mesh.visible = light > 0.02;
            made.strike.set(age, light, broken, seed);
            made.channel.set(pace, width, glow, time);
        }
    }
    hide(slot: number): void {
        const made = this.slots[slot];
        if (made) {
            made.mesh.visible = false;
        }
    }
    dispose(): void {
        this.slots.forEach((slot) => slot?.dispose());
        this.slots.length = 0;
        this.primer?.removeFromParent();
        this.primer?.geometry.dispose();
        this.material?.dispose();
        this.material = this.primer = this.surfaces = undefined;
    }
}
