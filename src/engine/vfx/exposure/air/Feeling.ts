import type { Figure } from "@/engine/view3d/model/Figure";
/** What somebody feels of the air around him right now. */
export interface Feeling {
    /** Where the air goes, of unit length. */
    x: number;
    z: number;
    /** How hard it pushes, 1 = one can hardly stand. */
    pressure: number;
    /** 0 to 1, how hard it presses down on him. */
    down: number;
    /** 0 to 1, how close the blades of a helicopter are above him. */
    blades: number;
    /** 0 to 1, how much of the wind comes from a rotor. */
    wash: number;
    /** 0 to 1, the front of an explosion that passes him right now. */
    shock: number;
    /** 0 to 1, how close the tornado is. */
    whirl: number;
    /** 0 to 1, what flies in the air and stings: sand, snow, hail, the dust below a rotor. */
    grit: number;
    /** 0 to 1, ice that falls on his head. */
    hail: number;
    /** 0 to 1, how hot a fire is in his face, or how much the flash of a nuclear bomb blinds him, and the way away from it, of unit length. */
    glow: number;
    glowX: number;
    glowZ: number;
    /** 0 to 1, how close a jet passes over him or a rocket starts right now, and where to look for it, of unit length. */
    roar: number;
    roarX: number;
    roarZ: number;
}
/** Heat that nobody minds. Light that comes up by more than this at once is the flash of a bomb. */
export const FAINT_GLOW = 0.1;
export const FLASH = 0.35;
/** Noise of a jet or a rocket right above that makes one start, and seconds until the next one does it again. */
export const LOUD = 0.35;
export const USED_TO = 4;
export const STILL: Readonly<Feeling> = { x: 1, z: 0, pressure: 0, down: 0, blades: 0, wash: 0, shock: 0, whirl: 0, grit: 0, hail: 0, glow: 0, glowX: 1, glowZ: 0, roar: 0, roarX: 1, roarZ: 0 };
/** What the match has somebody do meanwhile. */
export interface Duty {
    /** On his feet and his hands not needed: neither lying, dug in, swimming, flying nor shooting. */
    isFree: boolean;
    /** Walks. His legs belong to the match. */
    isMoving: boolean;
    /** Shoots. His arms belong to the match, his legs hold him. */
    isShooting: boolean;
    /** Lies on the ground because the match wants it. */
    isProne: boolean;
    /** Something else moves his whole body, such as a hit. */
    isTaken: boolean;
    hasHat: boolean;
    hasSkirt: boolean;
    isCivilian: boolean;
}
/** What moving air does to somebody who is shown as a model. The match says where he is and what he does, this only bends him. */
export interface LivingBody {
    /** World units that the air has pushed him from his place. */
    readonly wayX: number;
    readonly wayZ: number;
    /** Nothing blows, and nothing of it is left. */
    readonly isAsleep: boolean;
    /** @param angle Radians to which the match lets him look, see `Figure.face` */
    update(dt: number, feeling: Readonly<Feeling>, duty: Readonly<Duty>, angle: number): void;
    /** Bends the body that the match has just posed. Its matrices are not computed yet. */
    bend(figure: Figure): void;
    /** Moves his clothes, right after the matrices of his pose are computed. */
    drape?(figure: Figure): void;
    /** Gives back the movement of the match. */
    release(): void;
    /** Looks at something for some seconds. (x, z) is the way there, `up` how much higher it is than he is. */
    look(x: number, z: number, up: number, seconds: number): void;
}
