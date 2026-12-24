// Written by the sound packer, do not edit.
import type { Take } from "../recordings";
export const VERSION = "5160358a";
export const LOOPS = {
} as const satisfies Record<string, Take>;
export const SINGLES = {
    rockCrack: [["rock/cracks", 0.02, 1.5383, -19.4], ["rock/cracks", 1.6483, 1.4844, -19.8], ["rock/cracks", 3.2227, 0.9637, -20.6], ["rock/cracksMore", 0.02, 1.7038, -20.4], ["rock/cracksMore", 1.8138, 0.9128, -20.9], ["rock/cracksMore", 2.8166, 1.082, -19.4], ["rock/cracksMore", 3.9886, 1.6612, -19.5], ["rock/cracksMore", 5.7398, 1.6832, -20.4]],
    rockTrickle: [["rock/cracks", 4.2764, 1.5392, -26.8], ["rock/cracks", 5.9056, 2.1551, -27.6], ["rock/cracks", 8.1508, 2.1121, -28.1], ["rock/cracksMore", 7.5131, 1.8355, -27.6], ["rock/cracksMore", 9.4385, 1.9581, -28.3], ["rock/cracksMore", 11.4866, 2.4458, -27.9], ["rock/cracksMore", 14.0224, 2.0155, -28.1], ["rock/cracksMore", 16.1279, 2.1965, -26.5]],
    rockSplit: [["rock/blocks", 0.02, 1.6214, -17.4], ["rock/blocks", 1.7314, 1.4426, -17.6], ["rock/blocks", 3.264, 1.3077, -17.3], ["rock/blocksMore", 0.02, 1.6728, -17.7], ["rock/blocksMore", 1.7828, 1.5567, -17.1], ["rock/blocksMore", 3.4294, 1.6849, -16.8]],
    blockLand: [["rock/blocks", 4.6617, 0.6773, -18.3], ["rock/blocks", 5.4291, 0.785, -17.8], ["rock/blocks", 6.3041, 0.8427, -18.1], ["rock/blocksMore", 5.2043, 0.7624, -18.1], ["rock/blocksMore", 6.0567, 0.7727, -18.4], ["rock/blocksMore", 6.9194, 0.8756, -17.5], ["rock/blocksMore", 7.885, 0.8358, -18.9], ["rock/blocksMore", 8.8108, 0.776, -17.9]],
    cliffFall: [["rock/cliffs", 0.02, 6.8821, -15], ["rock/cliffs", 6.9921, 6.6942, -14.9], ["rock/cliffs", 13.7763, 6.6654, -14.9], ["rock/cliffsMore", 0.02, 6.6764, -15.3], ["rock/cliffsMore", 6.7864, 6.6544, -14.8], ["rock/cliffsMore", 13.5308, 6.711, -15.1]],
    rubbleSlide: [["rock/cliffs", 20.5317, 3.4322, -17.1], ["rock/cliffs", 24.0539, 4.1861, -17.4], ["rock/cliffs", 28.33, 3.6286, -17.5], ["rock/cliffsMore", 20.3318, 4.027, -17.4], ["rock/cliffsMore", 24.4488, 3.8529, -17.8], ["rock/cliffsMore", 28.3917, 3.9954, -17.1]],
} as const satisfies Record<string, readonly Take[]>;
