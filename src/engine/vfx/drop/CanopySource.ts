import type { Quaternion, Vector3 } from "three";
/** What a canopy hangs on when it is no longer the soldier of the match: whoever has it sets `place` and `turn`. */
export interface Hanger {
    /** `cords` below his neck, as for a model whose origin is that far below the point where it holds him. */
    readonly place: Vector3;
    readonly turn: Quaternion;
    readonly scale: number;
    /** He is down, or fell out of it: from now on the canopy goes its own way. */
    release(isDown: boolean): void;
}
/** Parachutes of real cloth. Only the 3D view has them. */
export interface CanopySource {
    /** Are they shown at all? Then nobody else has to draw one. */
    readonly isShown: boolean;
    /** The canopy of somebody who has just died on it. Undefined if there is none near that place. */
    adopt(x: number, y: number, z: number): Hanger | undefined;
}
