import * as THREE from "three";
import { PalettePhongMaterial } from "@/engine/gfx/material/PalettePhongMaterial";
import type { HullPart } from "./HullShape";
import { DEEP_FRAGMENT_SHADER, DEEP_VERTEX_SHADER, wreckFragmentShader, wreckVertexShader } from "./hullShader";
/** What the shaders of one hull have in common. */
export interface HullUniforms {
    [name: string]: THREE.IUniform;
    uLevel: THREE.IUniform<number>;
    uCut: THREE.IUniform<THREE.Vector2>;
    uHole: THREE.IUniform<THREE.Vector4>;
    uPaint: THREE.IUniform<number>;
    uBottom: THREE.IUniform<THREE.Color>;
    uSoot: THREE.IUniform<number>;
    uHeat: THREE.IUniform<number>;
    uTint: THREE.IUniform<THREE.Color>;
    uPixel: THREE.IUniform<number>;
}
/** Linear colours of what is below the water line. */
const BOTTOMS = { red: new THREE.Color(0.105, 0.009, 0.008), black: new THREE.Color(0.012, 0.013, 0.016) };
export type Bottom = keyof typeof BOTTOMS;
export function createHullUniforms(level: number, paint: number, bottom: Bottom): HullUniforms {
    return {
        uLevel: { value: level }, uCut: { value: new THREE.Vector2() }, uHole: { value: new THREE.Vector4() }, uPaint: { value: paint }, uBottom: { value: BOTTOMS[bottom] },
        uSoot: { value: 0 }, uHeat: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uPixel: { value: 1 },
    };
}
/** The material of the match for models, with breaks, soot, a red bottom, and nothing below the water. */
export class HullMaterial extends PalettePhongMaterial {
    constructor({ palette, paletteCount, paletteOffset, extraLight, place, isOnDeck }: HullPart, shared: HullUniforms) {
        super({ palette, paletteCount, paletteOffset, extraLight, vertexColors: true, side: THREE.DoubleSide });
        Object.assign(this.uniforms, shared, { uToShip: { value: place } }, isOnDeck ? { uPaint: { value: -Infinity } } : {});
        this.vertexShader = wreckVertexShader(this.vertexShader);
        this.fragmentShader = wreckFragmentShader(this.fragmentShader);
    }
}
/** The same hull as a dark shape in the depth. */
export function createDeepMaterial({ place }: Pick<HullPart, "place">, shared: HullUniforms): THREE.RawShaderMaterial {
    return new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: DEEP_VERTEX_SHADER, fragmentShader: DEEP_FRAGMENT_SHADER,
        uniforms: { ...shared, uToShip: { value: place } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
}
/** Meshes that draw nothing, but have the renderer compile the materials before they are needed. */
export function createSample(part: HullPart): THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] {
    const uniforms = createHullUniforms(0, 0, "red");
    const geometry = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "color"]) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    }
    geometry.setDrawRange(0, 0);
    return [new HullMaterial(part, uniforms), createDeepMaterial(part, uniforms)].map((material) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        return mesh;
    });
}
