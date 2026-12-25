import * as THREE from 'three';
import { SURFACE_OUTPUT } from './surface.glsl';
const PRELUDE = `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp isampler2D;
precision highp usampler2D;
`;
export interface SolidShader {
    /** Must set gl_Position. `projectionMatrix` and `viewMatrix` are declared: in the shadow pass they are those of the sun. */
    vertex: string;
    /** Must call `writeSurface(...)` once. Whatever discards goes before `#ifndef SHADOW`, the rest after it. */
    fragment: string;
    uniforms: Record<string, THREE.IUniform>;
    defines?: Record<string, unknown>;
    side?: THREE.Side;
    /** Is there anything made of it that has no holes? */
    canBeClosed?: boolean;
}
/** Material of a solid thing: one half draws its surface, the other one its shadow. */
export class SolidMaterial {
    readonly surface: THREE.RawShaderMaterial;
    readonly shadow: THREE.RawShaderMaterial;
    /** The shadow of what has no holes: only its corners count, the graphics card has nothing to work out per pixel. */
    readonly closed?: THREE.RawShaderMaterial;
    constructor(shader: SolidShader) {
        const vertexShader = `${PRELUDE}uniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\n${shader.vertex}`;
        const { uniforms, side = THREE.FrontSide } = shader;
        this.surface = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader, fragmentShader: `${PRELUDE}${SURFACE_OUTPUT}${shader.fragment}`,
            uniforms, side, defines: { ...shader.defines }, blending: THREE.NoBlending,
        });
        this.shadow = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader, fragmentShader: `${PRELUDE}\nout vec4 outColor;\n${shader.fragment}`,
            uniforms, side, defines: { ...shader.defines, SHADOW: '' }, blending: THREE.NoBlending, colorWrite: false,
        });
        if (shader.canBeClosed) {
            this.closed = new THREE.RawShaderMaterial({
                glslVersion: THREE.GLSL3, vertexShader, fragmentShader: `${PRELUDE}void main() { }`,
                uniforms, side, defines: { ...shader.defines, SHADOW: '', CLOSED: '' }, blending: THREE.NoBlending, colorWrite: false,
            });
        }
    }
    /** Changes a define of the shaders. They are compiled again if it is a new value. */
    define(name: string, value: unknown): void {
        for (const material of [this.surface, this.shadow, ...this.closed ? [this.closed] : []]) {
            if (material.defines![name] !== value) {
                material.defines![name] = value;
                material.needsUpdate = true;
            }
        }
    }
    /** Tells three.js to look at the uniforms again. Only needed when one material draws several meshes. */
    touch(): void {
        this.surface.uniformsNeedUpdate = this.shadow.uniformsNeedUpdate = true;
        if (this.closed) {
            this.closed.uniformsNeedUpdate = true;
        }
    }
    dispose(): void {
        this.surface.dispose();
        this.shadow.dispose();
        this.closed?.dispose();
    }
}
/**
 * Three.js sorts by the middle of a geometry and measures all its vertices for that when it draws it for the first time:
 * 80 ms for a pack of models. What is always drawn needs no middle.
 */
export function skipMeasuring<T extends THREE.BufferGeometry>(geometry: T): T {
    geometry.boundingSphere ??= new THREE.Sphere();
    return geometry;
}
/** A mesh made of a solid material. The pipeline swaps the two halves. While `userData.isClosed` is set nothing of it has a hole. */
export function createSolidMesh(geometry: THREE.BufferGeometry, material: SolidMaterial, castsShadow = true): THREE.Mesh {
    skipMeasuring(geometry);
    const mesh = new THREE.Mesh(geometry, material.surface);
    mesh.userData.solid = material;
    mesh.castShadow = castsShadow;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.raycast = () => { };
    return mesh;
}
