import type { SurfaceKind } from "./SurfaceKind";
export const BYTES_PER_PLACE = 4;
/** Longest streak below a ledge that a map can tell. */
export const LONGEST_RUN = 31;
/** What the shader has to know about a pixel of a picture or a voxel of a model. */
export interface PlaceWear {
    /** In which order the places grow old: 255 is the first, 0 never does */
    wear: number;
    /** 0 to 1, in which order they become white. Also set on empty pixels that a thick cover reaches. */
    snow: number;
    kind: SurfaceKind;
    /** Rows from the ledge above */
    run: number;
    /** 0 to 1, how much the place faces the sky */
    up: number;
    /** Rows down to the foot of the wall */
    foot: number;
}
export function writePlace(target: Uint8Array, offset: number, { wear, snow, kind, run, up, foot }: Readonly<PlaceWear>): void {
    target[offset] = wear;
    target[offset + 1] = Math.round(255 * snow);
    target[offset + 2] = kind * 32 + Math.min(LONGEST_RUN, run);
    target[offset + 3] = Math.round(up * 15) * 16 + Math.min(15, foot);
}
export function readPlace(source: Uint8Array, offset: number, target: PlaceWear): PlaceWear {
    const [kindAndRun, upAndFoot] = [source[offset + 2], source[offset + 3]];
    target.wear = source[offset];
    target.snow = source[offset + 1] / 255;
    target.kind = kindAndRun >> 5;
    target.run = kindAndRun & 31;
    target.up = (upAndFoot >> 4) / 15;
    target.foot = upAndFoot & 15;
    return target;
}
