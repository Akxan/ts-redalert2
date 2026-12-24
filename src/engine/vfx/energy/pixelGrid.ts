import * as THREE from "three";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import { viewFrame } from "../core/ViewFrame";
/** Shared by everything that is drawn on the grid of screen pixels that sticks to the map. The 3D view has no such grid. */
export const GRID_UNIFORMS = {
    uViewport: { value: new THREE.Vector2(1, 1) },
    /** World origin in pixels: exact, then rounded, so that the grid moves with the map. */
    uOrigin: { value: new THREE.Vector4() },
    uCell: { value: 1 },
    uSolid: viewFrame.uniforms.uSolid,
};
/** Vertex shader: `toCell` finds the middle of the cell of a point, in the 3D view the point itself. `fromCell` is the way back. */
export const GRID_GLSL = `
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform vec2 uViewport;
uniform vec4 uOrigin;
uniform float uCell;
uniform float uSolid;
vec3 toCell(vec3 position, float nearer) {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    view.z += nearer * ${(PIXEL_IN_WORLD * Math.sqrt(3)).toFixed(5)};
    vec4 clip = projectionMatrix * view;
    vec2 pixel = (clip.xy * 0.5 + 0.5) * uViewport - uOrigin.xy;
    return vec3(uSolid > 0.5 ? pixel / uCell : floor(pixel / uCell) + 0.5, clip.z);
}
vec4 fromCell(vec2 cell, float depth) {
    vec2 pixel = uOrigin.zw + cell * uCell;
    return vec4(pixel / uViewport * 2.0 - 1.0, depth, 1.0);
}`;
/** Fragment shader: threshold of the 4x4 dither pattern, 0 to 15/16. */
export const DITHER_GLSL = `
float bayer2(vec2 p) {
    return fract(p.x * 0.5 + p.y * p.y * 0.75);
}
float bayer4(vec2 p) {
    p = mod(floor(p), 4.0);
    return bayer2(floor(p * 0.5)) * 0.25 + bayer2(mod(p, 2.0));
}`;
const viewport = new THREE.Vector4();
const origin = new THREE.Vector3();
/** Keeps the grid in step with the camera whenever `mesh` is drawn. */
export function followGrid(mesh: THREE.Mesh): void {
    mesh.onBeforeRender = (renderer, _scene, camera, _geometry, material) => {
        const { uViewport, uOrigin, uCell } = GRID_UNIFORMS;
        renderer.getCurrentViewport(viewport);
        uViewport.value.set(viewport.z, viewport.w);
        uCell.value = Math.max(0.001, (viewport.z * camera.projectionMatrix.elements[0] * PIXEL_IN_WORLD) / 2);
        origin.setFromMatrixPosition(mesh.matrixWorld).project(camera);
        const x = (origin.x * 0.5 + 0.5) * viewport.z;
        const y = (origin.y * 0.5 + 0.5) * viewport.w;
        uOrigin.value.set(x, y, viewFrame.isSolid ? x : Math.round(x), viewFrame.isSolid ? y : Math.round(y));
        (material as THREE.RawShaderMaterial).uniformsNeedUpdate = true;
    };
}
