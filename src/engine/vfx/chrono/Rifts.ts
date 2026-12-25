import * as THREE from "three";
import { skipMeasuring } from "@/engine/view3d/material/SolidMaterial";
import type { viewFrame } from "../core/ViewFrame";
import { RIFT_FRAGMENT, RIFT_VERTEX } from "./riftShader";
/** Balls of bent light at the same time. */
const ROOM = 12;
const FIELDS = ["aSphere", "aState", "aMore"];
const FLOATS = FIELDS.length * 4;
/** The copy of the picture grows in steps, so that it is not made anew in every frame. */
const STEP = 128;
/** After the blades of rotors, everything else is drawn by then. */
const RENDER_ORDER = 60;
/** What one ball looks like right now. */
export interface Rift {
    x: number;
    y: number;
    z: number;
    radius: number;
    /** How much it bends the light. Above 0 what is in it looks larger, below 0 it seems to fall into the middle. */
    bend: number;
    /** Own light, how thick the air in it is, light of its hull, arcs on what is in it: all 0..1. */
    light: number;
    fog: number;
    hull: number;
    arcs: number;
    /** Turn of the picture in its middle, in radians. */
    whirl: number;
    seed: number;
}
type Surfaces = NonNullable<typeof viewFrame.surfaces>;
const viewport = new THREE.Vector4();
const corner = new THREE.Vector2();
/** Balls in which the light is bent, as time travel makes them. Filled anew for every frame. */
export class Rifts {
    readonly mesh: THREE.Mesh;
    private readonly values = new Float32Array(ROOM * FLOATS);
    private readonly buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
    private readonly geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
    private readonly material: THREE.RawShaderMaterial;
    private readonly part = new THREE.Vector4(0, 0, 1, 1);
    private picture?: THREE.FramebufferTexture;
    private count = 0;
    /** @param doesBend Draw the picture in them anew, or only add their light */
    constructor(private readonly surfaces: Surfaces, uTime: THREE.IUniform<number>, readonly doesBend: boolean) {
        const { geometry, buffer } = this;
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        FIELDS.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
        geometry.instanceCount = 0;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: RIFT_VERTEX, fragmentShader: RIFT_FRAGMENT, defines: doesBend ? { BENDS: "" } : {},
            uniforms: { ...surfaces, uTime, uPicture: { value: null }, uPart: { value: this.part } },
            depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            // The picture keeps in there which pixels stay crisp.
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const mesh = this.mesh = new THREE.Mesh(geometry, this.material);
        mesh.renderOrder = RENDER_ORDER;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        mesh.raycast = () => { };
        if (doesBend) {
            mesh.onBeforeRender = (renderer) => this.copy(renderer);
        }
    }
    begin(): void {
        this.count = 0;
    }
    add({ x, y, z, radius, bend, light, fog, hull, arcs, whirl, seed }: Rift): void {
        if (this.count < ROOM && radius > 1) {
            this.values.set([x, y, z, radius, bend, light, fog, seed, whirl, arcs, hull, 0], this.count++ * FLOATS);
        }
    }
    end(): void {
        const { mesh, count, buffer, geometry } = this;
        mesh.visible = count > 0;
        geometry.instanceCount = count;
        if (count) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * FLOATS);
            buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
        this.picture?.dispose();
    }
    /** Takes the part of the picture that they cover, as it is before they are drawn. */
    private copy(renderer: THREE.WebGLRenderer): void {
        const { values, count, surfaces, part, material } = this;
        const { x: width, y: height, z: unit } = surfaces.uFrame.value as THREE.Vector3, eye = surfaces.uEye.value as THREE.Vector4;
        const right = surfaces.uRight.value as THREE.Vector3, up = surfaces.uUp.value as THREE.Vector3;
        let left = Infinity, bottom = Infinity, end = -Infinity, top = -Infinity;
        for (let i = 0; i < count; i++) {
            const at = i * FLOATS, x = values[at] - eye.x, y = values[at + 1] - eye.y, z = values[at + 2] - eye.z, radius = values[at + 3] / unit + 2;
            const middleX = (x * right.x + y * right.y + z * right.z) / unit + width / 2, middleY = (x * up.x + y * up.y + z * up.z) / unit + height / 2;
            left = Math.min(left, middleX - radius);
            end = Math.max(end, middleX + radius);
            bottom = Math.min(bottom, middleY - radius);
            top = Math.max(top, middleY + radius);
        }
        left = Math.max(0, Math.floor(left));
        bottom = Math.max(0, Math.floor(bottom));
        const wide = Math.min(width, end) - left, tall = Math.min(height, top) - bottom;
        if (wide <= 0 || tall <= 0) {
            return;
        }
        const sizeX = Math.min(width, Math.ceil(wide / STEP) * STEP), sizeY = Math.min(height, Math.ceil(tall / STEP) * STEP);
        left = Math.min(left, width - sizeX);
        bottom = Math.min(bottom, height - sizeY);
        renderer.getCurrentViewport(viewport);
        // The copy only works between pictures that keep their colours in the same way.
        const colorSpace = renderer.getRenderTarget()?.texture.colorSpace ?? THREE.NoColorSpace;
        let { picture } = this;
        if (!picture || picture.image.width !== sizeX || picture.image.height !== sizeY || picture.colorSpace !== colorSpace) {
            picture?.dispose();
            picture = this.picture = new THREE.FramebufferTexture(sizeX, sizeY);
            picture.colorSpace = colorSpace;
            picture.minFilter = picture.magFilter = THREE.NearestFilter;
            picture.generateMipmaps = false;
        }
        renderer.copyFramebufferToTexture(picture, corner.set(viewport.x + left, viewport.y + bottom));
        part.set(left, bottom, sizeX, sizeY);
        material.uniforms.uPicture.value = picture;
        material.uniformsNeedUpdate = true;
    }
}
