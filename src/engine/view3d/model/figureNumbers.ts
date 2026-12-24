import { signTurn } from './afloat';
import type { Figure } from './Figure';
import { packSickness } from './sicknessShader';
/** Numbers of a figure for the vertex shader: `aPlace`, `aTurn`, `aWear`, `aLook` and `aMore`, see `MODEL_VERTEX_SHADER`. */
export const FIGURE_FLOATS = 20;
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
    let hasChanged = put(values, at, place.x, place.y, place.z, figure.scale);
    hasChanged = put(values, at + 4, turn.x, turn.y, turn.z, turn.w) || hasChanged;
    hasChanged = put(values, at + 8, figure.rust, packSoot(figure), figure.mud, packShares(figure.snow, figure.ice)) || hasChanged;
    hasChanged = put(values, at + 12, figure.team, hasLine ? figure.id : 0, figure.flash, isPiece ? packShares(figure.heat, figure.eaten) : figure.built) || hasChanged;
    return put(values, at + 16, figure.opacity, packState(figure), slot, packShares(figure.wet, figure.dust)) || hasChanged;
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
