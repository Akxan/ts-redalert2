import type * as THREE from 'three';
/** What three.js knows about a shader that it has compiled. */
export interface Program {
    /** Asks the graphics driver without waiting for it. */
    isReady(): boolean;
    /** Filled when the shader is drawn for the first time. */
    diagnostics?: { runnable: boolean };
}
/** The shader that a material is drawn with, undefined before three.js has asked for one. */
export function programOf(renderer: THREE.WebGLRenderer, material: THREE.Material): Program | undefined {
    return (renderer.properties.get(material) as { currentProgram?: Program }).currentProgram;
}
