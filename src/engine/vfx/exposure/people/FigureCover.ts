import * as THREE from "three";
import type { BatchedMesh } from "@/engine/gfx/batch/BatchedMesh";
import { cutSprite } from "@/engine/gfx/batch/cutSprite";
import type { VfxContext } from "../../core/VfxContext";
/** What sticks to somebody. All values from 0 to 1. */
export interface Cover {
    wet: number;
    snow: number;
    ice: number;
    dust: number;
}
/** The drawn picture of a soldier: a rectangle of two halves that shows a part of a texture. */
type PictureMesh = BatchedMesh & { material: THREE.Material & { map?: THREE.Texture } };
const CAPACITY = 64;
const VERTICES = 8;
const TRIANGLES = [0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5];
/** Kinds of soldiers on one screen, each needs a draw call. */
const MAX_LAYERS = 14;
/** World units towards the viewer, just in front of the picture that it covers. */
const NEARER = 3;
const VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
in vec3 position;
in vec2 uv;
in vec4 aArea;
in vec4 aCover;
in vec4 aLook;
out vec2 vUv;
flat out vec4 vArea;
flat out vec4 vCover;
flat out vec4 vLook;
void main() {
    vUv = uv;
    vArea = aArea;
    vCover = aCover;
    vLook = vec4(aLook.xyz * (255.0 / 128.0), aLook.w * 2.0 - 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPicture;
uniform vec2 uSize;
in vec2 vUv;
flat in vec4 vArea;
flat in vec4 vCover;
flat in vec4 vLook;
out vec4 fragColor;
float scatter(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
bool isFilled(vec2 at) {
    return at.x > vArea.x && at.y > vArea.y && at.x < vArea.z && at.y < vArea.w && texture(uPicture, at).r > 0.002;
}
/** 1 at the edge of the picture in this direction, less just behind it and 0 inside. */
float edge(vec2 step2) {
    return !isFilled(vUv + step2) ? 1.0 : !isFilled(vUv + step2 * 2.0) ? 0.55 : 0.0;
}
void main() {
    if (!isFilled(vUv)) {
        discard;
    }
    vec2 texel = 1.0 / uSize;
    vec2 inside = floor((vUv - vArea.xy) * uSize);
    float height = (vUv.y - vArea.y) / (vArea.w - vArea.y);
    float grain = scatter(inside + 3.0);
    float sky = edge(vec2(0.0, texel.y));
    float side = abs(vLook.w) > 0.15 ? edge(vec2(-sign(vLook.w) * texel.x, 0.0)) * min(1.0, abs(vLook.w) * 1.6) : 0.0;
    float hold = max(sky, side * 0.92);
    vec3 light = vLook.rgb;
    if (hold * vCover.y > 0.18 + grain * 0.62) {
        fragColor = vec4(mix(vec3(0.66, 0.76, 0.85), vec3(0.96, 0.98, 1.0), sky >= side ? 0.55 + 0.45 * sky : 0.35 + 0.3 * grain) * light, 1.0);
        return;
    }
    vec4 film = vec4(0.0, 0.0, 0.0, vCover.x * 0.32);
    if (vCover.x > 0.35 && grain > 0.93 && sky > 0.0) {
        film = vec4(vec3(0.42, 0.5, 0.56) * light, 0.6) * vCover.x;
    }
    float dust = vCover.w * (0.62 - height * 0.38) * (grain > 0.4 ? 1.0 : 0.45);
    film = vec4(vec3(0.62, 0.5, 0.33) * light * dust, dust) + film * (1.0 - dust);
    if (vCover.z > 0.05) {
        float glaze = sky * vCover.z > 0.25 + grain * 0.6 ? 0.72 : vCover.z * 0.16;
        film = vec4(vec3(0.78, 0.9, 0.98) * light * glaze, glaze) + film * (1.0 - glaze);
    }
    if (film.a < 0.02) {
        discard;
    }
    fragColor = film;
}`;
/** Wet cloth, snow on helmets and on the side to the wind, ice and dust: drawn once more over the picture of a soldier. */
export class FigureCover {
    private readonly layers = new Map<THREE.Texture, CoverLayer>();
    private sample?: CoverLayer;
    constructor(private readonly ctx: VfxContext) { }
    /** From now on the graphics card knows how to draw them: one without any soldier stays there unseen. */
    rehearse(): void {
        if (!this.sample) {
            this.sample = new CoverLayer(new THREE.DataTexture(new Uint8Array(4), 1, 1));
            this.ctx.root.add(this.sample.mesh);
        }
    }
    begin(): void {
        this.layers.forEach((layer) => layer.begin());
    }
    /**
     * @param mesh Its world matrix has to be up to date
     * @param wind Where the wind blows on the screen, -1 = to the left and 1 = to the right
     * @param viewer Direction to the viewer
     */
    add(mesh: PictureMesh, cover: Readonly<Cover>, wind: number, tint: number, viewer: THREE.Vector3): void {
        const picture = mesh.material.map;
        if (!picture) {
            return;
        }
        let layer = this.layers.get(picture);
        if (!layer) {
            if (this.layers.size >= MAX_LAYERS) {
                this.dropUnused();
            }
            if (this.layers.size >= MAX_LAYERS) {
                return;
            }
            layer = new CoverLayer(picture);
            this.layers.set(picture, layer);
            this.ctx.root.add(layer.mesh);
        }
        layer.add(mesh, cover, wind, tint, viewer);
    }
    end(): void {
        this.layers.forEach((layer) => layer.end());
    }
    dispose(): void {
        [...this.layers.values(), this.sample].forEach((layer) => layer?.dispose());
        this.layers.clear();
        this.sample = undefined;
    }
    private dropUnused(): void {
        for (const [picture, layer] of this.layers) {
            if (!layer.isUsed) {
                layer.dispose();
                this.layers.delete(picture);
            }
        }
    }
}
/** All covered soldiers with the same pictures. */
class CoverLayer {
    readonly mesh: THREE.Mesh;
    private readonly positions = new Float32Array(CAPACITY * VERTICES * 3);
    private readonly uvs = new Float32Array(CAPACITY * VERTICES * 2);
    private readonly areas = new Float32Array(CAPACITY * VERTICES * 4);
    private readonly covers = new Uint8Array(CAPACITY * VERTICES * 4);
    private readonly looks = new Uint8Array(CAPACITY * VERTICES * 4);
    private readonly geometry = new THREE.BufferGeometry();
    private readonly material: THREE.RawShaderMaterial;
    private readonly attributes: THREE.BufferAttribute[];
    private count = 0;
    constructor(picture: THREE.Texture) {
        this.attributes = [
            this.addAttribute("position", this.positions, 3, false), this.addAttribute("uv", this.uvs, 2, false),
            this.addAttribute("aArea", this.areas, 4, false), this.addAttribute("aCover", this.covers, 4, true),
            this.addAttribute("aLook", this.looks, 4, true),
        ];
        const index = new Uint16Array(CAPACITY * TRIANGLES.length);
        for (let i = 0; i < index.length; i++) {
            index[i] = TRIANGLES[i % TRIANGLES.length] + Math.floor(i / TRIANGLES.length) * VERTICES;
        }
        this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
        const { width, height } = picture.image as { width: number; height: number };
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER,
            uniforms: { uPicture: { value: picture }, uSize: { value: new THREE.Vector2(width, height) } },
            transparent: true, depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        });
        this.mesh = new THREE.Mesh(this.geometry, this.material);
        this.mesh.renderOrder = 2.5;
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.visible = false;
        this.mesh.raycast = () => { };
        // Its points are in world space already, whatever the parents are.
        this.mesh.updateMatrixWorld = () => { };
    }
    get isUsed(): boolean {
        return this.count > 0;
    }
    begin(): void {
        this.count = 0;
    }
    add(mesh: PictureMesh, { wet, snow, ice, dust }: Readonly<Cover>, wind: number, tint: number, viewer: THREE.Vector3): void {
        const { geometry, matrixWorld: { elements } } = mesh;
        const source = geometry.getAttribute("position").array;
        const uv = geometry.getAttribute("uv").array;
        if (this.count >= CAPACITY || source.length !== VERTICES * 3) {
            return;
        }
        const first = this.count++ * VERTICES;
        const { positions, areas, covers, looks } = this;
        let left = Infinity;
        let bottom = Infinity;
        let right = -Infinity;
        let top = -Infinity;
        for (let i = 0; i < VERTICES; i++) {
            const x = source[i * 3];
            const y = source[i * 3 + 1];
            const z = source[i * 3 + 2];
            const at = (first + i) * 3;
            positions[at] = elements[0] * x + elements[4] * y + elements[8] * z + elements[12] + viewer.x * NEARER;
            positions[at + 1] = elements[1] * x + elements[5] * y + elements[9] * z + elements[13] + viewer.y * NEARER;
            positions[at + 2] = elements[2] * x + elements[6] * y + elements[10] * z + elements[14] + viewer.z * NEARER;
            left = Math.min(left, uv[i * 2]);
            right = Math.max(right, uv[i * 2]);
            bottom = Math.min(bottom, uv[i * 2 + 1]);
            top = Math.max(top, uv[i * 2 + 1]);
        }
        this.uvs.set(uv, first * 2);
        if (mesh.hiddenHeight > 0) {
            cutSprite(mesh, positions, this.uvs, first);
        }
        for (let i = first * 4; i < (first + VERTICES) * 4; i += 4) {
            areas[i] = left;
            areas[i + 1] = bottom;
            areas[i + 2] = right;
            areas[i + 3] = top;
            covers[i] = wet * 255;
            covers[i + 1] = snow * 255;
            covers[i + 2] = ice * 255;
            covers[i + 3] = dust * 255;
            looks[i] = tint;
            looks[i + 1] = tint >> 8;
            looks[i + 2] = tint >> 16;
            looks[i + 3] = (wind * 0.5 + 0.5) * 255;
        }
    }
    end(): void {
        this.mesh.visible = this.count > 0;
        this.geometry.setDrawRange(0, this.count * TRIANGLES.length);
        for (const attribute of this.attributes) {
            attribute.clearUpdateRanges();
            if (this.count) {
                attribute.addUpdateRange(0, this.count * VERTICES * attribute.itemSize);
                attribute.needsUpdate = true;
            }
        }
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
    }
    private addAttribute(name: string, array: Float32Array | Uint8Array, itemSize: number, normalized: boolean): THREE.BufferAttribute {
        const attribute = new THREE.BufferAttribute(array, itemSize, normalized);
        attribute.setUsage(THREE.DynamicDrawUsage);
        this.geometry.setAttribute(name, attribute);
        return attribute;
    }
}
