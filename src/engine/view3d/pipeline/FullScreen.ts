import * as THREE from 'three';
const VERTEX_SHADER = `
void main() {
    gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0);
}`;
type Uniforms = Record<string, THREE.IUniform>;
/** Runs a fragment shader for every pixel of a target. */
export class FullScreen {
    readonly uniforms: Uniforms;
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.Camera();
    private readonly geometry = new THREE.BufferGeometry();
    private readonly material: THREE.RawShaderMaterial;
    /** @param options Blending, depth and defines of the material */
    constructor(fragmentShader: string, uniforms: Uniforms, options: THREE.ShaderMaterialParameters = {}) {
        this.uniforms = uniforms;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: VERTEX_SHADER, fragmentShader, uniforms,
            depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...options,
        });
        // The shader makes the corners itself. Three.js counts what to draw by this attribute.
        this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
        const mesh = new THREE.Mesh(this.geometry, this.material);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        this.scene.matrixWorldAutoUpdate = false;
    }
    set defines(defines: Record<string, unknown>) {
        this.material.defines = defines;
        this.material.needsUpdate = true;
    }
    /** The graphics card builds it while other things go on. */
    requestShader(renderer: THREE.WebGLRenderer): void {
        renderer.compile(this.scene, this.camera);
    }
    /** @param target null = the canvas */
    render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null): void {
        renderer.setRenderTarget(target);
        this.material.uniformsNeedUpdate = true;
        renderer.render(this.scene, this.camera);
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
}
