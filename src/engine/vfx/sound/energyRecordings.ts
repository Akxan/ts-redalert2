// Written by the sound packer, do not edit.
import type { Take } from "./recordings";
export const VERSION = "6768cb57";
export const LOOPS = {
    chronoHum: ["energy/chronoHum", 0.12, 12.8, -15.3],
    riftField: ["energy/riftField", 0.12, 9.6, -16.3],
    timeRay: ["energy/timeRay", 0.12, 6.4, -15],
    stormCell: ["energy/stormCell", 0.12, 17.6, -16.5],
    stormBrew: ["energy/stormBrew", 0.12, 12, -16],
    weldArc: ["energy/weldArc", 0.12, 7.2, -16.6],
    mindHold: ["energy/mindHold", 0.12, 10.4, -17.8],
    gapDrone: ["energy/gapDrone", 0.12, 9.6, -17.7],
} as const satisfies Record<string, Take>;
export const SINGLES = {
    riftOpen: [["energy/riftOpen", 0.02, 2.8059, -16], ["energy/riftOpen", 2.9159, 2.8176, -17.1], ["energy/riftOpen", 5.8235, 2.8161, -16.2]],
    riftClap: [["energy/riftClap", 0.02, 3.5234, -15.1], ["energy/riftClap", 3.6334, 3.4763, -15.6], ["energy/riftClap", 7.1996, 3.9693, -13.7]],
    riftBurst: [["energy/riftBurst", 0.02, 3.2843, -16.5], ["energy/riftBurst", 3.3943, 3.2265, -14.5], ["energy/riftBurst", 6.7108, 3.2295, -15.5]],
    timeJump: [["energy/timeJump", 0.02, 1.6913, -13.2], ["energy/timeJump", 1.8013, 1.7176, -13.9], ["energy/timeJump", 3.6089, 1.71, -14.3], ["energy/timeJump", 5.4089, 1.6816, -13.2]],
    timeLand: [["energy/timeLand", 0.02, 1.4808, -13.4], ["energy/timeLand", 1.5908, 1.4455, -12.3], ["energy/timeLand", 3.1264, 1.4183, -14.4], ["energy/timeLand", 4.6346, 1.401, -15]],
    timeErase: [["energy/timeErase", 0.02, 1.4191, -14.2], ["energy/timeErase", 1.5291, 1.501, -13.6], ["energy/timeErase", 3.1201, 1.4342, -13.7]],
    cubeTick: [["energy/cubeTick", 0.02, 0.4475, -18.4], ["energy/cubeTick", 0.5575, 0.55, -19.1], ["energy/cubeTick", 1.1975, 0.4805, -17.7], ["energy/cubeTick", 1.768, 0.5149, -17.7], ["energy/cubeTick", 2.3729, 0.4633, -21.7], ["energy/cubeTick", 2.9262, 0.4242, -22.3], ["energy/cubeTick", 3.4404, 0.4361, -18.3], ["energy/cubeTick", 3.9665, 0.522, -20.3]],
    arcSnap: [["energy/arcSnap", 0.02, 0.923, -18.1], ["energy/arcSnap", 1.033, 0.8369, -19], ["energy/arcSnap", 1.9599, 0.8787, -18.3], ["energy/arcSnap", 2.9286, 0.6864, -21.1], ["energy/arcSnap", 3.705, 0.8376, -19.3], ["energy/arcSnap", 4.6325, 0.7729, -20.1], ["energy/arcSnap", 5.4954, 0.7653, -20.1], ["energy/arcSnap", 6.3507, 0.8837, -18.7]],
    skyCrack: [["energy/skyCrack", 0.02, 3.8583, -12.7], ["energy/skyCrack", 3.9683, 3.9199, -13.1], ["energy/skyCrack", 7.9782, 3.5867, -11.9], ["energy/skyCrack", 11.6549, 3.9274, -14.2], ["energy/skyCrack", 15.6724, 3.6777, -12.1]],
    machineFire: [["energy/machineFire", 0.02, 4.6414, -14.5], ["energy/machineFire", 4.7514, 4.8699, -14.1]],
    stormThrow: [["energy/stormThrow", 0.02, 6.879, -14.7], ["energy/stormThrow", 6.989, 6.8655, -15.4]],
    mirageShift: [["energy/mirageShift", 0.02, 0.9736, -18.3], ["energy/mirageShift", 1.0836, 0.9783, -17.9], ["energy/mirageShift", 2.1519, 0.9499, -19], ["energy/mirageShift", 3.1918, 0.9816, -17.4]],
    mindTake: [["energy/mindTake", 0.02, 2.4026, -16.2], ["energy/mindTake", 2.5126, 2.4044, -16.5], ["energy/mindTake", 5.007, 2.4765, -15.4]],
    mindBreak: [["energy/mindBreak", 0.02, 1.3524, -16.1], ["energy/mindBreak", 1.4624, 1.3224, -16], ["energy/mindBreak", 2.8749, 1.3015, -16.1]],
    sensePulse: [["energy/sensePulse", 0.02, 3.6046, -12.6], ["energy/sensePulse", 3.7146, 3.7018, -14], ["energy/sensePulse", 7.5064, 3.455, -14.5]],
    grind: [["energy/grind", 0.02, 1.1767, -17.8], ["energy/grind", 1.2867, 1.1136, -17.4], ["energy/grind", 2.4902, 1.0952, -18.2], ["energy/grind", 3.6755, 1.2684, -17.8], ["energy/grind", 5.0339, 1.0454, -18.4], ["energy/grind", 6.1693, 0.8793, -19.5]],
    steamBurst: [["energy/steamBurst", 0.02, 2.3534, -17], ["energy/steamBurst", 2.4634, 2.3777, -16], ["energy/steamBurst", 4.9311, 2.3373, -16.4]],
    chuteOpen: [["energy/chuteOpen", 0.02, 2.4407, -13.8], ["energy/chuteOpen", 2.5507, 2.817, -13.5], ["energy/chuteOpen", 5.4577, 2.6892, -12.3], ["energy/chuteOpen", 8.2369, 2.8013, -13.4]],
    chuteFall: [["energy/chuteFall", 0.02, 3.1758, -19.7], ["energy/chuteFall", 3.2858, 3.0495, -21], ["energy/chuteFall", 6.4254, 3.1454, -20.7], ["energy/chuteFall", 9.6608, 3.1295, -22.3]],
    tentacleSlap: [["energy/tentacleSlap", 0.02, 1.3481, -15.6], ["energy/tentacleSlap", 1.4581, 1.3495, -17.7], ["energy/tentacleSlap", 2.8976, 1.3698, -16.7], ["energy/tentacleSlap", 4.3574, 1.3632, -16.6], ["energy/tentacleSlap", 5.8107, 1.331, -17]],
} as const satisfies Record<string, readonly Take[]>;
