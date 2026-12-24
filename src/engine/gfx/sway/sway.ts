import * as THREE from "three";
/** Cells of the field along each side. It repeats: a place of the map always has the same cell. */
export const SWAY_CELLS = 64;
/** World units of a cell. All cells together are wider than the view at its widest. */
export const SWAY_CELL = 384;
/** The bytes of the field hold leans from minus to plus this value. */
export const SWAY_RANGE = 1.25;
const BYTES = 4;
/** The share of its height that the top of a tree moves in a gale. */
export const TREE_GIVE = 0.3;
/**
 * How the wind bends what stands in the open, for all pictures that give way. The effects of the weather write it,
 * nothing has to be written per tree.
 */
export const sway = {
    /** Red and green: lean to the right and down on the screen, blue: how much leaves flutter, alpha: how much stiff things shake. */
    field: { value: createField() },
    /** Seconds, and the weight of the ice on branches from 0 to 1 */
    state: { value: new THREE.Vector2() },
    /** How fast flags wave, 1 in a fresh breeze. */
    breeze: 1,
};
function createField(): THREE.DataTexture {
    const field = new THREE.DataTexture(new Uint8Array(SWAY_CELLS * SWAY_CELLS * BYTES), SWAY_CELLS, SWAY_CELLS, THREE.RGBAFormat);
    field.minFilter = field.magFilter = THREE.LinearFilter;
    field.wrapS = field.wrapT = THREE.RepeatWrapping;
    field.colorSpace = THREE.NoColorSpace;
    writeCalm(field);
    return field;
}
function writeCalm(field: THREE.DataTexture): void {
    const data = field.image.data as Uint8Array;
    for (let i = 0; i < data.length; i += BYTES) {
        data[i] = data[i + 1] = 128;
        data[i + 2] = data[i + 3] = 0;
    }
    field.needsUpdate = true;
}
/** Reads how far the top of a tree leans at a place of the view: `right` and `down` on the screen, in shares of its height. */
export function readLean(x: number, z: number, target: { right: number; down: number }): void {
    const data = sway.field.value.image.data as Uint8Array;
    const cell = (Math.floor(x / SWAY_CELL) & (SWAY_CELLS - 1)) + (Math.floor(z / SWAY_CELL) & (SWAY_CELLS - 1)) * SWAY_CELLS;
    target.right = (data[cell * BYTES] / 128 - 1) * SWAY_RANGE * TREE_GIVE;
    target.down = (data[cell * BYTES + 1] / 128 - 1) * SWAY_RANGE * TREE_GIVE * 0.5;
}
/** Everything stands upright again. */
export function calmSway(): void {
    writeCalm(sway.field.value);
    sway.state.value.set(0, 0);
    sway.breeze = 1;
}
/** Hands the shared state to a compiled material. */
export function shareSway(uniforms: { [name: string]: THREE.IUniform }): void {
    uniforms.swayField = sway.field;
    uniforms.swayState = sway.state;
}
