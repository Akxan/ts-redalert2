import * as THREE from "three";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import { viewFrame } from "../core/ViewFrame";
/** Columns that are drawn at once, and their size in pixels at zoom 1. */
const COLUMNS = 48;
const WIDTH = 38;
const HEIGHT = 40;
/** Pixels towards the viewer, so that the hull wavers as well as what is behind it. */
const NEARER = 14;
const VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform vec2 uViewport;
uniform float uPixel;
in vec2 corner;
/** Foot of the column, and its heat from 0 to 1. */
in vec4 aColumn;
out vec2 vAt;
flat out vec2 vHeat;
void main() {
    vec4 view = modelViewMatrix * vec4(aColumn.xyz, 1.0);
    view.z += ${(NEARER * PIXEL_IN_WORLD).toFixed(2)};
    vec4 clip = projectionMatrix * view;
    vAt = vec2((corner.x - 0.5) * ${WIDTH}.0, corner.y * ${HEIGHT}.0);
    vec2 pixel = floor((clip.xy * 0.5 + 0.5) * uViewport + 0.5) + vAt * uPixel;
    gl_Position = vec4(pixel / uViewport * 2.0 - 1.0, clip.z, 1.0);
    vHeat = vec2(aColumn.w, aColumn.x * 0.013 + aColumn.z * 0.021);
}`;
const FRAGMENT_SHADER = `
precision highp float;
uniform highp sampler2D uPicture;
uniform vec2 uCorner;
uniform float uPixel;
uniform float uSolid;
uniform float uTime;
in vec2 vAt;
flat in vec2 vHeat;
out vec4 fragColor;
void main() {
    bool isSolid = uSolid > 0.5;
    vec2 at = isSolid ? vAt : floor(vAt);
    float rise = at.y / ${HEIGHT}.0;
    float side = at.x / (${WIDTH / 2}.0 * (0.6 + 0.4 * rise));
    float heat = vHeat.x * max(0.0, 1.0 - side * side * side * side) * smoothstep(0.0, 0.1, rise) * (1.0 - rise * rise);
    // Long enough that no row slips further than a pixel past the next one.
    float wave = sin(at.y * 0.44 - uTime * 13.0 + vHeat.y) + 0.8 * sin(at.y * 0.21 - uTime * 7.0 + vHeat.y * 1.7 + at.x * 0.2);
    // Models are as fine as the screen: whole pixels of the map would tear their edges when the camera is near.
    float shift = isSolid ? floor(wave * heat * 1.3 * sqrt(uPixel) + 0.5) : floor(wave * heat * 1.6 + 0.5) * max(1.0, floor(uPixel + 0.5));
    if (shift == 0.0) {
        discard;
    }
    ivec2 source = ivec2(gl_FragCoord.xy - uCorner + vec2(shift, 0.0));
    fragColor = vec4(texelFetch(uPicture, clamp(source, ivec2(0), textureSize(uPicture, 0) - 1), 0).rgb, 1.0);
}`;
const viewport = new THREE.Vector4();
/** Hot air above engines and barrels: what is behind it wavers by whole pixels. Copies the picture once per frame while there is any. */
export class HotAir {
    readonly mesh: THREE.Mesh;
    isOn = true;
    private count = 0;
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly columns = new THREE.InstancedBufferAttribute(new Float32Array(COLUMNS * 4), 4);
    private readonly material: THREE.RawShaderMaterial;
    private readonly corner = new THREE.Vector2();
    private picture?: THREE.FramebufferTexture;
    constructor(renderOrder: number) {
        const { geometry, columns } = this;
        geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 1, 1, 0]), 2));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        columns.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aColumn", columns);
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: {
                uPicture: { value: null }, uCorner: { value: this.corner }, uViewport: { value: new THREE.Vector2(1, 1) }, uPixel: { value: 1 }, uTime: { value: 0 },
                uSolid: viewFrame.uniforms.uSolid,
            },
            depthWrite: false,
            transparent: true,
            blending: THREE.NoBlending,
        });
        const mesh = (this.mesh = new THREE.Mesh(geometry, this.material));
        mesh.renderOrder = renderOrder;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = (renderer, _scene, camera) => this.prepare(renderer, camera);
    }
    begin(): void {
        this.count = 0;
    }
    /** @param heat 0 to 1 */
    add(x: number, y: number, z: number, heat: number): void {
        if (this.isOn && this.count < COLUMNS) {
            this.columns.setXYZW(this.count++, x, y, z, heat);
        }
    }
    /** @param time Seconds */
    end(time: number): void {
        const { count, columns, geometry, mesh, material } = this;
        geometry.instanceCount = count;
        mesh.visible = count > 0;
        material.uniforms.uTime.value = time % 512;
        columns.needsUpdate = count > 0;
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
        this.picture?.dispose();
    }
    private prepare(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
        const { corner, material } = this;
        const { uniforms } = material;
        renderer.getCurrentViewport(viewport);
        corner.set(viewport.x, viewport.y);
        uniforms.uViewport.value.set(viewport.z, viewport.w);
        uniforms.uPixel.value = (viewport.z * camera.projectionMatrix.elements[0] * PIXEL_IN_WORLD) / 2;
        // The copy only works between pictures that keep their colours in the same way.
        const colorSpace = renderer.getRenderTarget()?.texture.colorSpace ?? THREE.NoColorSpace;
        uniforms.uPicture.value = this.getPicture(Math.floor(viewport.z), Math.floor(viewport.w), colorSpace);
        material.uniformsNeedUpdate = true;
        renderer.copyFramebufferToTexture(uniforms.uPicture.value, corner);
    }
    private getPicture(width: number, height: number, colorSpace: string): THREE.FramebufferTexture {
        const { picture } = this;
        if (!picture || picture.image.width !== width || picture.image.height !== height || picture.colorSpace !== colorSpace) {
            picture?.dispose();
            this.picture = new THREE.FramebufferTexture(width, height);
            this.picture.colorSpace = colorSpace;
            this.picture.minFilter = this.picture.magFilter = THREE.NearestFilter;
            this.picture.generateMipmaps = false;
        }
        return this.picture!;
    }
}
