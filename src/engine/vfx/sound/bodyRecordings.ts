// Written by scripts/sound/bodySounds.py, do not edit.
import type { Take } from "./recordings";
export const VERSION = "96b7b926";
export const SINGLES = {
    bulletLight: [["body/bulletLight", 0.02, 0.2338, -20.0], ["body/bulletLight", 0.3438, 0.2128, -20.0], ["body/bulletLight", 0.6466, 0.2148, -20.0], ["body/bulletLight", 0.9514, 0.2151, -20.0], ["body/bulletLight", 1.2566, 0.2105, -20.0], ["body/bulletLight", 1.5571, 0.2095, -20.0]],
    bulletHard: [["body/bulletHard", 0.02, 0.3186, -20.0], ["body/bulletHard", 0.4286, 0.342, -20.0], ["body/bulletHard", 0.8606, 0.3193, -20.0], ["body/bulletHard", 1.2699, 0.3362, -20.0], ["body/bulletHard", 1.6961, 0.3444, -20.0], ["body/bulletHard", 2.1304, 0.3202, -20.0]],
    bulletPierce: [["body/bulletPierce", 0.02, 0.3518, -20.0], ["body/bulletPierce", 0.4618, 0.3907, -20.0], ["body/bulletPierce", 0.9424, 0.3878, -20.0], ["body/bulletPierce", 1.4202, 0.3676, -20.0]],
    bodyBlow: [["body/bodyBlow", 0.02, 0.4901, -20.0], ["body/bodyBlow", 0.6001, 0.4863, -20.0], ["body/bodyBlow", 1.1764, 0.4899, -20.0], ["body/bodyBlow", 1.7563, 0.4961, -20.0]],
    bodyTear: [["body/bodyTear", 0.02, 0.4276, -20.0], ["body/bodyTear", 0.5376, 0.363, -20.0], ["body/bodyTear", 0.9906, 0.3342, -20.0], ["body/bodyTear", 1.4148, 0.401, -20.0]],
    helmetRing: [["body/helmetRing", 0.02, 0.3397, -20.0], ["body/helmetRing", 0.4497, 0.3883, -20.0], ["body/helmetRing", 0.928, 0.3485, -20.0], ["body/helmetRing", 1.3665, 0.3358, -20.0], ["body/helmetRing", 1.7923, 0.3458, -20.0]],
    helmetDrop: [["body/helmetDrop", 0.02, 0.6156, -20.0], ["body/helmetDrop", 0.7256, 0.6685, -20.0], ["body/helmetDrop", 1.4842, 0.6453, -20.0], ["body/helmetDrop", 2.2195, 0.615, -20.0], ["body/helmetDrop", 2.9245, 0.682, -20.0]],
    hatDrop: [["body/hatDrop", 0.02, 0.2282, -20.0], ["body/hatDrop", 0.3382, 0.2292, -20.0], ["body/hatDrop", 0.6574, 0.2267, -20.0]],
    gearRattle: [["body/gearRattle", 0.02, 0.361, -20.0], ["body/gearRattle", 0.471, 0.4127, -20.0], ["body/gearRattle", 0.9737, 0.4052, -20.0], ["body/gearRattle", 1.4689, 0.3752, -20.0], ["body/gearRattle", 1.9341, 0.3741, -20.0], ["body/gearRattle", 2.3982, 0.3597, -20.0]],
    clothRustle: [["body/clothRustle", 0.02, 0.4161, -20.0], ["body/clothRustle", 0.5261, 0.3282, -20.0], ["body/clothRustle", 0.9443, 0.4233, -20.0], ["body/clothRustle", 1.4576, 0.3725, -20.0], ["body/clothRustle", 1.92, 0.3736, -20.0]],
    fallSoft: [["body/fallSoft", 0.02, 0.584, -20.0], ["body/fallSoft", 0.694, 0.5855, -20.0], ["body/fallSoft", 1.3695, 0.5379, -20.0], ["body/fallSoft", 1.9974, 0.5684, -20.0], ["body/fallSoft", 2.6558, 0.6006, -20.0], ["body/fallSoft", 3.3464, 0.551, -20.0]],
    fallHard: [["body/fallHard", 0.02, 0.5181, -20.0], ["body/fallHard", 0.6281, 0.5254, -20.0], ["body/fallHard", 1.2435, 0.4746, -20.0], ["body/fallHard", 1.8081, 0.4973, -20.0], ["body/fallHard", 2.3954, 0.4884, -20.0]],
    fallWet: [["body/fallWet", 0.02, 0.6122, -20.0], ["body/fallWet", 0.7222, 0.6205, -20.0], ["body/fallWet", 1.4327, 0.5845, -20.0], ["body/fallWet", 2.1072, 0.5668, -20.0]],
    breathOut: [["body/breathOut", 0.02, 0.2798, -20.0], ["body/breathOut", 0.3898, 0.3302, -20.0], ["body/breathOut", 0.81, 0.3499, -20.0], ["body/breathOut", 1.2498, 0.3015, -20.0], ["body/breathOut", 1.6413, 0.286, -20.0], ["body/breathOut", 2.0173, 0.3641, -20.0]],
    rifleDrop: [["body/rifleDrop", 0.02, 0.3046, -20.0], ["body/rifleDrop", 0.4146, 0.3616, -20.0], ["body/rifleDrop", 0.8662, 0.3165, -20.0], ["body/rifleDrop", 1.2727, 0.3728, -20.0], ["body/rifleDrop", 1.7355, 0.3306, -20.0]],
    patOut: [["body/patOut", 0.02, 0.6018, -20.0], ["body/patOut", 0.7118, 0.653, -20.0], ["body/patOut", 1.4548, 0.6253, -20.0], ["body/patOut", 2.1701, 0.665, -20.0]],
    whipCrack: [["body/whipCrack", 0.02, 0.1713, -22.8], ["body/whipCrack", 0.2813, 0.1711, -23.2], ["body/whipCrack", 0.5424, 0.1767, -23.3], ["body/whipCrack", 0.8091, 0.1783, -21.3], ["body/whipCrack", 1.0774, 0.1774, -22.2], ["body/whipCrack", 1.3449, 0.1849, -21.0]],
    arcSnap: [["body/arcSnap", 0.02, 0.4992, -20.0], ["body/arcSnap", 0.6092, 0.422, -20.0], ["body/arcSnap", 1.1212, 0.6156, -20.0], ["body/arcSnap", 1.8267, 0.5336, -20.0], ["body/arcSnap", 2.4503, 0.6276, -20.0]],
} as const satisfies Record<string, readonly Take[]>;
