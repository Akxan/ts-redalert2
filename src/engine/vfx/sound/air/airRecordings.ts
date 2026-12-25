// Written by the sound packer, do not edit.
import type { Take } from "../recordings";
export const VERSION = "b25e7869";
export const LOOPS = {
    rushGrass: ["air/rushGrass", 0.12, 12.8, -25.5],
    rushWater: ["air/rushWater", 0.12, 13.3333, -26.2],
    rushGrit: ["air/rushGrit", 0.12, 12.5867, -30.1],
    rushSand: ["air/rushSand", 0.12, 13.0133, -28],
    rushTrees: ["air/rushTrees", 0.12, 13.2267, -28.9],
    breezeGrass: ["air/breezeGrass", 0.12, 23.04, -29.8],
    driftSand: ["air/driftSand", 0.12, 21.76, -31],
    woodRoar: ["air/woodRoar", 0.12, 20.2667, -24.5],
    rushRoof: ["air/rushRoof", 0.12, 11.7333, -25.3],
    rushSnow: ["air/rushSnow", 0.12, 12.2667, -27.1],
    wreckWhistle: ["air/wreckWhistle", 0.12, 18.6667, -30.8],
    fireDraft: ["air/fireDraft", 0.12, 15, -25.8],
} as const satisfies Record<string, Take>;
export const SINGLES = {
    blastWave: [["air/blastWave_0", 0.02, 3.8206, -12.5], ["air/blastWave_1", 0.02, 4.895, -13.4], ["air/blastWave_2", 0.02, 3.7304, -12.3], ["air/blastWave_3", 0.02, 4.9013, -13.4]],
    nukeWave: [["air/nukeWave_0", 0.02, 9.1856, -10.3], ["air/nukeWave_1", 0.02, 9.8265, -10.2]],
    nukePull: [["air/nukePull_0", 0.02, 6.0637, -14.8], ["air/nukePull_1", 0.02, 7.3042, -15]],
    echoStreet: [["air/echoStreet_0", 0.02, 1.0486, -17.4], ["air/echoStreet_1", 0.02, 0.8786, -16.8], ["air/echoStreet_2", 0.02, 1.248, -18], ["air/echoStreet_3", 0.02, 1.0704, -16.8], ["air/echoStreet_4", 0.02, 1.3551, -17.5]],
    echoHills: [["air/echoHills_0", 0.02, 3.4228, -19.1], ["air/echoHills_1", 0.02, 3.9207, -19.7], ["air/echoHills_2", 0.02, 3.1781, -19.5], ["air/echoHills_3", 0.02, 3.7909, -20.5], ["air/echoHills_4", 0.02, 4.3487, -19.8]],
    passRush: [["air/passRush_0", 0.02, 2.5313, -15.1], ["air/passRush_1", 0.02, 3.2748, -15.4], ["air/passRush_2", 0.02, 2.075, -14.6], ["air/passRush_3", 0.02, 3.1793, -15.2], ["air/passRush_4", 0.02, 2.527, -15.2]],
    exhaustHit: [["air/exhaustHit_0", 0.02, 2.0524, -15], ["air/exhaustHit_1", 0.02, 2.4437, -14.6], ["air/exhaustHit_2", 0.02, 1.8656, -14.8], ["air/exhaustHit_3", 0.02, 2.741, -15]],
    airPush: [["air/airPush", 0.02, 1.0539, -18.2], ["air/airPush", 1.1639, 1.4062, -18.4], ["air/airPush", 2.6601, 0.7564, -18.1], ["air/airPush", 3.5065, 1.441, -18.6], ["air/airPush", 5.0376, 1.3224, -18.3], ["air/airPush", 6.45, 1.4242, -18.6]],
    airPull: [["air/airPull", 0.02, 1.0125, -23.5], ["air/airPull", 1.1225, 1.2412, -23.3], ["air/airPull", 2.4537, 0.807, -22.4], ["air/airPull", 3.3507, 1.5495, -23.5], ["air/airPull", 4.9902, 1.1614, -23]],
    paneRattle: [["air/paneRattle", 0.02, 0.6945, -21.2], ["air/paneRattle", 0.8045, 1.099, -21.5], ["air/paneRattle", 1.9935, 0.4424, -21.1], ["air/paneRattle", 2.5259, 0.9186, -21.4], ["air/paneRattle", 3.5344, 0.9221, -21.7], ["air/paneRattle", 4.5465, 0.6921, -22]],
    sheetJolt: [["air/sheetJolt", 0.02, 1.1392, -18.8], ["air/sheetJolt", 1.2492, 1.3313, -18.9], ["air/sheetJolt", 2.6705, 0.9237, -19.3], ["air/sheetJolt", 3.6842, 1.0928, -18.7], ["air/sheetJolt", 4.867, 1.6324, -18.3]],
    crownBlast: [["air/crownBlast", 0.02, 2.2788, -21.4], ["air/crownBlast", 2.3888, 2.9221, -21.6], ["air/crownBlast", 5.4009, 1.9936, -21.6], ["air/crownBlast", 7.4844, 2.6344, -21.7], ["air/crownBlast", 10.2089, 3.0496, -20.8]],
    dustFall: [["air/dustFall", 0.02, 2.0613, -29.1], ["air/dustFall", 2.1713, 1.6493, -29], ["air/dustFall", 3.9107, 2.738, -29.6], ["air/dustFall", 6.7386, 1.9678, -28.5], ["air/dustFall", 8.7965, 2.3959, -29.6]],
    gritOnSheet: [["air/gritOnSheet", 0.02, 1.1682, -24.1], ["air/gritOnSheet", 1.2782, 1.5913, -24.5], ["air/gritOnSheet", 2.9595, 1.0003, -24.7], ["air/gritOnSheet", 4.0498, 1.3618, -24.4], ["air/gritOnSheet", 5.5016, 1.7638, -25.6]],
    wireHum: [["air/wireHum", 0.02, 2.5477, -26.1], ["air/wireHum", 2.6577, 2.9666, -26.6], ["air/wireHum", 5.7142, 2.1224, -26.5], ["air/wireHum", 7.9266, 2.7188, -26.2], ["air/wireHum", 10.7354, 3.0404, -26.4]],
    doorSlam: [["air/doorSlam", 0.02, 0.7897, -18.4], ["air/doorSlam", 0.8997, 0.7459, -18.4], ["air/doorSlam", 1.7356, 0.8652, -18.5], ["air/doorSlam", 2.6909, 0.7398, -19]],
    paperFlutter: [["air/paperFlutter", 0.02, 1.65, -26.6], ["air/paperFlutter", 1.76, 2.2007, -27.5], ["air/paperFlutter", 4.0507, 1.4103, -27.7], ["air/paperFlutter", 5.551, 2.5364, -27.6], ["air/paperFlutter", 8.1773, 1.9306, -26.5]],
    canRoll: [["air/canRoll", 0.02, 2.3345, -26.1], ["air/canRoll", 2.4445, 2.8582, -25.3], ["air/canRoll", 5.3927, 1.9729, -25.7], ["air/canRoll", 7.4556, 2.7933, -26.1]],
    rotorStops: [["air/rotorStops", 0.02, 5.629, -23.2], ["air/rotorStops", 5.739, 6.3651, -23.5], ["air/rotorStops", 12.1941, 5.405, -23.8], ["air/rotorStops", 17.6892, 5.8796, -23.4]],
    ropeSlap: [["air/ropeSlap", 0.02, 2.4026, -28.4], ["air/ropeSlap", 2.5126, 2.9545, -28.9], ["air/ropeSlap", 5.5571, 1.8746, -29.5], ["air/ropeSlap", 7.5218, 2.7073, -30], ["air/ropeSlap", 10.3191, 3.2774, -28.6]],
} as const satisfies Record<string, readonly Take[]>;
