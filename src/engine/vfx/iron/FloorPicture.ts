import * as THREE from "three";
import type { VfxContext } from "../core/VfxContext";
/** Places along both edges, and world units between two of them. */
const PLACES = 25;
const STEP = 64;
/** The ground around a place for shaders: its height, and whether water stands there. */
export class FloorPicture {
    readonly uniforms: { uFloor: THREE.IUniform<THREE.DataTexture>; uGrid: THREE.IUniform<THREE.Vector4> };
    private readonly values = new Float32Array(PLACES * PLACES * 2);
    constructor() {
        const texture = new THREE.DataTexture(this.values, PLACES, PLACES, THREE.RGFormat, THREE.FloatType);
        texture.minFilter = texture.magFilter = THREE.NearestFilter;
        this.uniforms = { uFloor: { value: texture }, uGrid: { value: new THREE.Vector4(0, 0, STEP, PLACES) } };
    }
    /** @param y Height near which the ground is, so that a bridge is not mistaken for the river below it */
    measure({ ground, terrain }: VfxContext, x: number, z: number, y: number): void {
        const { values, uniforms: { uFloor, uGrid } } = this, half = Math.floor(PLACES / 2);
        // On whole steps the corners of the tiles are among the places.
        const x0 = (Math.round(x / STEP) - half) * STEP, z0 = (Math.round(z / STEP) - half) * STEP;
        for (let i = 0; i < PLACES * PLACES; i++) {
            const px = x0 + (i % PLACES) * STEP, pz = z0 + Math.floor(i / PLACES) * STEP;
            values[i * 2] = ground.floorY(px, pz, y);
            values[i * 2 + 1] = ground.isAwash(px, pz, y) ? 1 : Math.min(1, terrain.waterAt(px, pz) / 5) * (1 - terrain.iceAt(px, pz));
        }
        uGrid.value.set(x0, z0, STEP, PLACES);
        uFloor.value.needsUpdate = true;
    }
    dispose(): void {
        this.uniforms.uFloor.value.dispose();
    }
}
/** GLSL: `floorAt(p)`, height and water at a place on the ground. */
export const FLOOR = `
uniform highp sampler2D uFloor;
uniform vec4 uGrid;
vec2 floorAt(vec2 p) {
    vec2 q = clamp((p - uGrid.xy) / uGrid.z, vec2(0.0), vec2(uGrid.w - 1.001));
    ivec2 i = ivec2(q);
    vec2 f = q - vec2(i);
    return mix(mix(texelFetch(uFloor, i, 0).rg, texelFetch(uFloor, i + ivec2(1, 0), 0).rg, f.x),
        mix(texelFetch(uFloor, i + ivec2(0, 1), 0).rg, texelFetch(uFloor, i + ivec2(1, 1), 0).rg, f.x), f.y);
}
`;
