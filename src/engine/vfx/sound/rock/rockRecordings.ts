// Written by the sound packer, do not edit.
import type { Take } from "../recordings";
export const VERSION = "";
export const LOOPS = {
} as const satisfies Record<string, Take>;
export const SINGLES = {
    rockCrack: [["rock/cracks", 0.02, 1, -22]],
    rockSplit: [["rock/blocks", 0.02, 1, -18]],
    cliffFall: [["rock/cliffs", 0.02, 1, -15]],
    rubbleSlide: [["rock/cliffs", 0.02, 1, -18]],
    blockLand: [["rock/blocks", 0.02, 1, -20]],
    rockTrickle: [["rock/cracks", 0.02, 1, -29]],
} as const satisfies Record<string, readonly Take[]>;
