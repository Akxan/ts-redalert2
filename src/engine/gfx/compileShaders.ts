import * as THREE from "three";
/** What only comes later in a match, see `showSample`. */
const samples = new Set<THREE.Object3D>();
/** Hidden for as long as something else is drawn in their place. */
const replaced = new WeakSet<THREE.Object3D>();
/**
 * The card builds the shaders of this thing together with those of the battlefield, although it is not part of it and never drawn.
 * Whoever shows something of a new kind in the middle of a match gives an example here, or its first picture waits for the card.
 * @returns Takes the example back
 */
export function showSample(sample: THREE.Object3D): () => void {
    samples.add(sample);
    return () => samples.delete(sample);
}
/** Hides a picture in whose place something else is drawn, or shows it again. Its shaders are not worth the time until then. */
export function replacePicture(picture: THREE.Object3D, isReplaced: boolean): void {
    picture.visible = !isReplaced;
    isReplaced ? replaced.add(picture) : replaced.delete(picture);
}
/** The part of a scene that a camera can see. Three.js asks for the shaders of whatever this names. */
class SeenPart extends THREE.Object3D {
    constructor(private readonly whole: THREE.Object3D, private readonly camera: THREE.Camera) {
        super();
    }
    /** What is hidden now can be shown at any time. What lies on another layer is never drawn: batches are drawn in its place. */
    override traverse(callback: (object: THREE.Object3D) => void, object = this.whole): void {
        if (replaced.has(object)) {
            return;
        }
        if (object.layers.test(this.camera.layers)) {
            callback(object);
        }
        for (const child of object.children) {
            this.traverse(callback, child);
        }
    }
}
/**
 * The graphics card builds all shaders of a scene side by side while other things go on.
 * @param isBattlefield Also those of the examples
 */
export function compileShaders(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, isBattlefield = false): void {
    renderer.compile(new SeenPart(scene, camera), camera, scene);
    if (isBattlefield) {
        samples.forEach((sample) => renderer.compile(sample, camera, scene));
    }
}
