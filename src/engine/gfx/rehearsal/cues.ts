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
/**
 * Nobody needs this object in the first minutes of a match, only later or never: a storm, a chronosphere, another kind of weather. The
 * loading screen does not wait for its shaders, see `LateRehearsal`.
 */
export function setLate(object: THREE.Object3D, isLate: boolean): void {
    object.userData.isLate = isLate;
}
/** The loading screen can do without it: it is late and there is nothing to be seen of it yet, or something else shows it. */
export function isLate(object: THREE.Object3D): boolean {
    const { visible, userData } = object;
    return !!userData.isSpare || !!userData.isLate && (!visible || isIdle(object as THREE.Mesh));
}
/** Nothing of it is drawn at present. Some things show themselves like that once, only to have their shaders built. */
export function isIdle({ geometry }: THREE.Mesh): boolean {
    return !!geometry && (!geometry.drawRange.count || (geometry as THREE.InstancedBufferGeometry).instanceCount === 0);
}
/** Something else shows this object and all that is in it, or no longer: it needs no rehearsal before the match. */
export function setSpare(object: THREE.Object3D, isSpare: boolean): void {
    object.userData.isSpare = isSpare;
}
/** For late objects that draw something else first: how to ask for the shaders of that. */
export function setHelper(object: THREE.Object3D, request: Cue): void {
    object.userData.helper = request;
}
/**
 * For objects that draw into pictures of their own before they are drawn themselves: how to do that once, whether or not there is
 * anything to be seen of them yet.
 */
export function setCue(object: THREE.Object3D, cue: Cue): void {
    object.userData.cue = cue;
}
