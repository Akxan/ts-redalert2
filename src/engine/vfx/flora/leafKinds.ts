/** What a plant loses. The numbers go to the shader, see `LeafPicture`. */
export enum LeafShape {
    Leaf = 0,
    Petal = 1,
    Needles = 2,
    /** A blade of grass, green or withered. */
    Blade = 3,
    Twig = 4
}
export interface LeafMake {
    /** World units from end to end. */
    readonly size: readonly [number, number];
    /** World units per second at which it falls in still air. */
    readonly fall: number;
    /** Seconds in which the air takes it along. */
    readonly ease: number;
    /** It does not fall straight: speed to both sides in world units per second, and swings per second. */
    readonly swing: number;
    readonly rate: number;
    /** Wind right above the ground, world units per second, that picks it up again. */
    readonly hold: number;
    /** Radians per second that it tumbles in a strong wind. */
    readonly tumble: number;
}
export const LEAF_MAKES: Readonly<Record<LeafShape, LeafMake>> = {
    [LeafShape.Leaf]: { size: [5.5, 8.5], fall: 78, ease: 0.13, swing: 62, rate: 0.9, hold: 195, tumble: 9 },
    [LeafShape.Petal]: { size: [3.6, 5.2], fall: 48, ease: 0.1, swing: 44, rate: 1.2, hold: 145, tumble: 8 },
    [LeafShape.Needles]: { size: [4.5, 6.5], fall: 92, ease: 0.08, swing: 12, rate: 1.6, hold: 280, tumble: 12 },
    [LeafShape.Blade]: { size: [11, 19], fall: 84, ease: 0.11, swing: 34, rate: 1.4, hold: 225, tumble: 10 },
    [LeafShape.Twig]: { size: [17, 34], fall: 230, ease: 0.42, swing: 8, rate: 1.1, hold: 660, tumble: 7 },
};
/** Bits of `packLook`: the shape, whether it lies on the ground, six bits for each colour. */
const LYING = 8;
/** What the shader has to know of a piece, in one number that no graphics card rounds. @param color 0xRRGGBB */
export function packLook(shape: LeafShape, color: number): number {
    return ((color >> 18) & 63) * 65536 + ((color >> 10) & 63) * 1024 + ((color >> 2) & 63) * 16 + shape;
}
export const layDown = (look: number): number => (look & LYING ? look : look + LYING);
export const pickUp = (look: number): number => (look & LYING ? look - LYING : look);
/** Between two colours, 0xRRGGBB. */
export function mixColors(from: number, to: number, share: number): number {
    const mix = (shift: number) => Math.round(((from >> shift) & 255) * (1 - share) + ((to >> shift) & 255) * share) << shift;
    return mix(16) | mix(8) | mix(0);
}
