import { Side, type Act } from "./Act";
import type { Key } from "./Key";
/** What people do who are hit in deep water: only what is above it shows. Seen as if hit on the left side. */
export const SWIMMING_ACTS = {
    /** Goes under with his arms up and comes back for air. */
    dunk: {
        name: "dunk", way: [[0, 0], [0.3, 18]],
        keys: [
            [0, null],
            [0.08, { hips: [-4, -12, 0], turn: [0, -14, 0], chest: [0, -12, 0], head: [0, -34, 0], left: [8, 46, 34], right: [8, 44, 34] }, "hit"],
            [0.28, { hips: [-2, -50, 0], turn: [0, 8, 0], chest: [0, 6, 0], head: [0, 10, 0], left: [4, 54, 22], right: [4, 54, 22] }],
            [0.62, { hips: [0, -54, 0], turn: [10, 10, 0], chest: [0, 10, 0], head: [0, 10, 0], left: [14, 48, 26], right: [-4, 52, 26] }],
            [0.82, { hips: [0, -6, 0], turn: [0, -10, 0], chest: [0, -10, 0], head: [0, -36, 0], left: [16, 26, 40], right: [16, 26, 40] }, "hit"],
            [1.0, { hips: [0, -20, 0], turn: [0, 6, 0], chest: [0, 10, 0], head: [0, 14, 0], left: [22, 20, 34], right: [20, 20, 34] }],
            [1.35, null],
        ],
    },
    /** Lies on his back and lets himself drift. */
    floatBack: {
        name: "floatBack", from: Side.Front, way: [[0, 0], [0.3, 30], [1.0, 48]],
        keys: [
            [0, null],
            [0.1, { hips: [-8, -14, 0], turn: [0, -26, 0], chest: [0, -16, 0], head: [0, -36, 0], left: [8, 44, 36], right: [10, 42, 36] }, "hit"],
            [0.38, { hips: [-10, -8, 0], turn: [0, -80, 0], chest: [0, 6, 0], head: [0, 4, 0], left: [-2, 26, 48], right: [0, 20, 48], legs: [[12, 14, 14, -40], [18, 12, 30, -40]] }],
            [1.05, { hips: [-10, -7, 0], turn: [4, -80, 4], chest: [0, 4, 0], head: [14, 2, 0], left: [0, 34, 46], right: [-2, 22, 48], legs: [[18, 14, 24, -40], [12, 12, 20, -40]] }],
            [1.55, null],
        ],
    },
    /** A shoulder is torn back, the water turns him round. */
    swimTwist: {
        name: "swimTwist", from: Side.Front, way: [[0, 0], [0.3, 22]], spin: [[0, 0], [0.12, 60], [0.5, 210], [1.05, 360]],
        keys: [
            [0, null],
            [0.07, { hips: [-4, -14, 0], turn: [0, -8, -8], chest: [50, -8, -8], head: [-24, -14, 0], left: [-14, 32, 36], right: [22, 28, 18] }, "hit"],
            [0.4, { hips: [0, -22, 0], turn: [0, 8, -10], chest: [20, 12, -8], head: [0, -10, 0], left: [0, 14, 30], right: [14, 26, 42] }],
            [0.9, { hips: [0, -20, 0], turn: [0, 8, 0], chest: [0, 14, 0], head: [0, 0, 0], left: [10, 18, 2], right: [18, 22, 40] }],
            [1.25, null],
        ],
    },
    /** A blast lifts him out of the water, he falls back into it. */
    swimThrow: {
        name: "swimThrow", from: Side.Front, way: [[0, 0], [0.12, 22], [0.5, 78]], rise: [[0, 0], [0.12, 34], [0.24, 46], [0.48, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [-4, 0, 0], turn: [0, -24, 12], chest: [0, 14, 0], head: [0, 10, 0], left: [26, 38, 28], right: [20, 42, 30], legs: [[34, 10, 30, -30], [16, 12, 50, -30]] }, "hit"],
            [0.3, { hips: [-6, 4, 0], turn: [0, -96, 24], chest: [0, 8, 0], head: [0, 0, 0], left: [6, 48, 34], right: [2, 40, 42], legs: [[50, 14, 60, -30], [28, 16, 30, -30]] }],
            [0.5, { hips: [-6, -34, 0], turn: [0, -110, 20], chest: [0, 14, 0], head: [0, 10, 0], left: [10, 44, 36], right: [6, 42, 40], legs: [[60, 14, 50, -30], [40, 16, 40, -30]] }, "fall"],
            [0.72, { hips: [0, -52, 0], turn: [0, -20, 0], chest: [0, 10, 0], head: [0, 10, 0], left: [10, 48, 28], right: [8, 48, 28] }],
            [0.96, { hips: [0, -8, 0], turn: [0, -8, 0], chest: [0, -8, 0], head: [0, -34, 0], left: [18, 24, 40], right: [18, 24, 40] }, "hit"],
            [1.4, null],
        ],
    },
    swimShake: {
        name: "swimShake", shakes: [9, 20],
        keys: [
            [0, null],
            [0.06, { hips: [0, -12, 0], turn: [0, -8, 0], chest: [0, -16, 0], head: [6, -34, 6], left: [16, 30, 26, -0.6, -1, 0.4], right: [16, 32, 26, -0.6, -1, 0.4] }, "hit"],
            [0.7, { hips: [0, -16, 0], turn: [0, -4, 0], chest: [0, -12, 0], head: [-8, -26, -6], left: [18, 24, 28, -0.6, -1, 0.4], right: [14, 34, 24, -0.6, -1, 0.4] }, "even"],
            [1.0, { hips: [0, -30, 0], turn: [0, 14, 0], chest: [0, 24, 0], head: [0, 30, 0], left: [20, 16, 24], right: [20, 14, 24] }],
            [1.5, null],
        ],
    },
    /** A hand on the wound, the other one keeps him above water. */
    swimHold: {
        name: "swimHold", way: [[0, 0], [0.25, 12]],
        keys: [
            [0, null],
            [0.1, { hips: [-4, -20, 0], turn: [0, 12, 0], chest: [0, 30, 0], head: [0, 18, 0], left: [20, 14, 8], right: [18, 14, 14] }, "hit"],
            [0.35, { hips: [-2, -23, 0], turn: [0, 10, 8], chest: [10, 22, 6], head: [6, -6, 0], left: [11, 8, -2], right: [24, 24, 30] }],
            [0.65, { hips: [-2, -19, 0], turn: [0, 8, 8], chest: [6, 18, 6], head: [0, -10, 0], left: [11, 8, -2], right: [6, 16, 42] }],
            [0.95, { hips: [-2, -23, 0], turn: [0, 10, 8], chest: [10, 22, 6], head: [6, -6, 0], left: [11, 8, -2], right: [26, 24, 26] }],
            [1.4, null],
        ],
    },
} satisfies Record<string, Act>;
/** People who hang on a rocket on their back: a blow swings them about below it. */
export const FLYING_ACTS = {
    flySway: {
        name: "flySway", from: Side.Front, way: [[0, 0], [0.15, 34], [0.4, 56], [0.8, 48]],
        keys: [
            [0, null],
            [0.1, { hips: [-6, 52, 0], turn: [0, -30, 0], chest: [0, 14, 0], head: [0, 18, 0], left: [30, 24, 20], right: [28, 20, 18], legs: [[44, 6, 24, -30], [34, 8, 32, -30]] }, "hit"],
            [0.4, { hips: [2, 50, 0], turn: [0, 24, 0], chest: [0, 6, 0], head: [0, -24, 0], left: [8, 28, 42], right: [10, 26, 40], legs: [[-26, 8, 40, -40], [-14, 8, 56, -40]] }],
            [0.75, { hips: [-2, 52, 0], turn: [0, -14, 0], chest: [0, 10, 0], head: [0, 0, 0], left: [18, 14, 30], right: [18, 8, 22], legs: [[24, 6, 26, -30], [12, 6, 36, -30]] }],
            [1.15, null],
        ],
    },
    /** One side of the thrust fails: he goes round and round. */
    flySpin: {
        name: "flySpin", from: Side.Front, way: [[0, 0], [0.3, 30]], spin: [[0, 0], [0.15, 120], [0.8, 600], [1.2, 720]], rise: [[0, 0], [0.5, -26], [1.3, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [-3, 52, 0], turn: [0, 0, -18], chest: [24, 0, -8], head: [-16, 0, 0], left: [-4, 34, 44], right: [8, 30, 42], legs: [[10, 16, 24, -30], [16, 18, 36, -30]] }, "hit"],
            [0.7, { hips: [0, 50, 0], turn: [0, 14, -22], chest: [10, 4, -6], head: [-10, 0, 8], left: [0, 32, 46], right: [2, 34, 44], legs: [[-4, 24, 30, -30], [14, 24, 40, -30]] }],
            [1.1, { hips: [0, 50, 0], turn: [0, 6, 4], chest: [0, 10, 0], head: [0, 0, 0], left: [18, 14, 30], right: [16, 8, 24], legs: [[10, 8, 30, -30], [4, 8, 40, -30]] }],
            [1.45, null],
        ],
    },
    /** Head over heels backwards. */
    flyTumble: {
        name: "flyTumble", from: Side.Front, way: [[0, 0], [0.15, 34], [0.8, 86]], rise: [[0, 0], [0.2, 18], [0.6, -14], [1.1, 0]],
        keys: [
            [0, null],
            [0.12, { hips: [-6, 52, 0], turn: [0, -50, 0], chest: [0, 12, 0], head: [0, 14, 0], left: [26, 34, 24], right: [22, 36, 26], legs: [[56, 8, 40, -30], [40, 10, 60, -30]] }, "hit"],
            [0.32, { hips: [-4, 54, 0], turn: [0, -160, 0], chest: [0, 20, 0], head: [0, 20, 0], left: [18, 40, 34], right: [14, 42, 34], legs: [[60, 14, 70, -30], [36, 16, 40, -30]] }, "even"],
            [0.52, { hips: [0, 50, 0], turn: [0, -270, 0], chest: [0, 14, 0], head: [0, 0, 0], left: [10, 40, 40], right: [10, 38, 40], legs: [[20, 14, 60, -30], [44, 14, 80, -30]] }, "even"],
            [0.74, { hips: [0, 48, 0], turn: [0, -350, 0], chest: [0, 14, 0], head: [0, -10, 0], left: [20, 16, 32], right: [18, 12, 26], legs: [[20, 8, 40, -30], [6, 8, 54, -30]] }],
            [1.2, null],
        ],
    },
    /** The rocket coughs and he falls a good piece before it catches again. */
    flyDrop: {
        name: "flyDrop", way: [[0, 0], [0.2, 16]], rise: [[0, 0], [0.12, 0], [0.55, -64], [0.75, -70], [1.35, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [-3, 52, 0], turn: [0, 10, 0], chest: [0, 24, 0], head: [0, 14, 0], left: [26, 16, 20], right: [24, 12, 18] }, "hit"],
            [0.32, { hips: [0, 54, 0], turn: [0, -6, 8], chest: [0, -6, 0], head: [0, 26, 0], left: [4, 50, 34], right: [6, 48, 34], legs: [[40, 8, 60, -20], [-10, 8, 30, -40]] }],
            [0.5, { hips: [0, 54, 0], turn: [0, -4, -8], chest: [0, -4, 0], head: [0, 26, 0], left: [8, 46, 38], right: [2, 50, 36], legs: [[-8, 8, 34, -40], [44, 8, 64, -20]] }],
            [0.8, { hips: [0, 46, 0], turn: [0, 10, 0], chest: [0, 20, 0], head: [0, 10, 0], left: [14, 2, 28], right: [16, 2, 24], legs: [[30, 8, 70, -20], [24, 8, 74, -20]] }],
            [1.4, null],
        ],
    },
    /** Rolled over sideways. */
    flyRoll: {
        name: "flyRoll", from: Side.Left, way: [[0, 0], [0.15, 26], [0.7, 74]],
        keys: [
            [0, null],
            [0.12, { hips: [0, 52, 0], turn: [0, 8, 50], chest: [0, 6, 12], head: [0, 0, 16], left: [6, 36, 40], right: [8, 20, 38], legs: [[10, 20, 30, -30], [16, 4, 40, -30]] }, "hit"],
            [0.3, { hips: [0, 50, 0], turn: [0, 8, 160], chest: [0, 10, 6], head: [0, 0, 6], left: [6, 38, 40], right: [8, 36, 40], legs: [[20, 18, 50, -30], [26, 18, 50, -30]] }, "even"],
            [0.5, { hips: [0, 50, 0], turn: [0, 8, 275], chest: [0, 10, 0], head: [0, 0, 0], left: [8, 34, 42], right: [8, 38, 40], legs: [[30, 16, 60, -30], [16, 18, 40, -30]] }, "even"],
            [0.7, { hips: [0, 50, 0], turn: [0, 8, 352], chest: [0, 12, 0], head: [0, 0, 0], left: [16, 16, 32], right: [16, 12, 26], legs: [[14, 8, 40, -30], [6, 8, 50, -30]] }],
            [1.1, null],
        ],
    },
    /** Hangs doubled up in his harness. */
    flyFold: {
        name: "flyFold", way: [[0, 0], [0.2, 26]], rise: [[0, 0], [0.4, -24], [1.3, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [-10, 52, 0], turn: [0, 16, 0], chest: [0, 44, 0], head: [0, 22, 0], left: [26, 10, 8], right: [24, 8, 8], legs: [[50, 6, 20, -30], [44, 6, 28, -30]] }, "hit"],
            [0.35, { hips: [-6, 50, 0], turn: [0, 16, 6], chest: [0, 48, 0], head: [0, 26, 0], left: [11, 3, 0], right: [13, 0, 2], legs: [[56, 6, 70, -30], [40, 6, 60, -30]] }],
            [0.9, { hips: [-6, 50, 0], turn: [0, 14, -6], chest: [0, 40, 0], head: [0, 14, 0], left: [11, 3, 0], right: [13, 0, 2], legs: [[40, 6, 60, -30], [54, 6, 76, -30]] }],
            [1.4, null],
        ],
    },
    flyShake: {
        name: "flyShake", shakes: [9, 21], rise: [[0, 0], [0.3, 12], [0.9, -30], [1.6, 0]],
        keys: [
            [0, null],
            [0.06, { hips: [0, 52, 0], turn: [0, -8, 0], chest: [0, -20, 0], head: [6, -36, 6], left: [14, 34, 30, -0.6, -1, 0.4], right: [14, 32, 30, -0.6, -1, 0.4], legs: [[-10, 8, 4, -50], [-6, 10, 8, -50]] }, "hit"],
            [0.7, { hips: [0, 52, 0], turn: [6, -4, 6], chest: [0, -16, 0], head: [-8, -30, -6], left: [16, 28, 32, -0.6, -1, 0.4], right: [12, 36, 28, -0.6, -1, 0.4], legs: [[-6, 12, 10, -50], [-12, 8, 4, -50]] }, "even"],
            [1.0, { hips: [0, 50, 0], turn: [0, 14, 0], chest: [0, 26, 0], head: [0, 34, 0], left: [6, -8, 18], right: [8, -8, 18], legs: [[10, 6, 30, -40], [4, 6, 24, -40]] }],
            [1.7, null],
        ],
    },
} satisfies Record<string, Act>;
/** Behind their sandbags they keep their place: only the trunk answers. */
export const DUG_ACTS = {
    bagDuck: {
        name: "bagDuck", noise: [0.03, "cloth"],
        keys: [
            [0, null],
            [0.1, { hips: [-3, 22, 0], turn: [0, 14, 0], chest: [0, 46, 0], head: [0, 24, 0], left: [3, 46, 7], right: [22, 8, 12] }, "hit"],
            [0.6, { hips: [-3, 21, 0], turn: [0, 14, 0], chest: [4, 46, 0], head: [8, 18, 0], left: [3, 46, 7], right: [22, 8, 12] }],
            [0.95, null],
        ],
    },
    /** Knocked off his gun, half on his back, he pulls himself up to it again. */
    bagBack: {
        name: "bagBack", from: Side.Front,
        keys: [
            [0, null],
            [0.08, { hips: [-8, 24, 0], turn: [0, -20, 0], chest: [0, -8, 0], head: [0, -28, 0], left: [18, 40, 32], right: [18, 36, 32] }, "hit"],
            [0.28, { hips: [-20, 13, 0], turn: [0, -48, 0], chest: [0, 6, 0], head: [0, 6, 0], leftAt: [-44, 4, -28], right: [16, 30, 36], legs: [[70, 10, 60, 0], [60, 14, 76, 0]] }],
            [0.75, { hips: [-18, 13, 0], turn: [0, -34, 0], chest: [0, 16, 0], head: [0, 14, 0], leftAt: [-42, 4, -28], right: [12, 14, 4], legs: [[74, 10, 70, 0], [64, 14, 84, 0]] }],
            [1.25, null],
        ],
    },
    bagTurn: {
        name: "bagTurn", from: Side.Front,
        keys: [
            [0, null],
            [0.07, { hips: [-3, 25, 0], turn: [14, -4, -8], chest: [52, -4, -12], head: [-30, -4, 8], left: [-20, 20, 32], right: [24, 18, 12] }, "hit"],
            [0.25, { hips: [-4, 23, 0], turn: [10, 0, -8], chest: [40, 10, -12], head: [-10, 10, 0], left: [-14, 0, 24], right: [22, 14, 14] }],
            [0.6, { hips: [-2, 24, 0], turn: [6, 4, -4], chest: [14, 18, -10], head: [10, 14, -8], left: [4, -8, 15], right: [11, 21, -12] }],
            [1.05, null],
        ],
    },
    /** Falls over his gun and pushes himself off again. */
    bagSlump: {
        name: "bagSlump",
        keys: [
            [0, null],
            [0.1, { hips: [-4, 25, 0], turn: [0, 16, 0], chest: [0, 38, 0], head: [0, 20, 0], left: [28, 12, 10], right: [26, 10, 10] }, "hit"],
            [0.32, { hips: [2, 24, 0], turn: [0, 26, 0], chest: [6, 52, 6], head: [16, 30, 6], left: [24, 0, 22], right: [22, -4, 20] }],
            [0.85, { hips: [2, 24, 0], turn: [0, 26, 0], chest: [6, 50, 6], head: [10, 26, 6], left: [24, 0, 22], right: [22, -4, 20] }],
            [1.3, null],
        ],
    },
    bagCover: {
        name: "bagCover", noise: [0.03, "cloth"],
        keys: [
            [0, null],
            [0.12, { hips: [-6, 17, 0], turn: [0, 20, 0], chest: [0, 50, 0], head: [0, 30, 0], left: [-1, 47, 8, 0.6, 0.2, 1], right: [-1, 47, 8, 0.6, 0.2, 1] }, "hit"],
            [0.9, { hips: [-6, 17, 0], turn: [2, 20, 0], chest: [-3, 48, 0], head: [6, 28, 0], left: [-1, 47, 8, 0.6, 0.2, 1], right: [-1, 47, 8, 0.6, 0.2, 1] }],
            [1.35, null],
        ],
    },
    bagShake: {
        name: "bagShake", shakes: [8, 22],
        keys: [
            [0, null],
            [0.05, { hips: [-2, 28, 0], turn: [0, -8, 0], chest: [0, -20, 0], head: [6, -36, 6], left: [18, 26, 26, -0.6, -1, 0.4], right: [16, 28, 26, -0.6, -1, 0.4] }, "hit"],
            [0.65, { hips: [-2, 27, 0], turn: [4, -6, 4], chest: [4, -16, -4], head: [-8, -30, -6], left: [16, 30, 24, -0.6, -1, 0.4], right: [18, 22, 28, -0.6, -1, 0.4] }, "even"],
            [0.95, { hips: [0, 24, 0], turn: [0, 20, 0], chest: [0, 44, 0], head: [0, 34, 0], left: [18, -4, 18], right: [18, -4, 18] }],
            [1.5, null],
        ],
    },
} satisfies Record<string, Act>;
const LOW: Key = { hips: [0, 19, 0], turn: [0, 6, 0], parts: { neck: [0, 30, 0], tail0: [0, -50, 0], tail1: [0, -40, 0] }, head: [0, -6, 0] };
/** Animals on four legs, with the measures of a dog. The hips are their hindquarters. */
export const BEAST_ACTS = {
    /** A leap to the side, the head down, the tail between the legs. */
    beastHop: {
        name: "beastHop", from: Side.Left, way: [[0, 0], [0.1, 14], [0.3, 34]], rise: [[0, 0], [0.12, 12], [0.26, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [0, 31, 0], turn: [-14, -4, 14], chest: [-16, 4, 6], head: [30, -10, 10], parts: { neck: [26, 16, 0], tail0: [0, -50, 0], tail1: [0, -40, 0], jaw: [0, 26, 0] } }, "hit"],
            [0.3, { hips: [0, 27, 0], turn: [-6, 0, 4], chest: [10, 8, 0], head: [20, 0, 10], parts: { neck: [24, 24, 0], tail0: [0, -56, 0], tail1: [0, -40, 0], jaw: [0, 4, 0] } }],
            [0.7, null],
        ],
    },
    /** The hindquarters give way, he drags them up again. */
    beastHind: {
        name: "beastHind", from: Side.Back, way: [[0, 0], [0.2, 14]],
        keys: [
            [0, null],
            [0.12, { hips: [0, 14, 0], turn: [4, -22, 10], chest: [0, 4, 0], head: [0, -20, 0], parts: { neck: [0, -20, 0], tail0: [0, 20, 0], jaw: [0, 24, 0] } }, "hit"],
            [0.4, { hips: [0, 13, 0], turn: [-4, -22, 14], chest: [16, 6, 0], head: [30, 4, 0], parts: { neck: [36, 10, 0], tail0: [0, 10, 0], jaw: [0, 8, 0] } }],
            [0.8, { hips: [0, 24, 0], turn: [0, -12, 4], chest: [4, 4, 0], head: [0, 0, 0], parts: { neck: [0, 6, 0], tail0: [0, -30, 0] } }],
            [1.15, null],
        ],
    },
    /** Falls on his breast. */
    beastFore: {
        name: "beastFore", from: Side.Front, way: [[0, 0], [0.2, 16]],
        keys: [
            [0, null],
            [0.13, { hips: [0, 35, 0], turn: [0, 26, -8], chest: [0, 8, 0], head: [0, -26, -10], parts: { neck: [0, -28, 0], tail0: [0, 40, 0], jaw: [0, 24, 0] } }, "hit"],
            [0.4, { hips: [0, 33, 0], turn: [0, 25, -10], chest: [0, 6, 0], head: [10, -6, -10], parts: { neck: [10, 4, 0], tail0: [0, 10, 0], jaw: [0, 4, 0] } }],
            [0.7, { hips: [0, 32, 0], turn: [0, 14, -4], chest: [0, 4, 0], head: [0, -10, 0], parts: { neck: [0, 10, 0], tail0: [0, -30, 0] } }],
            [1.05, null],
        ],
    },
    /** Over on his side, round on his back and up again. */
    beastRoll: {
        name: "beastRoll", from: Side.Left, way: [[0, 0], [0.12, 18], [0.55, 70], [0.75, 80]],
        keys: [
            [0, null],
            [0.12, { hips: [0, 20, 0], turn: [0, 0, 62], chest: [0, 6, 10], head: [0, 0, 14], parts: { neck: [0, 0, 16], jaw: [0, 26, 0], thighFL: [0, -20, 20], thighRL: [0, 20, 20], thighFR: [0, -30, 0], thighRR: [0, 30, 0], shinFL: [0, 40, 0], shinFR: [0, 50, 0], shinRL: [0, -40, 0], shinRR: [0, -50, 0] } }, "hit"],
            [0.32, { hips: [0, 14, 0], turn: [0, 0, 175], chest: [0, 10, 0], head: [0, -10, 0], parts: { neck: [0, 10, 0], jaw: [0, 10, 0], thighFL: [0, -40, 10], thighRL: [0, 30, 10], thighFR: [0, -20, -10], thighRR: [0, 40, -10], shinFL: [0, 90, 0], shinFR: [0, 70, 0], shinRL: [0, -80, 0], shinRR: [0, -60, 0] } }, "even"],
            [0.54, { hips: [0, 18, 0], turn: [0, 0, 285], chest: [0, 6, 0], head: [0, 0, 0], parts: { neck: [0, 0, 0], jaw: [0, 4, 0], thighFL: [0, -30, 0], thighRL: [0, 30, 0], thighFR: [0, -20, -10], thighRR: [0, 20, -10], shinFL: [0, 60, 0], shinFR: [0, 50, 0], shinRL: [0, -50, 0], shinRR: [0, -40, 0] } }, "even"],
            [0.78, { ...LOW, turn: [0, 4, 360] }],
            [1.15, null],
        ],
    },
    /** Whips round and snaps at the place that hurts. */
    beastSnap: {
        name: "beastSnap", from: Side.Left, way: [[0, 0], [0.15, 10]], spin: [[0, 0], [0.2, 40], [0.5, 60], [1.0, 0]],
        keys: [
            [0, null],
            [0.12, { hips: [0, 28, 0], turn: [0, 0, 8], chest: [36, 6, 0], head: [44, 6, 0], parts: { neck: [50, 14, 0], tail0: [-30, -20, 0], jaw: [0, 34, 0] } }, "hit"],
            [0.22, { hips: [0, 27, 0], turn: [0, 0, 10], chest: [42, 8, 0], head: [54, 14, 0], parts: { neck: [56, 20, 0], tail0: [-30, -20, 0], jaw: [0, 0, 0] } }],
            [0.34, { hips: [0, 28, 0], turn: [0, 0, 8], chest: [34, 4, 0], head: [40, 0, 0], parts: { neck: [46, 8, 0], tail0: [30, -20, 0], jaw: [0, 36, 0] } }],
            [0.44, { hips: [0, 27, 0], turn: [0, 0, 10], chest: [42, 8, 0], head: [54, 14, 0], parts: { neck: [56, 20, 0], tail0: [30, -20, 0], jaw: [0, 0, 0] } }],
            [0.7, { hips: [0, 27, 0], turn: [0, 2, 4], chest: [16, 6, 0], head: [16, 6, 0], parts: { neck: [20, 26, 0], tail0: [0, -50, 0], jaw: [0, 4, 0] } }],
            [1.05, null],
        ],
    },
    /** Thrown through the air by a blast. */
    beastTumble: {
        name: "beastTumble", from: Side.Left, way: [[0, 0], [0.12, 34], [0.55, 140], [0.8, 158]], rise: [[0, 0], [0.12, 32], [0.28, 46], [0.54, 0]], spin: [[0, 0], [0.55, 80], [1.0, 90], [1.9, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [0, 36, 0], turn: [0, -20, 50], chest: [0, -16, 10], head: [0, -20, 0], parts: { neck: [0, -20, 10], jaw: [0, 34, 0], tail0: [0, 40, 0], thighFL: [0, -40, 20], thighRL: [0, 40, 20], thighFR: [0, -30, -10], thighRR: [0, 30, -10], shinFL: [0, 20, 0], shinFR: [0, 30, 0], shinRL: [0, -20, 0], shinRR: [0, -30, 0] } }, "hit"],
            [0.34, { hips: [0, 34, 0], turn: [0, 20, 200], chest: [0, 14, 0], head: [0, 10, 0], parts: { neck: [0, 20, 0], jaw: [0, 20, 0], tail0: [0, 20, 0], thighFL: [0, -10, 20], thighRL: [0, 10, 20], thighFR: [0, -50, -10], thighRR: [0, 50, -10], shinFL: [0, 50, 0], shinFR: [0, 20, 0], shinRL: [0, -50, 0], shinRR: [0, -20, 0] } }, "even"],
            [0.56, { hips: [0, 9, 0], turn: [0, 0, 276], chest: [0, 4, 0], head: [0, 0, 0], parts: { neck: [0, 0, 0], jaw: [0, 10, 0], tail0: [0, -10, 0], thighFL: [0, -20, 0], thighRL: [0, 20, 0], thighFR: [0, -30, 0], thighRR: [0, 36, 0], shinFL: [0, 30, 0], shinFR: [0, 40, 0], shinRL: [0, -30, 0], shinRR: [0, -40, 0] } }, "fall"],
            [1.05, { hips: [0, 9, 0], turn: [0, 0, 278], chest: [0, 6, 0], head: [0, -14, 0], parts: { neck: [0, -20, 0], jaw: [0, 0, 0], tail0: [0, -10, 0], thighFL: [0, -30, 0], thighRL: [0, 30, 0], thighFR: [0, -20, 0], thighRR: [0, 26, 0], shinFL: [0, 40, 0], shinFR: [0, 30, 0], shinRL: [0, -40, 0], shinRR: [0, -30, 0] } }],
            [1.4, { ...LOW, turn: [0, 4, 360] }],
            [1.95, null],
        ],
    },
    beastShake: {
        name: "beastShake", shakes: [8, 21], rise: [[0, 0], [0.06, 8], [0.14, 0]],
        keys: [
            [0, null],
            [0.05, { hips: [0, 36, 0], turn: [0, -4, 0], chest: [0, -12, 0], head: [0, -30, 6], parts: { neck: [0, -34, 0], jaw: [0, 36, 0], tail0: [0, 60, 0], tail1: [0, 20, 0] } }, "hit"],
            [0.7, { hips: [0, 35, 0], turn: [0, -2, 0], chest: [0, -10, 0], head: [0, -26, -6], parts: { neck: [0, -30, 0], jaw: [0, 30, 0], tail0: [0, 54, 0], tail1: [0, 20, 0] } }, "even"],
            [1.0, { hips: [0, 14, 0], turn: [0, -4, 14], chest: [0, 14, 0], head: [0, 10, 0], parts: { neck: [0, 40, 0], jaw: [0, 10, 0], tail0: [0, -30, 0] } }, "fall"],
            [1.4, { ...LOW, hips: [0, 15, 0] }],
            [1.85, null],
        ],
    },
    /** Presses himself to the ground. */
    beastCower: {
        name: "beastCower",
        keys: [[0, null], [0.14, LOW, "hit"], [0.7, { ...LOW, head: [24, -10, 0] }], [1.1, null]],
    },
    /** Throws his head up. */
    beastYelp: {
        name: "beastYelp", from: Side.Front, way: [[0, 0], [0.15, 18]],
        keys: [
            [0, null],
            [0.08, { hips: [0, 28, 0], turn: [0, -12, 0], chest: [0, -14, 0], head: [0, -20, 10], parts: { neck: [0, -40, 0], jaw: [0, 36, 0], tail0: [0, -50, 0], tail1: [0, -40, 0] } }, "hit"],
            [0.3, { hips: [0, 27, 0], turn: [0, -6, 0], chest: [0, 0, 0], head: [-20, 6, 0], parts: { neck: [-16, 20, 0], jaw: [0, 12, 0], tail0: [0, -56, 0], tail1: [0, -40, 0] } }],
            [0.42, { hips: [0, 28, 0], turn: [0, -4, 0], chest: [0, 0, 0], head: [20, 6, 0], parts: { neck: [16, 16, 0], jaw: [0, 0, 0], tail0: [0, -56, 0], tail1: [0, -40, 0] } }],
            [0.8, null],
        ],
    },
} satisfies Record<string, Act>;
/** Dolphins and squids. Their arms and fins go on by themselves. */
export const SEA_ACTS = {
    seaDive: {
        name: "seaDive", isAdded: true, way: [[0, 0], [0.3, 30]],
        keys: [[0, null], [0.1, { move: [0, 6, 0], turn: [10, -20, 8] }, "hit"], [0.4, { move: [0, -46, 0], turn: [0, 34, 0] }], [0.9, { move: [0, -50, 0], turn: [0, 0, 0] }], [1.25, { move: [0, -6, 0], turn: [0, -24, 0] }], [1.6, null]],
    },
    seaRoll: {
        name: "seaRoll", isAdded: true, from: Side.Left, way: [[0, 0], [0.5, 60]],
        keys: [[0, null], [0.12, { move: [0, 6, 0], turn: [-10, 0, 70] }, "hit"], [0.34, { move: [0, 0, 0], turn: [-14, 0, 190] }, "even"], [0.56, { move: [0, -8, 0], turn: [-6, 0, 300] }, "even"], [0.8, { move: [0, -6, 0], turn: [0, 0, 360] }], [1.0, null]],
    },
    seaThrash: {
        name: "seaThrash", isAdded: true, spin: [[0, 0], [0.15, 40], [0.35, -30], [0.6, 26], [0.95, 0]],
        keys: [[0, null], [0.1, { move: [0, 8, 0], turn: [0, -16, 20] }, "hit"], [0.3, { move: [0, -4, 0], turn: [0, 14, -24] }], [0.52, { move: [0, 6, 0], turn: [0, -14, 20] }], [0.75, { move: [0, -6, 0], turn: [0, 10, -10] }], [1.05, null]],
    },
    seaThrow: {
        name: "seaThrow", isAdded: true, from: Side.Left, way: [[0, 0], [0.5, 90]], rise: [[0, 0], [0.12, 40], [0.26, 54], [0.52, 0]],
        keys: [[0, null], [0.12, { move: [0, 4, 0], turn: [0, -24, 60] }, "hit"], [0.36, { move: [0, 0, 0], turn: [20, 30, 170] }, "even"], [0.55, { move: [0, -34, 0], turn: [20, 40, 230] }, "fall"], [0.85, { move: [0, -44, 0], turn: [6, 10, 340] }], [1.2, { move: [0, -4, 0], turn: [0, -14, 360] }], [1.6, null]],
    },
    seaShake: {
        name: "seaShake", isAdded: true, shakes: [7, 20],
        keys: [[0, null], [0.06, { move: [0, 8, 0], turn: [0, -14, 10], head: [0, -14, 0] }, "hit"], [0.6, { move: [0, 4, 0], turn: [0, -10, -14], head: [0, -8, 0] }, "even"], [0.9, { move: [0, -20, 0], turn: [0, 16, 0] }], [1.4, null]],
    },
} satisfies Record<string, Act>;
/** Birds. */
export const BIRD_ACTS = {
    birdDrop: {
        name: "birdDrop", isAdded: true, rise: [[0, 0], [0.5, -52], [1.2, 0]], spin: [[0, 0], [0.6, 300], [1.0, 360]],
        keys: [[0, null], [0.1, { move: [0, 0, 0], turn: [0, 20, 50] }, "hit"], [0.5, { move: [0, 0, 0], turn: [0, 30, -40] }], [0.9, { move: [0, 0, 0], turn: [0, -20, 10] }], [1.3, null]],
    },
    birdTumble: {
        name: "birdTumble", isAdded: true, from: Side.Left, way: [[0, 0], [0.4, 50]], rise: [[0, 0], [0.3, -20], [0.9, 0]],
        keys: [[0, null], [0.12, { move: [0, 0, 0], turn: [0, 0, 100] }, "hit"], [0.3, { move: [0, 0, 0], turn: [0, 0, 230] }, "even"], [0.5, { move: [0, 0, 0], turn: [0, 0, 350] }, "even"], [0.9, null]],
    },
} satisfies Record<string, Act>;
