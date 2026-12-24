// Written by the sound packer, do not edit.
import type { Take } from "../recordings";
export const VERSION = "08987b7d";
export const LOOPS = {
    tracksGravel: ["ore/tracksGravel", 0.12, 8.96, -22.7],
    oreDig: ["ore/oreDig", 0.12, 8.7893, -22.4],
    orePour: ["ore/orePour", 0.12, 8.0213, -22.9],
    wheelsGravel: ["ore/wheelsGravel", 0.12, 8.5333, -24.3],
} as const satisfies Record<string, Take>;
export const SINGLES = {
    stepGravel: [["ore/stepGravel", 0.02, 0.6267, -20.8], ["ore/stepGravel", 0.7367, 0.7744, -21.2], ["ore/stepGravel", 1.6011, 0.7902, -21.1], ["ore/stepGravel", 2.4812, 0.8247, -21], ["ore/stepGravel", 3.3959, 0.7113, -20.7], ["ore/stepGravel", 4.1973, 0.8519, -20.7], ["ore/stepGravel", 5.1392, 0.9001, -21.1], ["ore/stepGravel", 6.1293, 0.8115, -21]],
    stoneCrunch: [["ore/stoneCrunch", 0.02, 0.7665, -23.2], ["ore/stoneCrunch", 0.8765, 0.7434, -23], ["ore/stoneCrunch", 1.7099, 0.7413, -23.1], ["ore/stoneCrunch", 2.5412, 0.5116, -23.1], ["ore/stoneCrunch", 3.1428, 0.7381, -23.4], ["ore/stoneCrunch", 3.971, 0.7731, -23.1], ["ore/stoneCrunch", 4.8341, 0.7466, -23.1], ["ore/stoneCrunch", 5.6706, 0.5353, -23.1]],
    gemClink: [["ore/gemClink", 0.02, 0.3233, -25.7], ["ore/gemClink", 0.4333, 0.3333, -25.6], ["ore/gemClink", 0.8566, 0.218, -27.3], ["ore/gemClink", 1.1646, 0.604, -25.6], ["ore/gemClink", 1.8585, 0.3366, -26.8], ["ore/gemClink", 2.2852, 0.3653, -26.3]],
    oreFall: [["ore/oreFall", 0.02, 1.3256, -20.5], ["ore/oreFall", 1.4356, 1.2513, -22.4], ["ore/oreFall", 2.7769, 1.7493, -22.7], ["ore/oreFall", 4.6162, 1.1322, -21.2], ["ore/oreFall", 5.8384, 1.4451, -21.1], ["ore/oreFall", 7.3735, 1.438, -20.9]],
    oreCrack: [["ore/oreCrack", 0.02, 1.7472, -29.7], ["ore/oreCrack", 1.8572, 1.7746, -31.2], ["ore/oreCrack", 3.7218, 1.7615, -29.9], ["ore/oreCrack", 5.5732, 1.7401, -30.6], ["ore/oreCrack", 7.4033, 1.7254, -30.5], ["ore/oreCrack", 9.2187, 1.7577, -30.2]],
} as const satisfies Record<string, readonly Take[]>;
