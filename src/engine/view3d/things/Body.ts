import type { PressField } from '../ground/PressField';
import type { Figure } from '../model/Figure';
import type { Cover } from './Cover';
/** Somebody's figure with what belongs to it. Whoever has it moves it and takes it away in the end, the match does neither. */
export interface Body {
    readonly figure: Figure;
    /** Snow, water and dust on him. It goes on from what he had when he was alive. */
    readonly cover: Cover;
    /** Direction he looks to, see `Figure.face()`. */
    readonly angle: number;
    /** How he moved along x and z, world units per second. */
    readonly way?: readonly [x: number, z: number];
    /** The grass that he lies on. */
    readonly press: Pick<PressField, 'press'>;
}
