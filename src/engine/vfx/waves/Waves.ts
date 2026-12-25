import { setLate } from "@/engine/gfx/rehearsal/cues";
import * as THREE from "three";
import { skipMeasuring } from "@/engine/view3d/material/SolidMaterial";
import type { viewFrame } from "../core/ViewFrame";
import { WAVE_FRAGMENT, WAVE_VERTEX, WaveKind } from "./waveShader";
export { WaveKind };
/** Waves at the same time. */
const ROOM = 16;
const FIELDS = [["aPlace", 4], ["aLook", 4], ["aColor", 4], ["aHeading", 2]] as const;
const FLOATS = 14;
/** On the lit surfaces, before everything that floats above them. */
const RENDER_ORDER = 8;
type Stage = NonNullable<typeof viewFrame.stage>;
type Surfaces = NonNullable<typeof viewFrame.surfaces>;
/** Fronts that run out over the ground and over everything that stands on it. Filled anew for every frame, one draw call. */
export class Waves {
    private readonly mesh: THREE.Mesh;
    private readonly values = new Float32Array(ROOM * FLOATS);
    private readonly buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
    private readonly geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
    private readonly material: THREE.RawShaderMaterial;
    private count = 0;
    constructor({ late }: Stage, surfaces: Surfaces) {
        const { geometry, buffer } = this;
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        let offset = 0;
        for (const [name, size] of FIELDS) {
            geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, offset));
            offset += size;
        }
        geometry.instanceCount = 0;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: WAVE_VERTEX, fragmentShader: WAVE_FRAGMENT, uniforms: { ...surfaces },
            depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
            // The picture keeps in there which pixels stay crisp.
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const mesh = this.mesh = new THREE.Mesh(geometry, this.material);
        mesh.renderOrder = RENDER_ORDER;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        mesh.raycast = () => { };
        setLate(mesh, true);
        late.add(mesh);
    }
    begin(): void {
        this.count = 0;
    }
    /**
     * @param radius Where its front is @param tail How far one sees its traces behind the front, world units
     * @param color 0xRRGGBB @param power 0..1
     * @param heading Direction in radians (0 = along x, a quarter turn further along z) and half the angle, left out if it runs to all sides
     */
    add(kind: WaveKind, x: number, y: number, z: number, radius: number, tail: number, color: number, power: number, seed: number, heading?: number, half = 4): void {
        this.put(kind, x, y, z, radius, tail, color, power, seed, heading === undefined ? 4 : half, Math.cos(heading ?? 0), Math.sin(heading ?? 0));
    }
    /** A line at a certain height above a place, on everything that stands in a circle. @param tail How far it shines up and down */
    level(x: number, y: number, z: number, radius: number, height: number, tail: number, color: number, power: number, seed: number): void {
        this.put(WaveKind.Level, x, y, z, radius, tail, color, power, seed, 4, height, 0);
    }
    private put(kind: WaveKind, x: number, y: number, z: number, radius: number, tail: number, color: number, power: number, seed: number, half: number, headingX: number, headingZ: number): void {
        if (this.count < ROOM && power > 0.02 && radius > 1) {
            const { values } = this, at = this.count++ * FLOATS;
            values[at] = x;
            values[at + 1] = y;
            values[at + 2] = z;
            values[at + 3] = radius;
            values[at + 4] = kind;
            values[at + 5] = power;
            values[at + 6] = tail;
            values[at + 7] = seed;
            values[at + 8] = (color >> 16 & 255) / 255;
            values[at + 9] = (color >> 8 & 255) / 255;
            values[at + 10] = (color & 255) / 255;
            values[at + 11] = half;
            values[at + 12] = headingX;
            values[at + 13] = headingZ;
        }
    }
    end(): void {
        const { count, buffer, geometry, mesh } = this;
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
    }
}
