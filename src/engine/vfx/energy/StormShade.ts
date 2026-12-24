import * as THREE from "three";
import { DITHER_GLSL, followGrid, GRID_UNIFORMS } from "./pixelGrid";
import type { Point } from "./ScreenLine";
import { createPrimer } from "./shaderPrimer";
const VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
in vec3 position;
out vec2 vPlace;
void main() {
    vPlace = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENT_SHADER = `
precision highp float;
uniform float uTime;
uniform float uStrength;
uniform vec4 uOrigin;
uniform float uCell;
uniform float uSolid;
in vec2 vPlace;
out vec4 fragColor;
${DITHER_GLSL}
float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}
float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
void main() {
    float threshold = bayer4((gl_FragCoord.xy - uOrigin.zw) / (uCell * 2.0));
    float far = length(vPlace);
    float angle = far * 2.6 - uTime * (0.5 + 0.6 * (1.0 - far));
    vec2 turned = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * vPlace;
    float bank = noise(turned * 3.2 + 7.0) * 0.65 + noise(turned * 7.5 + 31.0) * 0.35;
    float eye = 1.0 - smoothstep(0.04, 0.27, far + (bank - 0.5) * 0.16);
    float depth = (1.0 - far) * 2.1 + (bank - 0.5) * 2.4 - eye * 0.8 - smoothstep(0.7, 1.0, far) * 1.4;
    if (uSolid > 0.5) {
        // Soft in the 3D view, without a pattern that would run over the ground with the camera.
        float shade = clamp(depth * uStrength * 2.0, 0.0, 3.0);
        vec3 light = mix(vec3(1.0), vec3(0.8, 0.84, 0.94), min(1.0, shade));
        light = mix(light, vec3(0.6, 0.66, 0.84), clamp(shade - 1.0, 0.0, 1.0));
        fragColor = vec4(far > 1.0 ? vec3(1.0) : mix(light, vec3(0.42, 0.48, 0.7), clamp(shade - 2.0, 0.0, 1.0)), 1.0);
        return;
    }
    float level = clamp(floor(depth * uStrength * 2.0 + threshold), 0.0, 3.0);
    if (far > 1.0 || level < 0.5) {
        discard;
    }
    fragColor = vec4(level < 1.5 ? vec3(0.8, 0.84, 0.94) : level < 2.5 ? vec3(0.6, 0.66, 0.84) : vec3(0.42, 0.48, 0.7), 1.0);
}`;
/** Turning shadow of a vortex of clouds. It darkens the ground and everything on it in a few steps. */
export class StormShade {
    readonly mesh: THREE.Mesh;
    private material: THREE.RawShaderMaterial;
    private geometry = new THREE.BufferGeometry();
    private primer: THREE.Mesh;
    constructor(root: THREE.Object3D) {
        this.geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, 1], 3));
        this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...GRID_UNIFORMS, uTime: { value: 0 }, uStrength: { value: 0 } },
            side: THREE.DoubleSide,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.DstColorFactor,
            blendDst: THREE.ZeroFactor,
        });
        this.mesh = new THREE.Mesh(this.geometry, this.material);
        this.mesh.renderOrder = 5.5;
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.visible = false;
        this.mesh.raycast = () => { };
        followGrid(this.mesh);
        this.primer = createPrimer(this.material);
        root.add(this.mesh, this.primer);
    }
    /** @param strength 0 to 1 */
    show({ x, y, z }: Point, radius: number, strength: number, time: number): void {
        this.mesh.visible = true;
        this.mesh.matrix.makeScale(radius, 1, radius).setPosition(x, y, z);
        this.mesh.matrixWorldNeedsUpdate = true;
        this.material.uniforms.uStrength.value = strength;
        this.material.uniforms.uTime.value = time;
    }
    hide(): void {
        this.mesh.visible = false;
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.primer.removeFromParent();
        this.primer.geometry.dispose();
        this.geometry.dispose();
        this.material.dispose();
    }
}
