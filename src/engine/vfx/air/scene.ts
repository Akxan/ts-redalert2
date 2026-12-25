import * as THREE from "three";
import { SUN_DIRECTION } from "@/engine/view3d/light/Sun";
import { viewFrame } from "../core/ViewFrame";
/** Pictures of the solid things and the way one looks at them, as `SURFACE_INPUT` wants them. */
const SURFACES = ["uDepth", "uShape", "uColor", "uEye", "uRight", "uUp", "uBack", "uFrame"] as const;
export type SceneUniforms = Record<string, THREE.IUniform>;
/**
 * What the shaders of clouds in the air of the 3D view have to know: what stands behind and in them, from where one looks, and the light
 * of the battlefield. Call `updateScene` right before they are drawn.
 */
export function createScene(): SceneUniforms {
    return {
        uDepth: { value: null }, uShape: { value: null }, uColor: { value: null }, uEye: { value: new THREE.Vector4(0, 0, 0, 1) },
        uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uBack: { value: new THREE.Vector3(0, 0, 1) },
        uFrame: { value: new THREE.Vector3(1, 1, 1) }, uSunDirection: { value: SUN_DIRECTION },
        uSunLight: { value: new THREE.Vector3(1.12, 1.07, 0.96) }, uShade: { value: new THREE.Vector3(0.5, 0.52, 0.72) },
        uTint: { value: new THREE.Vector3(1, 1, 1) }, uOvercast: { value: 0 }, uFlash: { value: 0 },
    };
}
export function updateScene(uniforms: SceneUniforms): void {
    const { surfaces, stage } = viewFrame, light = stage?.lightState;
    if (surfaces) {
        for (const name of SURFACES) {
            uniforms[name].value = surfaces[name].value;
        }
    }
    if (light) {
        uniforms.uSunLight.value = light.sun;
        uniforms.uShade.value = light.shade;
        uniforms.uTint.value = light.tint;
        uniforms.uOvercast.value = light.overcast;
        uniforms.uFlash.value = light.flash;
    }
}
/**
 * GLSL: the light in a cloud of dust or drops. `sunny`: share of the sun that gets there, `high`: -1 at its foot, 1 at its top. Light is thrown
 * to and fro in it: the dark side is never as dark as that of something solid.
 */
export const CLOUD_LIGHT = `
uniform vec3 uSunLight;
uniform vec3 uShade;
uniform vec3 uTint;
uniform float uOvercast;
uniform float uFlash;
vec3 cloudLight(float sunny, float high) {
    vec3 shade = (uShade * 0.8 + 0.2 * uSunLight) * (0.92 + 0.2 * high);
    vec3 light = mix(shade, uSunLight * 1.05, sunny);
    vec3 grey = dot(uSunLight, vec3(0.3, 0.59, 0.11)) * vec3(0.876, 0.885, 0.904) * (0.86 + 0.12 * high + 0.1 * sunny);
    return mix(light, grey, uOvercast * 0.85) * uTint + uFlash * 0.6;
}
/** Nothing in the air is as white as a lamp. */
vec3 softWhite(vec3 color) {
    return mix(color, 1.0 - 0.2 * exp((0.8 - color) / 0.2), step(0.8, color));
}`;
/** Blending of a colour that is multiplied by how much it covers already. The alpha of the picture says where edges are smoothed: that stays. */
export const COVERING = {
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
} as const;
