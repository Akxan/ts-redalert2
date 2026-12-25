import { Side, type Act } from "./Act";
/** What people do who are hit while they run: the match moves them on, so that they do it on their way. Seen as if hit on the left side. */
export const WALKING_ACTS = {
    /** A shoulder is thrown back, he runs on with a hanging arm. */
    walkTwist: {
        name: "walkTwist", from: Side.Front, isAdded: true,
        keys: [
            [0, null],
            [0.07, { hips: [-4, 47, 2], turn: [16, 0, -6], chest: [44, -6, -12], head: [-26, -4, 6], left: [-22, 16, 30], right: [24, 20, 12] }, "hit"],
            [0.22, { hips: [-3, 45, 2], turn: [14, 4, -6], chest: [34, 6, -12], head: [-20, 8, 0], left: [-16, -4, 24], right: [20, 12, 14] }],
            [0.55, { hips: [0, 45, 0], turn: [4, 8, -4], chest: [10, 14, -10], head: [6, 10, -8], left: [2, -10, 15], right: [11, 21, -12] }],
            [1.0, null],
        ],
    },
    /** Doubled up over his belly, but he keeps going. */
    walkFold: {
        name: "walkFold", isAdded: true,
        keys: [
            [0, null],
            [0.09, { hips: [-6, 43, 0], turn: [0, 16, 0], chest: [0, 38, 0], head: [0, 18, 0], left: [26, 10, 8], right: [24, 6, 8] }, "hit"],
            [0.28, { hips: [-2, 37, 0], turn: [0, 18, 4], chest: [6, 42, 6], head: [0, -8, 0], left: [11, 3, 0], right: [13, 0, 3] }],
            [0.8, { hips: [0, 42, 0], turn: [0, 12, -4], chest: [-4, 28, -5], head: [0, -8, 0], left: [11, 3, 0], right: [14, 0, 5] }],
            [1.15, null],
        ],
    },
    /** Catches his foot, a hand touches the ground, he gets his feet under him again. */
    walkTrip: {
        name: "walkTrip", isAdded: true,
        keys: [
            [0, null],
            [0.12, { hips: [6, 40, 0], turn: [0, 34, 0], chest: [0, 26, 0], head: [0, -34, 0], left: [34, 20, 18], right: [30, 26, 22] }, "hit"],
            [0.3, { hips: [6, 29, 0], turn: [0, 42, 0], chest: [6, 34, 0], head: [0, -44, 0], left: [28, 4, 16], right: [16, 26, 38] }, "fall"],
            [0.52, { hips: [6, 36, 0], turn: [0, 30, 0], chest: [-6, 26, 0], head: [0, -30, 0], left: [-6, 30, 40], right: [26, 12, 22] }],
            [0.72, { hips: [2, 44, 0], turn: [0, 12, 0], chest: [0, 10, 0], head: [0, -10, 0], left: [18, 20, 34], right: [16, 8, 24] }],
            [0.95, null],
        ],
    },
    /** Falls over his shoulder, rolls and is running again. */
    walkRoll: {
        name: "walkRoll", way: [[0, 0]], noise: [0.12, "cloth"],
        keys: [
            [0, null],
            [0.1, { hips: [2, 34, 0], turn: [0, 48, 0], chest: [0, 30, 0], head: [0, 20, 0], left: [30, 4, 12], right: [28, 2, 14], legs: [[-10, 6, 30, -30], [30, 6, 60, -10]] }, "hit"],
            [0.24, { hips: [0, 30, 0], turn: [14, 128, 0], chest: [0, 44, 0], head: [0, 50, 0], left: [16, 12, 14], right: [16, 10, 14], legs: [[60, 6, 70, -10], [50, 6, 90, -10]] }, "fall"],
            [0.38, { hips: [0, 14, 0], turn: [10, 238, 0], chest: [0, 40, 0], head: [0, 40, 0], left: [18, 8, 14], right: [18, 8, 14], legs: [[92, 6, 100, 0], [84, 6, 112, 0]] }, "even"],
            [0.52, { hips: [-4, 19, 0], turn: [0, 338, 0], chest: [0, 38, 0], head: [0, 10, 0], left: [28, 6, 14], right: [26, 8, 14], legs: [[88, 6, 108, 0], [58, 6, 104, -20]] }, "even"],
            [0.7, { hips: [0, 36, 0], turn: [0, 382, 0], chest: [0, 20, 0], head: [0, -14, 0], left: [18, 8, 20], right: [18, 6, 18], legs: [[50, 5, 60, 0], [-10, 5, 50, -20]] }],
            [0.9, null],
        ],
    },
    /** One leg gives way, he goes down on the knee and pushes himself up again. */
    walkKnee: {
        name: "walkKnee",
        keys: [
            [0, null],
            [0.12, { hips: [2, 36, -4], turn: [8, 18, -14], chest: [0, 14, 6], head: [0, -6, 6], left: [18, 20, 34], right: [8, 26, 36], legs: [[-6, 6, 60, -30], [52, 6, 56, 0]] }, "hit"],
            [0.28, { hips: [2, 24, -4], turn: [4, 22, -8], chest: [0, 26, 0], head: [0, -10, 0], leftAt: [30, 3, -20], right: [14, 10, 26], legs: [[-4, 6, 88, -50], [92, 6, 88, 0]] }, "fall"],
            [0.46, { hips: [4, 27, -2], turn: [0, 24, -4], chest: [0, 26, 0], head: [0, -14, 0], left: [22, -4, 16], right: [16, 8, 20], legs: [[14, 6, 98, -40], [70, 6, 84, 0]] }],
            [0.64, { hips: [4, 38, 0], turn: [0, 18, 0], chest: [0, 14, 0], head: [0, -10, 0], left: [6, -8, 12], right: [18, 6, 18], legs: [[52, 5, 66, 0], [4, 5, 40, -10]] }],
            [0.85, null],
        ],
    },
    /** Spun right round by the blow, his feet go on. */
    walkSpin: {
        name: "walkSpin", from: Side.Front, isAdded: true, spin: [[0, 0], [0.12, 120], [0.32, 290], [0.5, 360]],
        keys: [
            [0, null],
            [0.08, { hips: [-3, 46, 0], turn: [0, 0, -10], chest: [18, 4, -10], head: [-22, 0, 0], left: [-6, 32, 44], right: [8, 32, 42] }, "hit"],
            [0.32, { hips: [0, 42, 0], turn: [0, 6, -10], chest: [6, 10, -6], head: [0, 0, 0], left: [2, 32, 46], right: [2, 30, 44] }],
            [0.55, { hips: [0, 40, 0], turn: [0, 14, 0], chest: [0, 18, 0], head: [0, -6, 0], left: [18, 6, 26], right: [18, 10, 24] }],
            [0.8, null],
        ],
    },
    /** Hops on one leg and holds the other one. */
    walkHop: {
        name: "walkHop", rise: [[0, 0], [0.12, 0], [0.24, 13], [0.38, 0], [0.5, 12], [0.64, 0], [0.76, 9], [0.88, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [-2, 40, 4], turn: [4, 10, 8], chest: [0, 22, 0], head: [0, 10, -4], left: [18, -6, 12], right: [6, 22, 38], legs: [[44, 4, 92, -10], [14, -3, 30, 0]] }, "hit"],
            [0.24, { hips: [-2, 46, 4], turn: [6, 14, 6], chest: [0, 30, 0], head: [0, 10, -4], left: [20, -14, 9], right: [-2, 26, 40], legs: [[58, 4, 104, -10], [-12, -3, 8, -20]] }],
            [0.38, { hips: [-2, 38, 4], turn: [2, 18, 8], chest: [0, 32, 0], head: [0, 6, -4], left: [20, -14, 9], right: [10, 20, 38], legs: [[62, 4, 100, -10], [26, -3, 42, 0]] }],
            [0.52, { hips: [-2, 45, 4], turn: [6, 14, 6], chest: [0, 30, 0], head: [0, 10, -4], left: [20, -14, 9], right: [-2, 26, 40], legs: [[58, 4, 104, -10], [-12, -3, 10, -20]] }],
            [0.66, { hips: [-2, 38, 4], turn: [2, 16, 8], chest: [0, 30, 0], head: [0, 6, -4], left: [20, -13, 9], right: [10, 18, 36], legs: [[56, 4, 90, -10], [26, -3, 42, 0]] }],
            [0.9, { hips: [0, 41, 2], turn: [0, 12, 2], chest: [0, 18, 0], head: [0, 2, 0], left: [14, -4, 14], right: [16, 10, 24], legs: [[24, 4, 50, 0], [6, 2, 26, 0]] }],
            [1.1, null],
        ],
    },
    /** His head is knocked back, he reels on with a hand on it. */
    walkReel: {
        name: "walkReel", from: Side.Front, isAdded: true, spin: [[0, 0], [0.25, 22], [0.6, -24], [0.95, 0]],
        keys: [
            [0, null],
            [0.06, { hips: [-5, 48, 0], turn: [0, -12, 0], chest: [0, -18, 4], head: [4, -44, 10], left: [12, 38, 32], right: [14, 30, 32] }, "hit"],
            [0.24, { hips: [-3, 45, 3], turn: [0, -4, 8], chest: [4, 2, 6], head: [10, -10, 12], left: [8, 42, 14], right: [6, 14, 38] }],
            [0.6, { hips: [0, 44, -3], turn: [0, 10, -8], chest: [-4, 14, -6], head: [-10, 16, -8], left: [6, 44, 10], right: [12, 8, 32] }],
            [1.0, null],
        ],
    },
    /** Runs bent low, a hand on his helmet. */
    walkDuck: {
        name: "walkDuck", isAdded: true, noise: [0.03, "cloth"],
        keys: [
            [0, null],
            [0.12, { hips: [0, 36, 0], turn: [0, 18, 0], chest: [0, 34, 0], head: [0, -8, 0], left: [3, 46, 6], right: [20, 2, 12] }, "hit"],
            [0.55, { hips: [0, 38, 0], turn: [0, 16, 0], chest: [4, 30, 0], head: [10, -14, 0], left: [3, 46, 6], right: [20, 2, 12] }],
            [0.9, null],
        ],
    },
    /** A blast throws him forwards on his way: flat through the air, over his shoulder and on. */
    walkHurled: {
        name: "walkHurled", rise: [[0, 0], [0.16, 26], [0.36, 0]],
        keys: [
            [0, null],
            [0.1, { hips: [0, 46, 0], turn: [0, 40, 12], chest: [0, -16, 0], head: [0, -30, 0], left: [4, 46, 38], right: [0, 42, 42], legs: [[-30, 10, 30, -40], [-6, 12, 60, -30]] }, "hit"],
            [0.26, { hips: [0, 34, 0], turn: [6, 96, 10], chest: [0, 4, 0], head: [0, -10, 0], left: [18, 44, 20], right: [16, 46, 20], legs: [[-10, 12, 40, -40], [20, 12, 74, -30]] }],
            [0.4, { hips: [0, 22, 0], turn: [14, 170, 0], chest: [0, 44, 0], head: [0, 50, 0], left: [16, 10, 14], right: [16, 10, 14], legs: [[60, 6, 80, -10], [70, 6, 100, -10]] }, "fall"],
            [0.52, { hips: [0, 14, 0], turn: [8, 262, 0], chest: [0, 40, 0], head: [0, 36, 0], left: [18, 8, 14], right: [18, 8, 14], legs: [[92, 6, 104, 0], [84, 6, 112, 0]] }, "even"],
            [0.68, { hips: [-2, 22, 0], turn: [0, 356, 0], chest: [0, 34, 0], head: [0, 6, 0], left: [28, 4, 14], right: [26, 8, 14], legs: [[82, 6, 104, 0], [50, 6, 104, -20]] }, "even"],
            [0.86, { hips: [0, 38, 0], turn: [0, 380, 0], chest: [0, 18, 0], head: [0, -12, 0], left: [18, 8, 20], right: [18, 6, 18], legs: [[46, 5, 56, 0], [-10, 5, 46, -20]] }],
            [1.05, null],
        ],
    },
    /** Beats at the flames while he runs. */
    walkPat: {
        name: "walkPat", isAdded: true, noise: [0.2, "pat"],
        keys: [
            [0, null],
            [0.1, { hips: [0, 46, 0], turn: [0, 4, 0], chest: [14, 14, 0], head: [16, 18, 0], left: [20, 14, 18], right: [16, 18, -8] }, "hit"],
            [0.22, { hips: [0, 46, 0], turn: [0, 4, 0], chest: [10, 10, 0], head: [14, 18, 0], left: [20, 14, 18], right: [25, 24, 2] }],
            [0.34, { hips: [0, 45, 0], turn: [0, 6, 0], chest: [12, 18, 0], head: [10, 24, 0], left: [20, 10, 16], right: [14, 6, -8] }],
            [0.48, { hips: [0, 46, 0], turn: [0, 6, 0], chest: [-6, 14, 0], head: [-6, 20, 0], left: [12, 20, 0], right: [24, 18, 6] }],
            [0.6, { hips: [0, 45, 0], turn: [0, 8, 0], chest: [0, 20, 0], head: [0, 24, 0], left: [24, 22, 6], right: [13, 10, 2] }],
            [0.72, { hips: [0, 45, 0], turn: [0, 8, 0], chest: [-6, 22, 0], head: [0, 24, 0], left: [12, 10, 0], right: [24, 12, 8] }],
            [1.0, null],
        ],
    },
    /** Every muscle pulls at once, his run becomes a jerking. */
    walkJerk: {
        name: "walkJerk", isAdded: true, shakes: [8, 21],
        keys: [
            [0, null],
            [0.06, { hips: [-3, 50, 0], turn: [0, -8, 6], chest: [6, -22, 6], head: [10, -34, 8], left: [18, 26, 24, -0.6, -1, 0.4], right: [16, 28, 24, -0.6, -1, 0.4] }, "hit"],
            [0.5, { hips: [-2, 48, 0], turn: [0, -2, -6], chest: [-8, -16, -6], head: [-10, -26, -8], left: [16, 30, 22, -0.6, -1, 0.4], right: [18, 20, 24, -0.6, -1, 0.4] }, "even"],
            [0.75, { hips: [0, 42, 0], turn: [0, 14, 4], chest: [0, 26, 0], head: [0, 16, 0], left: [12, -4, 16], right: [14, 0, 16] }],
            [1.1, null],
        ],
    },
} satisfies Record<string, Act>;
