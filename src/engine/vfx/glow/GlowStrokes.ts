import * as THREE from "three";
import { skipMeasuring } from "@/engine/view3d/material/SolidMaterial";
import type { VfxContext } from "../core/VfxContext";
import type { viewFrame } from "../core/ViewFrame";
import { WeatherKind } from "../WeatherInfo";
import { GLOW_FRAGMENT, GLOW_VERTEX } from "./glowShader";
/** How thick the air is in weather that leaves something hanging in it. */
const THICKNESS: Partial<Record<WeatherKind, number>> = {
    [WeatherKind.Fog]: 1, [WeatherKind.Sand]: 1, [WeatherKind.Storm]: 0.35, [WeatherKind.Blizzard]: 0.8, [WeatherKind.Tornado]: 0.5, [WeatherKind.Gale]: 0.25,
};
const FIELDS = ["aFrom", "aTo", "aLight", "aPower"];
const FLOATS = FIELDS.length * 4;
/** After the sprites and the smoke, before the balls that bend the light. */
const RENDER_ORDER = 50;
type Stage = NonNullable<typeof viewFrame.stage>;
type Surfaces = NonNullable<typeof viewFrame.surfaces>;
/**
 * Beams, bolts and arcs of the 3D view: lines of light in the world that make the air around them glow. All in one draw call,
 * filled anew for every frame.
 */
export class GlowStrokes {
    /** Strokes beyond this number are left out. */
    limit: number;
    private readonly mesh: THREE.Mesh;
    private readonly values: Float32Array;
    private readonly buffer: THREE.InstancedInterleavedBuffer;
    private readonly geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
    private readonly material: THREE.RawShaderMaterial;
    private readonly air = new THREE.Vector3();
    private count = 0;
    constructor({ late, uniforms: { uTime } }: Stage, surfaces: Surfaces, room: number) {
        const { geometry } = this;
        this.limit = room;
        this.values = new Float32Array(room * FLOATS);
        const buffer = this.buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), 2));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        FIELDS.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
        geometry.instanceCount = 0;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: GLOW_VERTEX, fragmentShader: GLOW_FRAGMENT,
            uniforms: { ...surfaces, uTime, uAir: { value: this.air } },
            depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
            // The picture keeps in there which pixels stay crisp.
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const mesh = this.mesh = new THREE.Mesh(geometry, this.material);
        mesh.renderOrder = RENDER_ORDER;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        mesh.raycast = () => { };
        late.add(mesh);
    }
    begin(): void {
        this.count = 0;
    }
    /**
     * Two equal ends make a dot.
     * @param core Half the width of its white core in world units, 0 = only air that glows
     * @param reach How far the glow around it gets, world units
     * @param color 0xRRGGBB @param power 0..1 and more, at both ends
     * @param dust 0..1, how much dust and vapour show in it, for wide lines only
     * @param nearer World units that it is moved towards the viewer, so that what it touches does not hide it
     */
    add(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, core: number, reach: number, color: number,
        power: number, endPower: number = power, dust: number = 0, nearer: number = 24): void {
        if (this.count >= this.limit || power <= 0.004 && endPower <= 0.004) {
            return;
        }
        const { values } = this;
        let at = this.count++ * FLOATS;
        values[at++] = x0;
        values[at++] = y0;
        values[at++] = z0;
        values[at++] = core;
        values[at++] = x1;
        values[at++] = y1;
        values[at++] = z1;
        values[at++] = reach;
        values[at++] = (color >> 16 & 255) / 255;
        values[at++] = (color >> 8 & 255) / 255;
        values[at++] = (color & 255) / 255;
        values[at++] = dust;
        values[at++] = power;
        values[at++] = endPower;
        values[at] = nearer;
    }
    end({ weather, wind }: VfxContext): void {
        const { count, buffer, geometry, mesh, air } = this;
        mesh.visible = count > 0;
        geometry.instanceCount = count;
        if (count) {
            air.set(Math.min(1, weather.rain * 0.7 + weather.snowfall * 0.6 + (THICKNESS[weather.kind] ?? 0) * weather.intensity), wind.x, wind.z);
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
