import * as THREE from "three";
import type { ViewportArea } from "@/engine/gfx/Renderer";
import { LUT_SIZE } from "./PaletteLut";
export const MAX_WAVES = 4;
const VERTEX_SHADER = `
in vec2 corner;
void main() {
    gl_Position = vec4(corner, 0.0, 1.0);
}`;
const FRAGMENT_SHADER = `
precision highp float;
precision highp int;
uniform highp sampler2D uScene;
uniform highp sampler2D uLut;
uniform vec4 uArea;
uniform vec2 uOrigin;
uniform float uBlock;
uniform float uScale;
uniform vec2 uShake;
uniform float uFlash;
uniform vec4 uWaves[${MAX_WAVES}];
uniform int uWaveCount;
out vec4 fragColor;
float bayer2(vec2 p) {
    return fract(p.x * 0.5 + p.y * p.y * 0.75);
}
float bayer4(vec2 p) {
    p = mod(p, 4.0);
    return bayer2(floor(p * 0.5)) * 0.25 + bayer2(mod(p, 2.0));
}
void main() {
    vec2 cell = floor((gl_FragCoord.xy - uArea.xy - uOrigin) / uBlock);
    vec2 at = (cell + 0.5) * uBlock + uOrigin;
    vec2 shift = uShake;
    float crest = 0.0;
    for (int i = 0; i < ${MAX_WAVES}; i++) {
        if (i >= uWaveCount) {
            break;
        }
        vec2 away = at / uScale - uWaves[i].xy;
        away.y *= 2.0;
        float reach = length(away);
        float band = 1.0 - abs(reach - uWaves[i].z) / (6.0 + uWaves[i].z * 0.16);
        if (band > 0.0 && reach > 1.0) {
            shift -= floor(away / reach * band * uWaves[i].w + 0.5);
            crest = max(crest, band * band * uWaves[i].w);
        }
    }
    vec2 source = clamp(at + shift * uScale, vec2(0.5), uArea.zw - 0.5);
    vec3 color = texelFetch(uScene, ivec2(source), 0).rgb;
    color += (1.0 - color) * uFlash + color * floor(crest) * 0.045;
#ifdef USE_PALETTE
    ivec3 cube = ivec3(clamp(color, 0.0, 1.0) * ${LUT_SIZE - 1}.0 + 0.5);
    ivec2 entry = ivec2(cube.r + cube.b * ${LUT_SIZE}, cube.g);
    vec4 first = texelFetch(uLut, entry, 0);
    color = first.a > bayer4(cell) + 0.03
        ? texelFetch(uLut, entry + ivec2(0, ${LUT_SIZE}), 0).rgb
        : first.rgb;
#endif
    fragColor = vec4(color, 1.0);
}`;
/** Centre in game pixels from the bottom left of the picture, radius and strength in game pixels. */
export interface ScreenWave {
    x: number;
    y: number;
    radius: number;
    strength: number;
}
/** Everything that has a size is counted in game pixels. */
export interface ScreenState {
    /** Size of the picture's pixels, 1 = no change. */
    block: number;
    shakeX: number;
    shakeY: number;
    /** 0 to 1, white. */
    flash: number;
    waves: ScreenWave[];
}
/** Redraws the finished battlefield picture with shake, shock waves and the 8-bit palette. */
export class ScreenPass {
    readonly state: ScreenState = { block: 1, shakeX: 0, shakeY: 0, flash: 0, waves: [] };
    private scene = new THREE.Scene();
    private camera = new THREE.Camera();
    private geometry = new THREE.BufferGeometry();
    private material: THREE.RawShaderMaterial;
    private picture?: THREE.FramebufferTexture;
    private lut?: THREE.DataTexture;
    private corner = new THREE.Vector2();
    constructor(private getWorldOrigin: (viewport: { width: number; height: number }) => { x: number; y: number }) {
        this.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2));
        // Without a "position" attribute three.js cannot work out how much to draw.
        this.geometry.setDrawRange(0, 3);
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: {
                uScene: { value: null },
                uLut: { value: null },
                uArea: { value: new THREE.Vector4() },
                uOrigin: { value: new THREE.Vector2() },
                uBlock: { value: 1 },
                uScale: { value: 1 },
                uShake: { value: new THREE.Vector2() },
                uFlash: { value: 0 },
                uWaves: { value: Array.from({ length: MAX_WAVES }, () => new THREE.Vector4()) },
                uWaveCount: { value: 0 },
            },
            depthTest: false,
            depthWrite: false,
            blending: THREE.NoBlending,
        });
        const mesh = new THREE.Mesh(this.geometry, this.material);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
    }
    /** Null switches the palette filter off. */
    setPalette(lut: Uint8Array | null): void {
        if (lut === (this.lut?.image.data ?? null)) {
            return;
        }
        this.lut?.dispose();
        this.lut = undefined;
        if (lut) {
            this.lut = new THREE.DataTexture(lut, LUT_SIZE * LUT_SIZE, LUT_SIZE * 2, THREE.RGBAFormat, THREE.UnsignedByteType);
            this.lut.minFilter = this.lut.magFilter = THREE.NearestFilter;
            this.lut.generateMipmaps = false;
            this.lut.needsUpdate = true;
        }
        this.material.uniforms.uLut.value = this.lut ?? null;
        this.material.defines = lut ? { USE_PALETTE: "" } : {};
        this.material.needsUpdate = true;
    }
    get active(): boolean {
        const { block, shakeX, shakeY, flash, waves } = this.state;
        return !!this.lut || block > 1 || shakeX !== 0 || shakeY !== 0 || flash > 0 || waves.length > 0;
    }
    /**
     * @param viewport In drawing buffer pixels, origin at the bottom left
     * @param pixelScale Drawing buffer pixels per game pixel
     */
    render(renderer: THREE.WebGLRenderer, viewport: ViewportArea, pixelScale: number): void {
        if (this.active) {
            this.rehearse(renderer, viewport, pixelScale);
        }
    }
    /** Draws the picture again, even if that changes nothing. */
    rehearse(renderer: THREE.WebGLRenderer, viewport: ViewportArea, pixelScale: number): void {
        const width = Math.floor(viewport.width);
        const height = Math.floor(viewport.height);
        if (width < 1 || height < 1) {
            return;
        }
        const { state } = this;
        const { uniforms } = this.material;
        this.corner.set(viewport.x, viewport.y);
        // A copy has to be of the same kind as the picture that is drawn into, or the graphics card refuses it.
        const colorSpace = renderer.getRenderTarget()?.texture.colorSpace ?? THREE.NoColorSpace;
        renderer.copyFramebufferToTexture(this.getPicture(width, height, colorSpace), this.corner);
        const origin = this.getWorldOrigin({ width, height });
        const block = state.block > 1 ? state.block * pixelScale : 1;
        const blockOrigin = block * 4;
        uniforms.uScene.value = this.picture;
        uniforms.uArea.value.set(viewport.x, viewport.y, width, height);
        uniforms.uOrigin.value.set(Math.round(origin.x) % blockOrigin, Math.round(origin.y) % blockOrigin);
        uniforms.uBlock.value = block;
        uniforms.uScale.value = pixelScale;
        uniforms.uShake.value.set(state.shakeX, state.shakeY);
        uniforms.uFlash.value = state.flash;
        uniforms.uWaveCount.value = Math.min(MAX_WAVES, state.waves.length);
        state.waves.slice(0, MAX_WAVES).forEach((wave, i) =>
            uniforms.uWaves.value[i].set(wave.x, wave.y, wave.radius, wave.strength));
        renderer.render(this.scene, this.camera);
    }
    dispose(): void {
        this.picture?.dispose();
        this.lut?.dispose();
        this.geometry.dispose();
        this.material.dispose();
    }
    private getPicture(width: number, height: number, colorSpace: string): THREE.FramebufferTexture {
        if (!this.picture || this.picture.image.width !== width || this.picture.image.height !== height || this.picture.colorSpace !== colorSpace) {
            this.picture?.dispose();
            this.picture = new THREE.FramebufferTexture(width, height);
            this.picture.minFilter = this.picture.magFilter = THREE.NearestFilter;
            this.picture.generateMipmaps = false;
            this.picture.colorSpace = colorSpace;
        }
        return this.picture;
    }
}
