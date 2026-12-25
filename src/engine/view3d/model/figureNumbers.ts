import { signTurn } from './afloat';
import type { Figure } from './Figure';
import { packSickness } from './sicknessShader';
/** Numbers of a figure for the vertex shader: `aPlace`, `aTurn`, `aWear`, `aLook` and `aMore`, see `MODEL_VERTEX_SHADER`. */
export const FIGURE_FLOATS = 20;
/** Those of the figure that is written right now, rounded as in the list that they go to. */
const row = new Float32Array(FIGURE_FLOATS);
/** Steps of two values that share a number: small enough for the eye, and few enough that a slow change is no work in every frame. */
const COARSE = 128;
const FINE = 64;
/** @param first 0..1.99, or less than 0 @param second 0..1 */
export function packShares(first: number, second: number): number {
    return first < 0 ? -1 : Math.min(255, Math.round(first * COARSE)) + Math.min(FINE - 1, Math.round(second * (FINE - 1))) / FINE;
}
/** Ways to a fire and shades of soot that the shader can tell apart, and what is left for the soot on all sides. */
export const FIRE_WAYS = 64;
export const FIRE_SHADES = 16;
export const EVEN_SOOT = 0.99;
/** Steps in which the share of crystals in a hold is told: five bits. */
const GEM_STEPS = 31;
/** Soot as the shader reads it. From 2 on the whole steps tell which side has more of it. */
export function packSoot({ soot, seared, searedFrom }: Figure): number {
    const shade = Math.round(seared * (FIRE_SHADES - 1));
    if (shade <= 0) {
        return soot;
    }
    return 2 + (Math.round((searedFrom / (Math.PI * 2)) * FIRE_WAYS) & (FIRE_WAYS - 1)) * FIRE_SHADES + shade + EVEN_SOOT * Math.min(1, soot);
}
/** Power, the share of crystals in what it carries, and how sick it is, see `aMore`. */
export function packState(figure: Figure): number {
    return (figure.hasPower ? 1 : 0) + 2 * Math.ceil(figure.gems * GEM_STEPS) + packSickness(figure);
}
/**
 * @param slot First part in the pose texture
 * @param hasLine Is there a dark line around it?
 * @param isPiece Was it cut out of another model?
 * @returns Whether anything was different before
 */
export function writeFigure(values: Float32Array, at: number, figure: Figure, slot: number, hasLine: boolean, isPiece: boolean): boolean {
    signTurn(figure);
    const { place, turn } = figure;
    row[0] = place.x;
    row[1] = place.y;
    row[2] = place.z;
    row[3] = figure.scale;
    row[4] = turn.x;
    row[5] = turn.y;
    row[6] = turn.z;
    row[7] = turn.w;
    row[8] = figure.rust;
    row[9] = packSoot(figure);
    row[10] = figure.mud;
    row[11] = packShares(figure.snow, figure.ice);
    row[12] = figure.team;
    row[13] = hasLine ? figure.id : 0;
    row[14] = figure.flash;
    row[15] = isPiece ? packShares(figure.heat, figure.eaten) : figure.built;
    row[16] = figure.opacity;
    row[17] = packState(figure);
    row[18] = slot;
    row[19] = packShares(figure.wet, figure.dust);
    // One function call with four numbers after the other would put each of them on the heap, for thousands of figures in every frame.
    let hasChanged = false;
    for (let i = 0; i < FIGURE_FLOATS; i++) {
        if (values[at + i] !== row[i]) {
            values[at + i] = row[i];
            hasChanged = true;
        }
    }
    return hasChanged;
}
/** @returns Whether one of the four was different before */
export function put(values: Float32Array, at: number, a: number, b: number, c: number, d: number): boolean {
    // The array rounds, so compare what it holds.
    const x = Math.fround(a), y = Math.fround(b), z = Math.fround(c), w = Math.fround(d);
    if (values[at] === x && values[at + 1] === y && values[at + 2] === z && values[at + 3] === w) {
        return false;
    }
    values[at] = x;
    values[at + 1] = y;
    values[at + 2] = z;
    values[at + 3] = w;
    return true;
}
