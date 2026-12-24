import type { Rotation } from "./rotation";
/** Directions of the screen in some space, x, y and z of each: right, down, towards the viewer and upwards in the world. */
export type Axes = Float32Array;
export const RIGHT = 0;
export const DOWN = 3;
export const NEAR = 6;
export const UP = 9;
/** In the space of the world. */
const SCREEN = createScreen();
/** Length along one of the axes of the screen of a vector in the space of a turned thing. */
export function project(rotation: Rotation, axis: number, x: number, y: number, z: number): number {
    const a = SCREEN[axis];
    const b = SCREEN[axis + 1];
    const c = SCREEN[axis + 2];
    return (a * rotation[0] + b * rotation[3] + c * rotation[6]) * x + (a * rotation[1] + b * rotation[4] + c * rotation[7]) * y +
        (a * rotation[2] + b * rotation[5] + c * rotation[8]) * z;
}
/** The axes as seen by a turned thing. `turn` is how it is turned within something bigger that has the rotation. */
export function readAxes(rotation: Rotation, turn?: Rotation, target: Axes = new Float32Array(12)): Axes {
    for (let axis = 0; axis < 12; axis += 3) {
        const x = project(rotation, axis, 1, 0, 0);
        const y = project(rotation, axis, 0, 1, 0);
        const z = project(rotation, axis, 0, 0, 1);
        target[axis] = turn ? x * turn[0] + y * turn[3] + z * turn[6] : x;
        target[axis + 1] = turn ? x * turn[1] + y * turn[4] + z * turn[7] : y;
        target[axis + 2] = turn ? x * turn[2] + y * turn[5] + z * turn[8] : z;
    }
    return target;
}
function createScreen(): Axes {
    const flat = Math.SQRT1_2;
    const rise = Math.sqrt(3) / 2;
    return Float32Array.of(flat, 0, -flat, flat / 2, -rise, flat / 2, flat * rise, 0.5, flat * rise, 0, 1, 0);
}
/** Column of the picture that shows a place in something upright, in pixels from its middle. */
export function getColumn(front: number, left: number): number {
    return Math.floor((front - left) * Math.SQRT1_2);
}
/** Height of the same pixel above that of the middle. */
export function getRow(front: number, left: number, up: number): number {
    return (up * Math.sqrt(3) + (front + left) * Math.SQRT1_2) / 2;
}
