import { setLate } from "@/engine/gfx/rehearsal/cues";
import * as THREE from "three";
import { viewFrame } from "../../core/ViewFrame";
import { createPrimer } from "../shaderPrimer";
import { ADDED_LIGHT } from "./ArcField";
import { SKIN_FRAGMENT, SKIN_VERTEX } from "./skinShader";
const FLOATS = 8;
const ROOM = 64;
const ORDER = 8.5;
/** Arcs on the surface of things in the 3D view, filled anew for every frame. */
export class SkinArcs {
    /** Things beyond this number get none. */
    limit = ROOM;
    private readonly values = new Float32Array(ROOM * FLOATS);
    private readonly buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly clock = { value: 0 };
    private count = 0;
    private mesh?: THREE.Mesh;
    private primer?: THREE.Mesh;
    private surfaces?: object;
    constructor(private readonly root: THREE.Object3D) {
        const { geometry, buffer } = this;
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
        geometry.setAttribute("aPlace", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
        geometry.setAttribute("aLook", new THREE.InterleavedBufferAttribute(buffer, 4, 4));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        geometry.instanceCount = 0;
    }
    /** Has its shader made before the match is shown. */
    rehearse(): void {
        this.prepare();
    }
    /** Call it once per frame while there is a 3D view. */
    prepare(): void {
        const { surfaces } = viewFrame;
        if (surfaces && this.surfaces !== surfaces) {
            this.release();
            this.surfaces = surfaces;
            const material = new THREE.RawShaderMaterial({
                ...ADDED_LIGHT, glslVersion: THREE.GLSL3, vertexShader: SKIN_VERTEX, fragmentShader: SKIN_FRAGMENT, uniforms: { ...surfaces, uClock: this.clock },
            });
            const mesh = (this.mesh = new THREE.Mesh(this.geometry, material));
            mesh.renderOrder = ORDER;
            mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
            mesh.raycast = () => { };
            setLate(mesh, true);
            this.root.add(mesh, this.primer = createPrimer(material));
        }
    }
    begin(time: number): void {
        this.count = 0;
        // Small numbers keep it smooth in the shader.
        this.clock.value = time % 256;
    }
    /**
     * @param reach World units from its middle to its farthest side
     * @param light 1 = bright
     * @param climbed 0 to 1, how far up the current has got
     * @param seed 0 to 1
     */
    add(x: number, y: number, z: number, reach: number, height: number, light: number, climbed: number, seed: number): void {
        if (this.count < this.limit && light > 0.03) {
            const { values } = this, at = this.count++ * FLOATS;
            values[at] = x;
            values[at + 1] = y;
            values[at + 2] = z;
            values[at + 3] = reach;
            values[at + 4] = height;
            values[at + 5] = light;
            values[at + 6] = climbed * 1.2;
            values[at + 7] = seed;
        }
    }
    end(): void {
        const { mesh, count, buffer } = this;
        if (mesh) {
            mesh.visible = count > 0;
            this.geometry.instanceCount = count;
            if (count) {
                buffer.clearUpdateRanges();
                buffer.addUpdateRange(0, count * FLOATS);
                buffer.needsUpdate = true;
            }
        }
    }
    dispose(): void {
        this.release();
        this.geometry.dispose();
    }
    private release(): void {
        this.primer?.removeFromParent();
        this.primer?.geometry.dispose();
        this.mesh?.removeFromParent();
        (this.mesh?.material as THREE.Material | undefined)?.dispose();
        this.mesh = this.primer = this.surfaces = undefined;
    }
}
