import type * as THREE from 'three';
/** Draws something for the graphics card alone. The target and the state of the renderer are the same afterwards. */
export type Cue = (renderer: THREE.WebGLRenderer) => void;
/**
 * For parts of the scene that make some things only when somebody needs them: how to make them all now. They may stay hidden, but they
 * have to hang in a scene as long as the match lasts, or three.js forgets their shaders.
 */
export function setPreparation(object: THREE.Object3D, prepare: () => void): void {
    object.userData.prepare = prepare;
}
/** Something else shows this object and all that is in it, or no longer: it needs no rehearsal. */
export function setSpare(object: THREE.Object3D, isSpare: boolean): void {
    object.userData.isSpare = isSpare;
}
/**
 * For objects that draw into pictures of their own before they are drawn themselves: how to do that once, whether or not there is
 * anything to be seen of them yet.
 */
export function setCue(object: THREE.Object3D, cue: Cue): void {
    object.userData.cue = cue;
}
