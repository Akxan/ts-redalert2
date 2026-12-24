// Written by the sound packer, do not edit.
import type { Take } from "./recordings";
export const VERSION = "bebb3437";
export const LOOPS = {
    coilHum: ["iron/coilHum", 0.12, 12, -17.1],
    coilCharge: ["iron/coilCharge", 0.12, 10, -18.9],
    ironDrone: ["iron/ironDrone", 0.12, 14, -18.9],
} as const satisfies Record<string, Take>;
export const SINGLES = {
    ironRise: [["iron/ironRise", 0.02, 0.9982, -15], ["iron/ironRise", 1.1082, 0.9979, -16.5], ["iron/ironRise", 2.196, 0.9978, -15]],
    ironSlam: [["iron/ironSlam", 0.02, 3.796, -15.6], ["iron/ironSlam", 3.906, 3.8798, -16.3], ["iron/ironSlam", 7.8757, 3.9664, -14.6]],
    coilShot: [["iron/coilShot", 0.02, 4.1289, -14.8], ["iron/coilShot", 4.2389, 4.2705, -15.1]],
    coilArc: [["iron/coilArc", 0.02, 0.4233, -27.4], ["iron/coilArc", 0.5333, 0.4323, -29.5], ["iron/coilArc", 1.0556, 0.3925, -25], ["iron/coilArc", 1.5381, 0.372, -25.6], ["iron/coilArc", 2.0001, 0.4724, -27], ["iron/coilArc", 2.5624, 0.4463, -27.5], ["iron/coilArc", 3.0987, 0.402, -28.2]],
    ironRicochet: [["iron/ironRicochet", 0.02, 1.8133, -15.8], ["iron/ironRicochet", 1.9233, 1.7799, -16.3], ["iron/ironRicochet", 3.7932, 1.7886, -17.5], ["iron/ironRicochet", 5.6718, 1.6652, -14.7], ["iron/ironRicochet", 7.4271, 1.7659, -14.4], ["iron/ironRicochet", 9.283, 1.9602, -15.8], ["iron/ironRicochet", 11.3332, 1.7265, -15.9], ["iron/ironRicochet", 13.1498, 1.6737, -16.2], ["iron/ironRicochet", 14.9134, 1.9112, -16.8]],
    ironCrack: [["iron/ironCrack", 0.02, 2.0752, -14.9], ["iron/ironCrack", 2.1852, 2.233, -16.7], ["iron/ironCrack", 4.5082, 2.1603, -13.9], ["iron/ironCrack", 6.7585, 2.1843, -16.4], ["iron/ironCrack", 9.0328, 2.4134, -14.6]],
    ironFail: [["iron/ironFail", 0.02, 3.7312, -15.1], ["iron/ironFail", 3.8412, 3.7109, -16.3]],
    ironFreeze: [["iron/ironFreeze", 0.02, 1.3654, -17.6], ["iron/ironFreeze", 1.4754, 1.3642, -18.1], ["iron/ironFreeze", 2.9297, 1.3021, -17.1], ["iron/ironFreeze", 4.3218, 1.4645, -16.8], ["iron/ironFreeze", 5.8763, 1.3447, -18.6]],
    statueFall: [["iron/statueFall", 0.02, 1.9829, -16.3], ["iron/statueFall", 2.0929, 1.9091, -15.6], ["iron/statueFall", 4.092, 2.0402, -14.4], ["iron/statueFall", 6.2222, 1.998, -15.1], ["iron/statueFall", 8.3102, 1.9997, -16]],
    statueBreak: [["iron/statueBreak", 0.02, 1.392, -20.7], ["iron/statueBreak", 1.502, 1.5413, -21.1], ["iron/statueBreak", 3.1333, 1.3041, -20.2], ["iron/statueBreak", 4.5274, 1.5013, -18.9]],
} as const satisfies Record<string, readonly Take[]>;
