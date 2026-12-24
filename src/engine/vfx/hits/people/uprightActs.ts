import { Rest, Side, type Act } from "./Act";
import type { Key } from "./Key";
/** On his belly after a fall, not yet as a soldier lies who takes aim. */
export const FLAT: Key = {
    hips: [-12, 9.5, 0], turn: [0, 88, 0], chest: [0, -4, 0], head: [22, -14, 0], leftAt: [30, 3, -26], rightAt: [24, 3, 28], legs: [[-3, 12, 12, -50], [0, 10, 22, -50]],
};
/** On his back with his arms thrown out. */
export const SUPINE: Key = {
    hips: [-14, 9.5, 0], turn: [0, -88, 0], chest: [0, 3, 0], head: [12, 4, 0], leftAt: [-44, 4, -40], rightAt: [-24, 4, 44], legs: [[4, 14, 10, -30], [16, 12, 34, -20]],
};
export const SEATED: Key = {
    hips: [-14, 10, 0], turn: [0, -24, 0], chest: [0, 18, 0], head: [0, 14, 0], leftAt: [-42, 4, -26], rightAt: [-38, 4, 26], legs: [[76, 12, 34, 0], [70, 14, 52, 0]],
};
/** Down on his left knee. */
export const ON_KNEE: Key = {
    hips: [2, 25, -3], turn: [4, 12, -5], chest: [0, 20, 0], head: [0, 8, 0], left: [12, -6, 6], right: [18, 0, 12], feet: [[-22, 5, 8, -58], [15, 0, 11]],
};
/** On his right side. */
export const ASIDE: Key = {
    hips: [-4, 11, 6], turn: [0, 6, 88], chest: [0, 12, 2], head: [0, 8, -4], left: [20, 12, 10], right: [16, 40, 6], legs: [[26, 8, 40, -30], [44, 2, 60, -30]],
};
/** Whole acts for people who stand, as if they were hit from the front or on their left side. */
export const UPRIGHT_ACTS = {
    headSnap: {
        name: "headSnap", from: Side.Front, isStanding: true, way: [[0, 0], [0.25, 34], [0.5, 42]],
        keys: [
            [0, null],
            [0.06, { hips: [-3, 45, 0], turn: [0, -9, 0], chest: [0, -14, 0], head: [0, -46, 0], left: [14, 36, 32], right: [18, 6, 20] }, "hit"],
            [0.2, { hips: [-9, 42, 0], turn: [0, -12, 0], chest: [5, -4, 3], head: [12, -24, 8], left: [10, 32, 28], right: [14, 4, 22] }],
            [0.42, { hips: [-4, 39, 0], turn: [0, 7, 0], chest: [0, 20, 0], head: [0, 24, 0], left: [12, 39, 1], right: [12, -2, 16] }],
            [0.8, { hips: [-4, 40, 0], turn: [0, 5, 0], chest: [4, 16, 2], head: [12, 16, 5], left: [12, 39, 1], right: [12, -2, 16] }],
            [1.15, null],
        ],
    },
    helmetRing: {
        name: "helmetRing", from: Side.Left, isStanding: true, way: [[0, 0], [0.2, 16], [0.4, 20]],
        keys: [
            [0, null],
            [0.06, { hips: [0, 44, 3], turn: [0, 2, 6], chest: [6, 6, 16], head: [20, 6, 40], left: [4, 32, 30], right: [12, 6, 20] }, "hit"],
            [0.22, { hips: [0, 37, 0], turn: [0, 8, 2], chest: [0, 18, 4], head: [-18, 18, -10], left: [3, 45, 11], right: [3, 45, 11] }],
            [0.4, { hips: [0, 36, 0], turn: [0, 9, 0], chest: [6, 20, -4], head: [24, 16, 10], left: [3, 45, 11], right: [3, 45, 11] }],
            [0.58, { hips: [0, 36, 0], turn: [0, 9, 0], chest: [-6, 20, 4], head: [-22, 18, -8], left: [3, 45, 11], right: [3, 45, 11] }],
            [0.78, { hips: [0, 39, 0], turn: [0, 6, 0], chest: [2, 14, 0], head: [12, 10, 5], left: [4, 44, 11], right: [12, 4, 16] }],
            [1.1, null],
        ],
    },
    shoulderTorn: {
        name: "shoulderTorn", from: Side.Front, isStanding: true, way: [[0, 0], [0.2, 34], [0.42, 44]],
        keys: [
            [0, null],
            [0.07, { hips: [-4, 44, 2], turn: [20, -4, -4], chest: [52, -6, -12], head: [-34, -4, 8], left: [-20, 16, 30], right: [24, 18, 10] }, "hit"],
            [0.2, { hips: [-8, 42, 3], turn: [28, 0, -6], chest: [44, 4, -10], head: [-30, 6, 6], left: [-16, 0, 26], right: [22, 14, 12] }],
            [0.42, { hips: [-7, 40, 0], turn: [12, 6, -4], chest: [18, 18, -12], head: [12, 18, -12], left: [3, -9, 16], right: [11, 22, -12] }],
            [0.95, { hips: [-5, 41, 0], turn: [8, 4, -4], chest: [14, 14, -10], head: [6, 12, -8], left: [3, -9, 16], right: [11, 21, -12] }],
            [1.25, null],
        ],
    },
    armFlung: {
        name: "armFlung", isStanding: true, way: [[0, 0], [0.18, 16], [0.4, 18]],
        keys: [
            [0, null],
            [0.06, { hips: [-2, 45, 0], turn: [6, 0, 0], chest: [28, 0, -8], head: [24, -6, 0], left: [-4, 46, 34], right: [20, 12, 14] }, "hit"],
            [0.18, { hips: [-3, 43, 0], turn: [8, 2, 0], chest: [32, 6, -6], head: [20, 4, 0], left: [-22, 22, 28], right: [20, 10, 14] }],
            [0.36, { hips: [0, 41, 0], turn: [0, 7, 0], chest: [6, 20, -4], head: [14, 28, -4], left: [15, 7, 3], right: [16, 10, -3] }],
            [0.6, { hips: [0, 40, 0], turn: [0, 8, 0], chest: [2, 24, -2], head: [10, 24, -4], left: [13, 5, 3], right: [15, 8, -3] }],
            [0.85, { hips: [0, 42, 0], turn: [0, 5, 0], chest: [4, 14, -2], head: [6, 10, 0], left: [18, 2, 14], right: [16, 6, 10] }],
            [1.1, null],
        ],
    },
    chestBlow: {
        name: "chestBlow", from: Side.Front, isStanding: true, way: [[0, 0], [0.1, 16], [0.25, 46], [0.45, 62]],
        keys: [
            [0, null],
            [0.06, { hips: [-7, 43, 0], turn: [0, 6, 0], chest: [0, 24, 0], head: [0, 16, 0], left: [32, 22, 16], right: [29, 16, 14] }, "hit"],
            [0.2, { hips: [-13, 41, 0], turn: [0, -12, 0], chest: [0, 2, 0], head: [0, -16, 0], left: [18, 32, 30], right: [16, 16, 26] }],
            [0.42, { hips: [-6, 38, 0], turn: [0, 10, 0], chest: [0, 22, 0], head: [0, 12, 0], left: [11, 17, -2], right: [14, 0, 16] }],
            [0.85, { hips: [-5, 40, 0], turn: [0, 7, 0], chest: [3, 17, 2], head: [0, 8, 0], left: [11, 17, -2], right: [14, 0, 16] }],
            [1.2, null],
        ],
    },
    bellyFold: {
        name: "bellyFold", from: Side.Front, isStanding: true, way: [[0, 0], [0.15, 28], [0.4, 36]],
        keys: [
            [0, null],
            [0.08, { hips: [-13, 41, 0], turn: [0, 22, 0], chest: [0, 46, 0], head: [0, 22, 0], left: [26, 12, 8], right: [24, 8, 8] }, "hit"],
            [0.24, { hips: [-10, 33, 0], turn: [0, 26, 0], chest: [0, 52, 0], head: [0, 6, 0], left: [11, 3, 0], right: [13, 0, 2] }],
            [0.7, { hips: [-9, 31, 0], turn: [5, 24, 4], chest: [0, 48, 4], head: [0, 14, 0], left: [11, 3, 0], right: [13, 0, 2] }],
            [1.0, { hips: [-4, 40, 0], turn: [0, 10, 0], chest: [0, 24, 0], head: [0, 4, 0], left: [11, 3, 0], right: [15, 0, 8] }],
            [1.3, null],
        ],
    },
    hipTwist: {
        name: "hipTwist", from: Side.Front, isStanding: true, way: [[0, 0], [0.2, 26], [0.4, 32]],
        keys: [
            [0, null],
            [0.07, { hips: [-6, 42, 4], turn: [42, 6, 8], chest: [-28, 8, 0], head: [-14, 0, 0], left: [8, 26, 38], right: [14, 24, 32] }, "hit"],
            [0.22, { hips: [-6, 36, 6], turn: [36, 14, 12], chest: [-20, 22, 6], head: [-10, 10, 0], left: [-2, -5, 15], right: [16, 10, 22] }],
            [0.65, { hips: [-3, 38, 5], turn: [22, 12, 9], chest: [-10, 18, 4], head: [-8, 8, 0], left: [-1, -5, 15], right: [18, 4, 14] }],
            [1.05, null],
        ],
    },
    kneeDown: {
        name: "kneeDown", rest: Rest.Knees, way: [[0, 0], [0.25, 14]],
        keys: [
            [0, null],
            [0.08, { hips: [2, 41, -4], turn: [12, 10, -12], chest: [0, 8, 6], head: [0, 4, 4], left: [16, 20, 34], right: [10, 24, 34], feet: [[-10, 2, 8, -20], [8, 0, 10]] }, "hit"],
            [0.24, { hips: [4, 23, -4], turn: [8, 24, -9], chest: [0, 24, -4], head: [0, 0, 0], leftAt: [32, 3, -20], right: [16, 8, 20], feet: [[-22, 5, 8, -58], [15, 0, 11]] }, "fall"],
            [0.4, { ...ON_KNEE, hips: [2, 24, -3], chest: [0, 26, -3] }],
            [0.95, ON_KNEE],
        ],
    },
    legsSwept: {
        name: "legsSwept", from: Side.Front, rest: Rest.Belly, drops: [0.22], way: [[0, 0], [0.12, 12], [0.4, 18]],
        keys: [
            [0, null],
            [0.1, { hips: [-10, 41, 0], turn: [0, 30, 0], chest: [0, 14, 0], head: [0, -14, 0], left: [32, 20, 14], right: [30, 22, 14], legs: [[-40, 6, 24, -20], [-30, 8, 36, -20]] }, "hit"],
            [0.27, { hips: [-12, 25, 0], turn: [0, 62, 0], chest: [0, 4, 0], head: [0, -24, 0], leftAt: [34, 4, -16], rightAt: [36, 4, 16], legs: [[-24, 8, 40, -40], [-8, 8, 56, -40]] }, "fall"],
            [0.4, { ...FLAT, hips: [-12, 9.5, 0] }, "fall"],
            [0.5, { ...FLAT, hips: [-12, 12.5, 0], turn: [0, 84, 0], legs: [[-3, 12, 30, -50], [0, 10, 40, -50]] }],
            [0.62, FLAT, "fall"],
            [1.0, { ...FLAT, head: [10, -20, 0] }],
        ],
    },
    spinRound: {
        name: "spinRound", from: Side.Front, isStanding: true, way: [[0, 0], [0.5, 52], [0.7, 58]], spin: [[0, 0], [0.12, 100], [0.35, 280], [0.55, 360]],
        keys: [
            [0, null],
            [0.08, { hips: [-3, 42, 0], turn: [0, 4, -8], chest: [24, 4, -10], head: [-24, 0, 0], left: [-6, 30, 44], right: [10, 30, 42] }, "hit"],
            [0.3, { hips: [0, 37, 0], turn: [0, 10, -8], chest: [10, 14, -6], head: [-10, 4, 0], left: [0, 32, 46], right: [4, 28, 44] }],
            [0.55, { hips: [0, 28, 0], turn: [0, 18, 0], chest: [0, 26, 0], head: [0, 4, 0], left: [16, 2, 24], right: [18, 6, 20] }],
            [0.8, { hips: [0, 32, 0], turn: [0, 14, 0], chest: [0, 22, 0], head: [0, 0, 0], left: [14, 2, 18], right: [18, 4, 16] }],
            [1.1, null],
        ],
    },
    archBack: {
        name: "archBack", from: Side.Back, isStanding: true, way: [[0, 0], [0.2, 42], [0.45, 82], [0.6, 90]],
        keys: [
            [0, null],
            [0.07, { hips: [10, 45, 0], turn: [0, -6, 0], chest: [0, -32, 0], head: [0, -40, 0], left: [-12, 40, 36], right: [-10, 38, 34] }, "hit"],
            [0.22, { hips: [12, 42, 0], turn: [0, 8, 0], chest: [0, -12, 0], head: [0, -22, 0], left: [8, 40, 34], right: [10, 34, 32] }],
            [0.4, { hips: [8, 36, 0], turn: [0, 26, 0], chest: [0, 24, 0], head: [0, -6, 0], left: [28, 6, 18], right: [26, 4, 18] }],
            [0.65, { hips: [3, 40, 0], turn: [0, 12, 0], chest: [8, 10, 6], head: [8, 0, 0], left: [-11, 6, 6], right: [16, 0, 14] }],
            [1.0, { hips: [2, 42, 0], turn: [0, 8, 0], chest: [6, 8, 4], head: [6, 4, 0], left: [-11, 6, 6], right: [16, 0, 14] }],
            [1.3, null],
        ],
    },
    faceDown: {
        name: "faceDown", from: Side.Back, rest: Rest.Belly, drops: [0.2], way: [[0, 0], [0.12, 26], [0.4, 74], [0.6, 82]],
        keys: [
            [0, null],
            [0.08, { hips: [8, 44, 0], turn: [0, 0, 0], chest: [0, -30, 0], head: [0, -38, 0], left: [-10, 40, 36], right: [-8, 38, 34], legs: [[-24, 6, 20, -10], [6, 6, 20, 0]] }, "hit"],
            [0.27, { hips: [2, 28, 0], turn: [0, 56, 0], chest: [0, -8, 0], head: [0, -20, 0], left: [22, 42, 22], right: [16, 40, 26], legs: [[-20, 8, 30, -40], [-6, 8, 44, -40]] }, "fall"],
            [0.4, { ...FLAT, head: [30, 0, 0] }, "fall"],
            [0.5, { ...FLAT, hips: [-12, 12, 0], turn: [0, 92, 0], legs: [[-3, 12, 34, -50], [0, 10, 46, -50]] }],
            [0.64, FLAT, "fall"],
            [1.05, { ...FLAT, head: [10, -24, 0] }],
        ],
    },
    thrownBack: {
        name: "thrownBack", from: Side.Front, rest: Rest.Back, drops: [0.1], way: [[0, 0], [0.1, 26], [0.38, 100], [0.6, 114]], rise: [[0, 0], [0.18, 10], [0.36, 0]],
        keys: [
            [0, null],
            [0.07, { hips: [-8, 46, 0], turn: [0, -14, 0], chest: [0, 16, 0], head: [0, 18, 0], left: [32, 26, 14], right: [30, 24, 14], legs: [[26, 6, 18, -20], [10, 8, 24, -20]] }, "hit"],
            [0.22, { hips: [-14, 42, 0], turn: [0, -54, 0], chest: [0, 14, 0], head: [0, 16, 0], left: [26, 36, 24], right: [20, 40, 26], legs: [[60, 10, 28, -20], [44, 14, 46, -20]] }],
            [0.38, { ...SUPINE, head: [0, -12, 0], legs: [[44, 14, 30, -20], [30, 16, 56, -10]] }, "fall"],
            [0.48, { ...SUPINE, hips: [-14, 13, 0], legs: [[26, 14, 14, -20], [24, 12, 44, -20]] }],
            [0.6, SUPINE, "fall"],
            [1.0, { ...SUPINE, head: [-14, 10, 0], leftAt: [-22, 5, -40] }],
        ],
    },
    rollBack: {
        name: "rollBack", from: Side.Front, rest: Rest.Knees, noise: [0.3, "cloth"], way: [[0, 0], [0.24, 40], [0.5, 96], [0.75, 116]],
        keys: [
            [0, null],
            [0.08, { hips: [-8, 40, 0], turn: [0, -18, 0], chest: [0, 26, 0], head: [0, 18, 0], left: [30, 22, 14], right: [28, 20, 14], legs: [[30, 6, 30, 0], [16, 8, 36, 0]] }, "hit"],
            [0.26, { hips: [-2, 13, 0], turn: [0, -92, 0], chest: [0, 40, 0], head: [0, 40, 0], left: [18, 10, 16], right: [18, 8, 16], legs: [[96, 10, 84, 0], [84, 12, 96, 0]] }, "fall"],
            [0.42, { hips: [2, 32, 0], turn: [0, -178, 0], chest: [0, 44, 0], head: [0, 50, 0], left: [16, 22, 22], right: [16, 20, 22], legs: [[92, 10, 80, 0], [78, 12, 100, 0]] }, "even"],
            [0.58, { hips: [-10, 26, 0], turn: [0, 76, 0], chest: [0, 28, 0], head: [0, -10, 0], leftAt: [22, 3, -18], rightAt: [24, 3, 18], legs: [[60, 8, 118, -30], [50, 8, 126, -30]] }],
            [0.8, { ...ON_KNEE, hips: [2, 23, -3], turn: [4, 18, -5] }],
            [1.05, ON_KNEE],
        ],
    },
    sitDown: {
        name: "sitDown", from: Side.Front, rest: Rest.Seat, way: [[0, 0], [0.15, 22], [0.3, 32]],
        keys: [
            [0, null],
            [0.08, { hips: [-10, 41, 0], turn: [0, 6, 0], chest: [0, 28, 0], head: [0, 14, 0], left: [32, 16, 16], right: [28, 14, 16], legs: [[20, 6, 14, 0], [6, 8, 20, 0]] }, "hit"],
            [0.28, { ...SEATED, hips: [-14, 9, 0], legs: [[86, 12, 30, 0], [78, 14, 40, 0]] }, "fall"],
            [0.38, { ...SEATED, hips: [-14, 13, 0], chest: [0, 26, 0], head: [0, 22, 0] }],
            [0.5, SEATED, "fall"],
            [1.0, { ...SEATED, left: [11, 6, 0], leftAt: undefined, chest: [6, 24, 4], head: [0, 20, 0] }],
        ],
    },
    dropWeapon: {
        name: "dropWeapon", isStanding: true, way: [[0, 0], [0.2, 14]], drops: [0.07, 1.02],
        keys: [
            [0, null],
            [0.06, { hips: [-2, 45, 0], turn: [-6, 0, 0], chest: [-26, 0, 8], head: [-20, 0, 0], left: [18, 14, 16], right: [-4, 45, 36] }, "hit"],
            [0.2, { hips: [-2, 43, 0], turn: [-6, 2, 0], chest: [-22, 8, 6], head: [-14, 14, 0], left: [20, 12, 6], right: [4, 20, 32] }],
            [0.36, { hips: [0, 41, 0], turn: [0, 7, 0], chest: [-4, 22, 2], head: [-10, 28, 0], left: [16, 10, -3], right: [15, 7, 3] }],
            [0.66, { hips: [0, 40, 0], turn: [0, 8, 0], chest: [0, 24, 2], head: [-10, 22, 0], left: [16, 9, -3], right: [15, 6, 3] }],
            [1.0, { hips: [2, 26, 0], turn: [-14, 32, 0], chest: [-10, 44, 0], head: [0, -14, 0], left: [12, 0, 12], rightAt: [30, 5, 20] }],
            [1.4, null],
        ],
    },
    duck: {
        name: "duck", isStanding: true, noise: [0.04, "cloth"],
        keys: [
            [0, null],
            [0.13, { hips: [0, 27, 0], turn: [0, 20, 0], chest: [0, 36, 0], head: [0, 22, 0], left: [3, 46, 6], right: [18, 4, 10] }, "hit"],
            [0.5, { hips: [0, 28, 0], turn: [4, 18, 0], chest: [0, 34, 0], head: [18, 6, 0], left: [3, 46, 6], right: [18, 4, 10] }],
            [0.8, null],
        ],
    },
    /** Winces: a bullet has only grazed him. */
    wince: {
        name: "wince", isStanding: true, way: [[0, 0], [0.12, 8]],
        keys: [
            [0, null],
            [0.07, { hips: [-2, 40, 0], turn: [6, 6, 6], chest: [16, 16, 14], head: [14, 16, 20], left: [8, 14, 4], right: [18, 4, 14] }, "hit"],
            [0.22, { hips: [-1, 39, 0], turn: [4, 8, 4], chest: [10, 20, 8], head: [20, 14, 8], left: [10, 12, 4], right: [18, 4, 12] }],
            [0.5, null],
        ],
    },
    /** Struck from the side by something that sweeps him off his feet. */
    thrownAside: {
        name: "thrownAside", from: Side.Left, rest: Rest.Aside, drops: [0.1], way: [[0, 0], [0.1, 24], [0.38, 92], [0.6, 104]], rise: [[0, 0], [0.17, 9], [0.35, 0]],
        keys: [
            [0, null],
            [0.07, { hips: [0, 45, 8], turn: [0, 2, 16], chest: [0, 4, -18], head: [0, 0, -30], left: [6, 20, 26], right: [8, 26, 44], legs: [[8, -6, 20, -10], [12, 14, 26, -10]] }, "hit"],
            [0.22, { hips: [0, 38, 6], turn: [0, 6, 56], chest: [0, 6, 6], head: [0, 0, 16], left: [8, 42, 30], right: [14, 38, 28], legs: [[14, 26, 20, -20], [30, 8, 50, -20]] }],
            [0.38, ASIDE, "fall"],
            [0.48, { ...ASIDE, hips: [-4, 13, 6], legs: [[24, 18, 30, -30], [40, 4, 56, -30]] }],
            [0.6, ASIDE, "fall"],
            [1.0, { ...ASIDE, head: [10, 14, -8], left: [12, 6, 2] }],
        ],
    },
    /** Sick: he throws up. */
    retch: {
        name: "retch", isStanding: true,
        keys: [
            [0, null],
            [0.22, { hips: [-8, 36, 0], turn: [0, 24, 0], chest: [0, 36, 0], head: [0, 6, 0], left: [11, 5, 0], right: [15, -10, 10] }],
            [0.42, { hips: [-10, 33, 0], turn: [0, 28, 0], chest: [0, 50, 0], head: [0, 26, 0], left: [11, 5, 0], right: [15, -10, 10] }, "hit"],
            [0.7, { hips: [-8, 36, 0], turn: [0, 24, 0], chest: [0, 38, 0], head: [0, 4, 0], left: [11, 5, 0], right: [15, -10, 10] }],
            [0.88, { hips: [-10, 32, 0], turn: [0, 28, 0], chest: [0, 52, 0], head: [0, 28, 0], left: [11, 5, 0], right: [15, -10, 10] }, "hit"],
            [1.2, { hips: [-6, 38, 0], turn: [0, 16, 0], chest: [0, 28, 0], head: [0, 0, 0], left: [12, 37, 2], right: [16, -6, 12] }],
            [1.6, null],
        ],
    },
    /** In flames: he beats about and turns round himself. */
    burnFlail: {
        name: "burnFlail", isStanding: true, shakes: [3, 9], noise: [0.5, "pat"], way: [[0, 0], [0.4, 40], [0.9, 10], [1.4, 50], [1.8, 30]], spin: [[0, 0], [0.5, 170], [1.0, 60], [1.7, 360]],
        keys: [
            [0, null],
            [0.1, { hips: [-4, 41, 0], turn: [0, -6, 0], chest: [0, -10, 0], head: [0, -30, 0], left: [10, 48, 30], right: [14, 42, 34] }, "hit"],
            [0.35, { hips: [0, 38, 4], turn: [4, 10, 10], chest: [20, 10, 8], head: [10, -10, 10], left: [-6, 30, 46], right: [18, 50, 24] }],
            [0.6, { hips: [0, 40, -4], turn: [-4, 6, -10], chest: [-22, 4, -8], head: [-12, -20, -10], left: [20, 46, 26], right: [-4, 28, 46] }],
            [0.85, { hips: [2, 36, 4], turn: [4, 16, 10], chest: [18, 18, 6], head: [14, 0, 10], left: [6, 48, 32], right: [22, 24, 36] }],
            [1.15, { hips: [-2, 40, -4], turn: [-4, 0, -8], chest: [-18, -6, -8], head: [-10, -24, -8], left: [18, 30, 40], right: [8, 50, 28] }],
            [1.45, { hips: [2, 36, 2], turn: [0, 16, 6], chest: [10, 18, 4], head: [8, 6, 0], left: [-4, 34, 44], right: [16, 44, 32] }],
            [1.8, { hips: [2, 40, 0], turn: [0, 14, 0], chest: [0, 14, 0], head: [0, 0, 0], left: [20, 20, 28], right: [20, 24, 26] }],
        ],
    },
    /** Something heavy came down on him. */
    pressedDown: {
        name: "pressedDown", isStanding: true, noise: [0.04, "cloth"],
        keys: [
            [0, null],
            [0.07, { hips: [-2, 26, 0], turn: [0, 14, 0], chest: [0, 30, 4], head: [0, 34, 0], left: [6, 40, 20], right: [6, 38, 22] }, "hit"],
            [0.2, { hips: [-4, 18, 0], turn: [0, 22, 0], chest: [0, 42, 0], head: [0, 26, 0], left: [0, 47, 9], right: [0, 47, 9] }],
            [0.75, { hips: [-4, 19, 0], turn: [0, 22, 0], chest: [0, 40, 0], head: [6, 22, 0], left: [0, 47, 9], right: [0, 47, 9] }],
            [1.0, { hips: [0, 34, 0], turn: [0, 12, 0], chest: [6, 20, 0], head: [24, 12, 8], left: [14, 14, 20], right: [16, 4, 16] }],
            [1.12, { hips: [0, 40, 0], turn: [0, 8, 0], chest: [-6, 14, 0], head: [-24, 12, -8], left: [14, 4, 18], right: [16, 4, 16] }],
            [1.4, null],
        ],
    },
    /** Presses both hands to his ears and reels. */
    ears: {
        name: "ears", isStanding: true, way: [[0, 0], [0.2, 22], [0.7, 6], [1.2, 26], [1.5, 18]],
        keys: [
            [0, null],
            [0.1, { hips: [-6, 41, 0], turn: [0, -6, 0], chest: [0, 8, 6], head: [0, -14, 10], left: [1, 42, 12, -0.2, 0.1, 1], right: [1, 42, 12, -0.2, 0.1, 1] }, "hit"],
            [0.35, { hips: [-4, 36, 4], turn: [4, 20, 6], chest: [10, 32, 6], head: [14, 24, 8], left: [1, 42, 12, -0.2, 0.1, 1], right: [1, 42, 12, -0.2, 0.1, 1] }],
            [0.75, { hips: [-2, 35, -5], turn: [-6, 20, -8], chest: [-12, 34, -8], head: [-16, 20, -10], left: [1, 42, 12, -0.2, 0.1, 1], right: [1, 42, 12, -0.2, 0.1, 1] }],
            [1.15, { hips: [-3, 37, 4], turn: [4, 16, 6], chest: [8, 28, 6], head: [12, 18, 8], left: [1, 42, 12, -0.2, 0.1, 1], right: [1, 42, 12, -0.2, 0.1, 1] }],
            [1.6, null],
        ],
    },
    /** Blinded and deafened by a blast close by: he sways about, wipes his eyes, does not know where he is. */
    dazed: {
        name: "dazed", isStanding: true, way: [[0, 0], [0.35, 34], [0.9, 20], [1.5, 44], [2.1, 24]], spin: [[0, 0], [0.7, 34], [1.5, -30], [2.3, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [-8, 42, 0], turn: [0, -8, 0], chest: [0, -4, 0], head: [0, -26, 0], left: [22, 34, 14], right: [22, 28, 18] }, "hit"],
            [0.4, { hips: [-3, 39, 5], turn: [0, 8, 10], chest: [6, 10, 8], head: [10, 14, 14], left: [13, 40, -1], right: [8, 0, 26] }],
            [0.95, { hips: [2, 38, -6], turn: [0, 14, -12], chest: [-8, 14, -10], head: [-14, 18, -16], left: [13, 40, -1], right: [10, 6, 30] }],
            [1.5, { hips: [-4, 38, 6], turn: [0, 6, 12], chest: [8, 16, 10], head: [16, 10, 16], left: [16, 16, 32], right: [8, 2, 28] }],
            [2.0, { hips: [0, 41, -2], turn: [0, 8, -4], chest: [0, 12, -4], head: [-20, 10, -6], left: [13, 39, 0], right: [14, 2, 18] }],
            [2.4, null],
        ],
    },
    /** Current: stiff on his toes, all muscles pull at once, then his legs give way. */
    stiffened: {
        name: "stiffened", rest: Rest.Knees, shakes: [7, 23],
        keys: [
            [0, null],
            [0.05, { hips: [2, 49, 0], turn: [0, -4, 0], chest: [0, -20, 0], head: [6, -34, 6], left: [18, 24, 24, -0.6, -1, 0.4], right: [16, 26, 24, -0.6, -1, 0.4], feet: [[-4, 5, 10, -40], [6, 6, 10, -44]] }, "hit"],
            [0.4, { hips: [2, 49, 1], turn: [6, -6, 4], chest: [10, -22, 4], head: [-10, -36, -8], left: [17, 30, 22, -0.6, -1, 0.4], right: [17, 20, 24, -0.6, -1, 0.4], feet: [[-4, 5, 10, -40], [6, 6, 10, -44]] }, "even"],
            [0.75, { hips: [3, 48, -1], turn: [-6, -4, -4], chest: [-10, -18, -4], head: [8, -30, 8], left: [16, 22, 24, -0.6, -1, 0.4], right: [18, 28, 22, -0.6, -1, 0.4], feet: [[-4, 5, 10, -40], [6, 5, 10, -40]] }, "even"],
            [1.0, { hips: [0, 24, -2], turn: [0, 20, -4], chest: [0, 30, 0], head: [0, 30, 0], left: [8, -6, 16], right: [10, -6, 18], feet: [[-22, 5, 8, -58], [12, 0, 11]] }, "fall"],
            [1.5, { ...ON_KNEE, chest: [0, 30, 0], head: [6, 28, 6] }],
        ],
    },
    /** Current: it tears at him, once here and once there, until it lets go of him. */
    jerked: {
        name: "jerked", isStanding: true, shakes: [6, 19], drops: [0.2], way: [[0, 0], [0.2, 14], [0.45, 4], [0.7, 18]],
        keys: [
            [0, null],
            [0.05, { hips: [-3, 45, 2], turn: [14, -8, 6], chest: [20, -16, 10], head: [-20, -26, -12], left: [4, 44, 30], right: [22, 24, 24] }, "hit"],
            [0.19, { hips: [2, 38, -2], turn: [-14, 14, -6], chest: [-24, 20, -8], head: [24, 18, 12], left: [18, 6, 32], right: [8, 44, 22] }, "hit"],
            [0.33, { hips: [-3, 46, 0], turn: [8, -10, 5], chest: [12, -22, 8], head: [-12, -34, 6], left: [-8, 32, 38], right: [-4, 30, 38] }, "hit"],
            [0.47, { hips: [1, 36, 2], turn: [-6, 18, -4], chest: [-14, 26, -8], head: [16, 22, -10], left: [14, -4, 22], right: [18, 10, 14] }, "hit"],
            [0.6, { hips: [-2, 43, 0], turn: [6, -4, 4], chest: [10, -10, 6], head: [-8, -20, 0], left: [10, 28, 30], right: [14, 20, 28] }, "hit"],
            [0.85, { hips: [-2, 35, 0], turn: [0, 18, 0], chest: [4, 30, 4], head: [0, 26, 0], left: [12, -8, 14], right: [14, -8, 15] }],
            [1.45, null],
        ],
    },
    /** Current: it throws him to the ground, where it goes on shaking him. */
    convulse: {
        name: "convulse", from: Side.Left, rest: Rest.Aside, shakes: [8, 25], drops: [0.12], way: [[0, 0], [0.12, 10], [0.4, 46], [0.6, 50]], rise: [[0, 0], [0.12, 5], [0.24, 0]],
        keys: [
            [0, null],
            [0.06, { hips: [0, 48, 2], turn: [0, -6, 6], chest: [0, -24, 6], head: [0, -36, 0], left: [16, 26, 22, -0.6, -1, 0.4], right: [16, 26, 22, -0.6, -1, 0.4], legs: [[-4, 6, 4, -40], [2, 6, 4, -40]] }, "hit"],
            [0.18, { hips: [0, 42, 4], turn: [0, -4, 30], chest: [0, -22, 4], head: [0, -34, 6], left: [16, 26, 22, -0.6, -1, 0.4], right: [16, 26, 22, -0.6, -1, 0.4], legs: [[-6, 6, 4, -40], [0, 6, 4, -40]] }],
            [0.42, { ...ASIDE, turn: [0, -2, 88], chest: [0, -18, 2], head: [0, -26, -4], legs: [[-8, 6, 10, -50], [-2, 2, 16, -50]] }, "fall"],
            [0.62, { ...ASIDE, chest: [0, 22, 2], head: [0, 26, -4], legs: [[50, 8, 70, -30], [40, 2, 64, -30]] }, "hit"],
            [0.8, { ...ASIDE, turn: [0, -2, 88], chest: [0, -14, 2], head: [0, -22, -4], legs: [[0, 6, 20, -50], [16, 2, 36, -50]] }, "hit"],
            [1.0, { ...ASIDE, chest: [0, 20, 2], head: [0, 22, -4], legs: [[46, 8, 66, -30], [36, 2, 60, -30]] }, "hit"],
            [1.35, { ...ASIDE, head: [8, 16, -6] }],
        ],
    },
    /** Beats out the flames on his arm, his breast and his leg. */
    patOut: {
        name: "patOut", isStanding: true, noise: [0.3, "pat"], way: [[0, 0], [0.3, 20], [0.8, 4], [1.3, 24], [1.8, 10]],
        keys: [
            [0, null],
            [0.1, { hips: [-6, 40, 0], turn: [0, 0, 0], chest: [10, 10, 0], head: [16, 20, 0], left: [22, 16, 22], right: [16, 18, -4] }, "hit"],
            [0.24, { hips: [-5, 37, 3], turn: [4, 6, 4], chest: [14, 20, 0], head: [18, 28, -6], left: [20, 12, 18], right: [16, 4, -8] }],
            [0.36, { hips: [-5, 39, 2], turn: [0, 4, 4], chest: [8, 14, 0], head: [10, 26, 0], left: [20, 14, 18], right: [24, 22, 0] }],
            [0.5, { hips: [-3, 35, 0], turn: [0, 14, 0], chest: [0, 28, 0], head: [0, 28, 0], left: [13, 22, 2], right: [12, 12, 0] }],
            [0.62, { hips: [-3, 37, 0], turn: [0, 10, 0], chest: [4, 20, 0], head: [0, 26, 0], left: [24, 24, 6], right: [22, 18, 4] }],
            [0.75, { hips: [-3, 35, 0], turn: [0, 14, 0], chest: [-4, 28, 0], head: [0, 28, 0], left: [12, 14, 0], right: [13, 6, 3] }],
            [0.95, { hips: [-4, 32, 4], turn: [-4, 24, 8], chest: [-10, 42, 4], head: [-6, 10, 0], left: [18, -8, 10], right: [8, -14, 14] }],
            [1.08, { hips: [-4, 33, 4], turn: [-4, 22, 8], chest: [-10, 38, 4], head: [-6, 10, 0], left: [20, 4, 14], right: [18, 4, 18] }],
            [1.22, { hips: [-4, 32, 4], turn: [-4, 24, 8], chest: [-10, 42, 4], head: [-6, 12, 0], left: [14, -10, 8], right: [8, -14, 14] }],
            [1.5, { hips: [-2, 40, 0], turn: [0, 8, 0], chest: [6, 16, 0], head: [10, 16, 0], left: [16, 8, 16], right: [16, 4, 16] }],
            [1.85, null],
        ],
    },
    /** Throws himself down and rolls to and fro, until the flames have gone out under him. */
    rollOut: {
        name: "rollOut", rest: Rest.Belly, noise: [0.4, "cloth"], way: [[0, 0], [0.24, 10], [0.44, 24]],
        keys: [
            [0, null],
            [0.1, { hips: [-4, 40, 0], turn: [0, 4, 0], chest: [8, 16, 0], head: [12, 22, 0], left: [20, 18, 20], right: [16, 20, -2] }, "hit"],
            [0.27, { hips: [2, 26, 0], turn: [0, 42, 0], chest: [0, 22, 0], head: [0, -12, 0], left: [22, 24, 16], right: [22, 22, 16], legs: [[34, 8, 104, -30], [16, 8, 92, -30]] }],
            [0.44, { ...FLAT, hips: [-10, 10, 0], head: [0, 4, 0], leftAt: [18, 6, -12], rightAt: [18, 6, 12] }, "fall"],
            [0.6, { hips: [-10, 12, 14], turn: [0, 88, 0, -90], chest: [0, 10, 0], head: [0, 10, 0], left: [14, 24, 8], right: [16, 20, 8], legs: [[20, 4, 30, -30], [8, 4, 20, -30]] }],
            [0.78, { hips: [-10, 11.5, 30], turn: [0, 88, 0, -190], chest: [0, 10, 0], head: [0, 14, 0], left: [14, 20, 4], right: [16, 22, 4], legs: [[14, 4, 30, -30], [30, 4, 40, -30]] }, "even"],
            [0.98, { hips: [-10, 12, 13], turn: [0, 88, 0, -80], chest: [0, 6, 0], head: [0, 4, 0], left: [16, 24, 8], right: [14, 20, 8], legs: [[6, 4, 20, -30], [20, 4, 34, -30]] }],
            [1.2, { hips: [-10, 12, -13], turn: [0, 88, 0, 80], chest: [0, 6, 0], head: [0, 4, 0], left: [14, 20, 8], right: [16, 24, 8], legs: [[20, 4, 34, -30], [6, 4, 20, -30]] }, "even"],
            [1.38, { hips: [-10, 11.5, -27], turn: [0, 88, 0, 170], chest: [0, 10, 0], head: [0, 14, 0], left: [16, 22, 4], right: [14, 20, 4], legs: [[30, 4, 40, -30], [14, 4, 30, -30]] }],
            [1.58, { hips: [-10, 12, -13], turn: [0, 88, 0, 84], chest: [0, 10, 0], head: [0, 10, 0], left: [16, 24, 8], right: [14, 20, 8], legs: [[8, 4, 20, -30], [20, 4, 30, -30]] }],
            [1.8, { ...FLAT, hips: [-10, 9.5, 0] }],
        ],
    },
    /** Something has its teeth in his leg: he pulls and kicks. */
    bitten: {
        name: "bitten", isStanding: true, way: [[0, 0], [0.15, 18], [0.35, 8], [0.55, 24], [0.8, 14]],
        keys: [
            [0, null],
            [0.08, { hips: [-8, 38, -4], turn: [14, 16, -14], chest: [6, 26, 0], head: [10, 22, 0], left: [18, 2, 26], right: [6, 34, 38], legs: [[26, 10, 10, 10], [-4, 8, 26, 0]] }, "hit"],
            [0.24, { hips: [-10, 36, -2], turn: [-6, -14, -6], chest: [-10, 24, 4], head: [-8, 24, 0], left: [22, -4, 16], right: [-2, 30, 42], legs: [[52, 8, 24, 10], [-8, 8, 34, 0]] }],
            [0.4, { hips: [-8, 37, -4], turn: [16, 8, -12], chest: [10, 26, 0], head: [12, 22, 0], left: [16, 6, 30], right: [10, 26, 40], legs: [[22, 12, 14, 10], [-4, 8, 30, 0]] }],
            [0.58, { hips: [-11, 36, -2], turn: [-8, -16, -6], chest: [-12, 24, 4], head: [-8, 24, 0], left: [24, -2, 18], right: [0, 32, 40], legs: [[62, 8, 20, 10], [-10, 8, 36, 0]] }],
            [0.85, { hips: [-4, 36, 0], turn: [6, 16, 0], chest: [0, 36, 0], head: [0, 14, 0], left: [8, -13, 9], right: [16, 2, 16], legs: [[18, 8, 40, 0], [2, 8, 40, 0]] }],
            [1.25, null],
        ],
    },
    /** Makes room with two quick steps, an arm between himself and what comes. */
    stepAside: {
        name: "stepAside", from: Side.Left, isStanding: true, way: [[0, 0], [0.12, 10], [0.4, 52], [0.58, 58]], noise: [0.05, "cloth"],
        keys: [
            [0, null],
            [0.13, { hips: [0, 37, 4], turn: [6, 8, 10], chest: [8, 12, 8], head: [24, 4, -4], left: [14, 22, 16], right: [16, 5, 18] }, "hit"],
            [0.42, { hips: [0, 39, 1], turn: [8, 6, 3], chest: [10, 12, 4], head: [30, 4, 0], left: [15, 18, 12], right: [16, 5, 16] }],
            [0.9, null],
        ],
    },
    /** Saves himself with a leap to the side, rolls off and is on his knees again. */
    jumpAside: {
        name: "jumpAside", from: Side.Left, rest: Rest.Knees, noise: [0.06, "cloth"], way: [[0, 0], [0.12, 16], [0.36, 96], [0.7, 132]], rise: [[0, 0], [0.12, 4], [0.24, 14], [0.4, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [0, 30, 0], turn: [0, 14, 14], chest: [-10, 20, 6], head: [20, -4, 0], left: [8, 6, 26], right: [14, 20, 34], legs: [[26, 24, 60, 0], [30, 10, 76, 0]] }],
            [0.26, { hips: [0, 38, 6], turn: [0, 14, 74], chest: [0, 10, 4], head: [0, 0, -10], left: [10, 34, 20], right: [10, 46, 18], legs: [[10, 26, 14, -40], [22, -6, 60, -20]] }, "hit"],
            [0.42, { hips: [0, 13, 4], turn: [0, 30, 100], chest: [0, 30, 0], head: [0, 34, 0], left: [18, 14, 14], right: [18, 18, 14], legs: [[70, 6, 80, 0], [84, 6, 96, 0]] }, "fall"],
            [0.54, { hips: [0, 14, 4], turn: [0, 30, 200], chest: [0, 36, 0], head: [0, 34, 0], left: [18, 10, 14], right: [18, 10, 14], legs: [[90, 6, 100, 0], [84, 6, 106, 0]] }, "even"],
            [0.66, { hips: [0, 15, 2], turn: [0, 30, 300], chest: [0, 34, 0], head: [0, 20, 0], left: [20, 4, 16], right: [20, 6, 16], legs: [[90, 8, 110, 0], [60, 8, 100, 0]] }, "even"],
            [0.82, { ...ON_KNEE, hips: [2, 22, -3], turn: [4, 20, 0] }],
            [1.05, ON_KNEE],
        ],
    },
    /** Throws himself flat on the ground, away from what comes down there. */
    dive: {
        name: "dive", from: Side.Back, rest: Rest.Belly, noise: [0.06, "cloth"], way: [[0, 0], [0.12, 12], [0.42, 92], [0.6, 108]], rise: [[0, 0], [0.1, 2], [0.22, 12], [0.4, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [4, 32, 0], turn: [0, 24, 0], chest: [0, 26, 0], head: [0, -10, 0], left: [18, 2, 18], right: [18, 4, 18], legs: [[52, 6, 76, 0], [10, 6, 56, -20]] }],
            [0.26, { hips: [0, 36, 0], turn: [0, 70, 0], chest: [0, 0, 0], head: [0, -26, 0], left: [18, 50, 14], right: [18, 48, 16], legs: [[-8, 6, 10, -50], [4, 6, 30, -50]] }, "hit"],
            [0.42, { ...FLAT, head: [0, -20, 0], legs: [[-10, 12, 20, -50], [-4, 10, 34, -50]] }, "fall"],
            [0.56, { ...FLAT, leftAt: [18, 12, -8], rightAt: [18, 12, 8], head: [0, 10, 0] }],
            [1.15, { ...FLAT, leftAt: [18, 12, -8], rightAt: [18, 12, 8], head: [0, 14, 0] }],
        ],
    },
    /** Makes himself small, his arms over his head. */
    cower: {
        name: "cower", isStanding: true, noise: [0.05, "cloth"],
        keys: [
            [0, null],
            [0.16, { hips: [-4, 19, 0], turn: [0, 24, 0], chest: [0, 44, 0], head: [0, 30, 0], left: [-1, 47, 8, 0.6, 0.2, 1], right: [-1, 47, 8, 0.6, 0.2, 1] }, "hit"],
            [0.7, { hips: [-4, 18, 0], turn: [3, 26, 2], chest: [0, 46, 0], head: [0, 32, 0], left: [-1, 47, 8, 0.6, 0.2, 1], right: [-1, 47, 8, 0.6, 0.2, 1] }],
            [1.2, { hips: [-4, 20, 0], turn: [-3, 24, -2], chest: [0, 42, 0], head: [22, 12, 0], left: [-1, 47, 8, 0.6, 0.2, 1], right: [2, 44, 12, 0.6, 0.2, 1] }],
            [1.75, null],
        ],
    },
    /** Runs away from it with his arms over his head and crouches down there. */
    flee: {
        name: "flee", from: Side.Back, isStanding: true, turnsRound: true, noise: [0.05, "cloth"], way: [[0, 0], [0.16, 6], [0.95, 150], [1.12, 166]],
        keys: [
            [0, null],
            [0.13, { hips: [0, 34, 0], turn: [0, 20, 0], chest: [0, 28, 0], head: [0, 16, 0], left: [3, 45, 9], right: [3, 45, 9] }, "hit"],
            [0.4, { hips: [3, 42, 2], turn: [7, 17, 4], chest: [9, 20, 3], head: [-10, 10, 0], left: [3, 45, 9], right: [2, 46, 10] }],
            [0.68, { hips: [3, 41, -2], turn: [-7, 18, -4], chest: [-9, 22, -3], head: [12, 12, 0], left: [2, 46, 10], right: [3, 45, 9] }],
            [0.92, { hips: [2, 40, 1], turn: [5, 18, 3], chest: [6, 24, 2], head: [0, 14, 0], left: [3, 45, 9], right: [3, 45, 9] }],
            [1.2, { hips: [-4, 20, 0], turn: [0, 24, 0], chest: [0, 44, 0], head: [0, 30, 0], left: [-1, 47, 8, 0.6, 0.2, 1], right: [-1, 47, 8, 0.6, 0.2, 1] }, "hit"],
            [1.9, { hips: [-4, 19, 0], turn: [3, 25, 2], chest: [0, 44, 0], head: [20, 20, 0], left: [-1, 47, 8, 0.6, 0.2, 1], right: [2, 44, 12, 0.6, 0.2, 1] }],
            [2.4, null],
        ],
    },
    /** Out of breath, his hands on his knees. */
    winded: {
        name: "winded", isStanding: true,
        keys: [
            [0, null],
            [0.2, { hips: [-10, 38, 0], turn: [0, 22, 0], chest: [0, 40, 0], head: [0, -4, 0], left: [15, -13, 10], right: [16, -13, 10] }],
            [0.5, { hips: [-10, 39, 0], turn: [0, 20, 0], chest: [0, 31, 0], head: [0, -14, 0], left: [15, -13, 10], right: [16, -13, 10] }],
            [0.8, { hips: [-10, 37, 0], turn: [0, 23, 0], chest: [0, 42, 0], head: [0, 2, 0], left: [15, -13, 10], right: [16, -13, 10] }],
            [1.1, { hips: [-10, 39, 0], turn: [0, 20, 0], chest: [0, 32, 0], head: [0, -12, 0], left: [15, -13, 10], right: [16, -13, 10] }],
            [1.45, null],
        ],
    },
    /** Three hard coughs into his fist. */
    cough: {
        name: "cough", isStanding: true,
        keys: [
            [0, null],
            [0.16, { move: [-2, -3, 0], chest: [0, 20, 0], head: [0, 8, 0], left: [13, 27, 5] }],
            [0.24, { move: [-4, -8, 0], chest: [0, 37, 0], head: [0, 28, 0], left: [12, 25, 4] }, "hit"],
            [0.46, { move: [-3, -5, 0], chest: [0, 25, 0], head: [0, 14, 0], left: [13, 26, 5] }],
            [0.54, { move: [-5, -9, 0], chest: [4, 41, 0], head: [0, 32, 0], left: [12, 25, 4] }, "hit"],
            [0.82, { move: [-3, -5, 0], chest: [0, 26, 0], head: [0, 12, 0], left: [13, 26, 5] }],
            [0.9, { move: [-5, -10, 0], chest: [-4, 44, 0], head: [0, 34, 0], left: [12, 25, 4] }, "hit"],
            [1.25, { move: [-2, -5, 0], chest: [0, 26, 0], head: [0, 16, 0], left: [13, 18, 6] }],
            [1.6, null],
        ],
    },
    /** Lifted off his feet and turned over in the air by a blast that is close and strong. */
    blownUp: {
        name: "blownUp", from: Side.Front, rest: Rest.Belly, drops: [0.12], way: [[0, 0], [0.12, 34], [0.62, 168], [0.85, 186]], rise: [[0, 0], [0.12, 30], [0.32, 52], [0.6, 0]],
        spin: [[0, 0], [0.6, 40]],
        keys: [
            [0, null],
            [0.08, { hips: [-6, 48, 0], turn: [0, -24, 10], chest: [0, 22, 0], head: [0, 20, 0], left: [30, 30, 22], right: [26, 34, 26], legs: [[36, 10, 26, -20], [20, 14, 34, -20]] }, "hit"],
            [0.24, { hips: [-4, 46, 0], turn: [0, -104, 20], chest: [0, 10, 0], head: [0, 10, 0], left: [10, 48, 34], right: [6, 40, 42], legs: [[50, 16, 50, -20], [24, 24, 74, -20]] }, "even"],
            [0.42, { hips: [0, 40, 0], turn: [0, -196, 10], chest: [0, 20, 0], head: [0, 6, 0], left: [18, 40, 36], right: [14, 46, 30], legs: [[30, 20, 60, -20], [44, 14, 40, -20]] }, "even"],
            [0.6, { ...FLAT, turn: [0, 88, 0], legs: [[10, 14, 40, -30], [-4, 16, 60, -30]] }, "fall"],
            [0.72, { ...FLAT, hips: [-12, 13, 0], legs: [[-3, 14, 20, -50], [0, 10, 36, -50]] }],
            [0.86, FLAT, "fall"],
            [1.35, { ...FLAT, head: [-10, -10, 0] }],
        ],
    },
} satisfies Record<string, Act>;
