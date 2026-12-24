import { Rest, Side, type Act } from "./Act";
import type { Key } from "./Key";
/** As he lies and aims, with more tension: the start and the end of most of these. */
const AIMING: Key = { hips: [-10, 10, 0], turn: [0, 88, 0], chest: [0, -14, 0], head: [0, -26, 0] };
/** What people do who are hit while they lie in cover. They stay down. Seen as if hit on the left side. */
export const LYING_ACTS = {
    /** The trunk is torn up and falls back. */
    proneJolt: {
        name: "proneJolt", way: [[0, 0], [0.12, 10], [0.4, 14]],
        keys: [
            [0, null],
            [0.07, { hips: [-10, 11, 0], turn: [0, 80, 0], chest: [6, -40, 0], head: [8, -40, 0], left: [20, 36, 26], right: [28, 26, 14] }, "hit"],
            [0.2, { hips: [-10, 10.5, 0], turn: [0, 84, 0], chest: [4, -26, 0], head: [4, -10, 0], left: [22, 30, 28], right: [28, 26, 14] }],
            [0.34, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, 2, 0], head: [0, 12, 0], leftAt: [22, 3, -18], rightAt: [26, 4, 14] }, "fall"],
            [0.6, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, -2, 0], head: [0, 4, 0], leftAt: [22, 3, -18], rightAt: [26, 4, 14] }],
            [0.85, null],
        ],
    },
    /** A shoulder is thrown up and back, he comes to lie on his side for a moment. */
    proneTwist: {
        name: "proneTwist", way: [[0, 0], [0.2, 10]],
        keys: [
            [0, null],
            [0.08, { hips: [-10, 11, 0], turn: [0, 86, 0, -34], chest: [0, -22, 0], head: [0, -20, 0], left: [-18, 26, 34], right: [22, 24, 10] }, "hit"],
            [0.22, { hips: [-10, 12, 0], turn: [0, 86, 0, -72], chest: [-10, -12, 0], head: [10, 0, 0], left: [-24, 14, 30], right: [18, 20, 8], legs: [[-10, 14, 20, -40], [6, 4, 30, -40]] }],
            [0.55, { hips: [-10, 11.5, 0], turn: [0, 86, 0, -58], chest: [-6, 6, 0], head: [10, 14, 0], left: [12, 18, 4], right: [16, 18, 6], legs: [[16, 8, 40, -40], [6, 4, 26, -40]] }],
            [0.95, null],
        ],
    },
    /** Rolls once round himself, away from the blow. */
    proneRoll: {
        name: "proneRoll", from: Side.Left, noise: [0.12, "cloth"], way: [[0, 0], [0.12, 12], [0.5, 66], [0.68, 78]],
        keys: [
            [0, null],
            [0.1, { hips: [-10, 12, 0], turn: [0, 88, 0, -50], chest: [0, 0, 0], head: [0, 0, 0], left: [16, 26, 8], right: [18, 24, 8], legs: [[4, 4, 20, -40], [0, 4, 14, -40]] }, "hit"],
            [0.24, { hips: [-10, 11.5, 0], turn: [0, 88, 0, -160], chest: [0, 6, 0], head: [0, 14, 0], left: [16, 24, 6], right: [16, 22, 6], legs: [[16, 4, 26, -30], [10, 4, 20, -30]] }, "even"],
            [0.38, { hips: [-10, 12, 0], turn: [0, 88, 0, -266], chest: [0, 4, 0], head: [0, 4, 0], left: [16, 26, 8], right: [16, 24, 8], legs: [[8, 4, 24, -40], [16, 4, 30, -40]] }, "even"],
            [0.52, { hips: [-10, 10, 0], turn: [0, 88, 0, -360], chest: [0, -4, 0], head: [0, -10, 0], leftAt: [22, 3, -18], rightAt: [24, 4, 16], legs: [[0, 10, 12, -50], [0, 10, 16, -50]] }, "even"],
            [0.85, null],
        ],
    },
    /** Curls up on his side, both hands on the wound. */
    proneCurl: {
        name: "proneCurl", way: [[0, 0], [0.25, 8]],
        keys: [
            [0, null],
            [0.1, { hips: [-10, 12, 0], turn: [0, 88, 0, -50], chest: [0, 12, 0], head: [0, 16, 0], left: [14, 6, 4], right: [16, 6, 4], legs: [[40, 6, 60, -30], [30, 6, 50, -30]] }, "hit"],
            [0.3, { hips: [-10, 12, 0], turn: [8, 88, 0, -88], chest: [0, 44, 0], head: [0, 30, 0], left: [11, 3, 1], right: [12, 1, 2], legs: [[92, 6, 104, -20], [76, 2, 96, -20]] }],
            [0.6, { hips: [-10, 12, 0], turn: [2, 88, 0, -80], chest: [0, 36, 4], head: [0, 20, 0], left: [11, 3, 1], right: [12, 1, 2], legs: [[78, 6, 92, -20], [88, 2, 104, -20]] }],
            [0.95, { hips: [-10, 12, 0], turn: [6, 88, 0, -84], chest: [0, 42, -3], head: [0, 28, 0], left: [11, 3, 1], right: [12, 1, 2], legs: [[90, 6, 100, -20], [80, 2, 96, -20]] }],
            [1.4, null],
        ],
    },
    /** A leg is struck away, he draws it up and reaches back for it. */
    proneLeg: {
        name: "proneLeg",
        keys: [
            [0, null],
            [0.08, { hips: [-10, 12, 0], turn: [6, 86, 0, -8], chest: [10, -26, 0], head: [16, -30, 0], left: [18, 34, 26], right: [26, 26, 14], legs: [[-14, 20, 86, -40], [0, 8, 10, -50]] }, "hit"],
            [0.28, { hips: [-10, 12, 0], turn: [4, 88, 0, -46], chest: [16, 10, 0], head: [26, 14, 0], left: [4, -14, 14], right: [22, 24, 10], legs: [[70, 14, 96, -20], [4, 4, 16, -40]] }],
            [0.8, { hips: [-10, 11.5, 0], turn: [4, 88, 0, -40], chest: [12, 6, 0], head: [22, 10, 0], left: [4, -14, 14], right: [22, 24, 10], legs: [[58, 14, 84, -20], [2, 4, 14, -40]] }],
            [1.25, null],
        ],
    },
    /** Presses himself flat to the ground, his arms over his head. */
    proneCover: {
        name: "proneCover", noise: [0.04, "cloth"],
        keys: [
            [0, null],
            [0.12, { hips: [-10, 9, 0], turn: [0, 90, 0], chest: [0, 0, 0], head: [0, 12, 0], left: [4, 46, 9, 0.2, 0.2, 1], right: [4, 46, 9, 0.2, 0.2, 1], legs: [[2, 14, 6, -60], [2, 14, 6, -60]] }, "hit"],
            [0.75, { hips: [-10, 9, 0], turn: [0, 90, 0], chest: [0, 0, 0], head: [0, 12, 0], left: [4, 46, 9, 0.2, 0.2, 1], right: [4, 46, 9, 0.2, 0.2, 1], legs: [[2, 14, 6, -60], [2, 14, 6, -60]] }],
            [1.15, null],
        ],
    },
    /** A blast under him: off the ground, turned a bit, and flat again. */
    proneLift: {
        name: "proneLift", from: Side.Front, way: [[0, 0], [0.1, 14], [0.36, 58], [0.55, 66]], rise: [[0, 0], [0.09, 20], [0.2, 27], [0.38, 0]], spin: [[0, 0], [0.4, 50], [0.7, 54], [1.3, 0]],
        keys: [
            [0, null],
            [0.08, { hips: [-10, 14, 0], turn: [0, 70, 0, 20], chest: [0, -30, 0], head: [0, -20, 0], left: [10, 40, 38], right: [14, 38, 36], legs: [[-24, 14, 34, -40], [-10, 16, 50, -40]] }, "hit"],
            [0.24, { hips: [-10, 12, 0], turn: [0, 98, 0, 34], chest: [0, -6, 0], head: [0, 4, 0], left: [4, 34, 42], right: [6, 38, 40], legs: [[10, 20, 50, -40], [20, 18, 30, -40]] }],
            [0.38, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, 2, 0], head: [0, 14, 0], leftAt: [24, 3, -26], rightAt: [26, 3, 26], legs: [[-2, 14, 14, -50], [0, 14, 20, -50]] }, "fall"],
            [0.48, { hips: [-10, 12, 0], turn: [0, 86, 0], chest: [0, -6, 0], head: [0, 0, 0], leftAt: [24, 3, -26], rightAt: [26, 3, 26], legs: [[-3, 14, 26, -50], [0, 14, 34, -50]] }],
            [0.6, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, 2, 0], head: [0, 14, 0], left: [4, 46, 9, 0.2, 0.2, 1], right: [4, 46, 9, 0.2, 0.2, 1], legs: [[2, 14, 8, -60], [2, 14, 8, -60]] }, "fall"],
            [1.1, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, 0, 0], head: [0, 10, 0], left: [4, 46, 9, 0.2, 0.2, 1], right: [4, 46, 9, 0.2, 0.2, 1], legs: [[2, 14, 8, -60], [2, 14, 8, -60]] }],
            [1.45, null],
        ],
    },
    /** Hit in the back he rears up on his arms, then they give way. */
    proneRear: {
        name: "proneRear",
        keys: [
            [0, null],
            [0.1, { hips: [-10, 13, 0], turn: [0, 66, 0], chest: [0, -44, 0], head: [0, -44, 0], leftAt: [16, 3, -20], rightAt: [18, 3, 20], legs: [[-6, 10, 20, -50], [-4, 10, 26, -50]] }, "hit"],
            [0.32, { hips: [-10, 13, 0], turn: [0, 70, 0], chest: [6, -40, 0], head: [10, -34, 6], leftAt: [16, 3, -20], rightAt: [18, 3, 20], legs: [[-4, 10, 34, -50], [-4, 10, 14, -50]] }],
            [0.5, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, 2, 0], head: [24, 14, 0], leftAt: [22, 3, -24], rightAt: [24, 3, 22], legs: [[-2, 10, 10, -50], [0, 10, 10, -50]] }, "fall"],
            [0.9, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, 0, 0], head: [20, 8, 0], left: [-11, 8, 8], rightAt: [24, 3, 20], legs: [[-2, 10, 10, -50], [0, 10, 10, -50]] }],
            [1.25, null],
        ],
    },
    /** Pushed back over the ground on his belly. */
    proneSlide: {
        name: "proneSlide", from: Side.Front, way: [[0, 0], [0.1, 24], [0.35, 62], [0.5, 66]],
        keys: [
            [0, null],
            [0.08, { hips: [-10, 11, 0], turn: [0, 82, 0], chest: [0, -30, 0], head: [0, 10, 0], leftAt: [38, 6, -20], rightAt: [40, 6, 18], legs: [[20, 12, 40, -40], [8, 12, 30, -40]] }, "hit"],
            [0.32, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, 2, 0], head: [0, 16, 0], leftAt: [40, 3, -20], rightAt: [42, 3, 18], legs: [[30, 16, 60, -40], [8, 12, 24, -40]] }],
            [0.6, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, 0, 0], head: [0, 8, 0], leftAt: [32, 3, -20], rightAt: [32, 3, 18], legs: [[14, 14, 40, -40], [4, 12, 16, -40]] }],
            [0.95, null],
        ],
    },
    /** Current: his body arches and beats the ground. */
    proneShake: {
        name: "proneShake", shakes: [6, 24],
        keys: [
            [0, null],
            [0.05, { hips: [-10, 13, 0], turn: [0, 88, 0], chest: [0, -36, 0], head: [0, -36, 0], left: [10, 40, 30], right: [14, 40, 26], legs: [[-26, 8, 14, -60], [-22, 8, 18, -60]] }, "hit"],
            [0.18, { hips: [-10, 9.5, 0], turn: [0, 88, 0, 10], chest: [0, -4, 0], head: [0, 10, 0], left: [16, 30, 26], right: [18, 26, 24], legs: [[4, 10, 30, -50], [-14, 8, 14, -60]] }],
            [0.32, { hips: [-10, 13, 0], turn: [0, 88, 0, -12], chest: [0, -32, 0], head: [0, -34, 0], left: [8, 42, 28], right: [12, 42, 26], legs: [[-26, 8, 18, -60], [-10, 8, 30, -60]] }],
            [0.46, { hips: [-10, 9.5, 0], turn: [0, 88, 0, 6], chest: [0, -6, 0], head: [0, 8, 0], left: [18, 28, 26], right: [16, 30, 26], legs: [[-6, 10, 24, -50], [6, 8, 34, -60]] }],
            [0.6, { hips: [-10, 12, 0], turn: [0, 88, 0, -8], chest: [0, -28, 0], head: [0, -30, 0], left: [10, 40, 30], right: [14, 38, 26], legs: [[-20, 8, 14, -60], [-20, 8, 20, -60]] }],
            [0.85, { hips: [-10, 9.5, 0], turn: [0, 88, 0], chest: [0, 2, 0], head: [20, 12, 0], leftAt: [22, 3, -24], rightAt: [24, 3, 22], legs: [[0, 10, 10, -50], [2, 10, 14, -50]] }],
            [1.3, null],
        ],
    },
    /** Rolls to and fro until the flames are out. */
    proneSmother: {
        name: "proneSmother", noise: [0.15, "cloth"],
        keys: [
            [0, null],
            [0.16, { hips: [-10, 12, 14], turn: [0, 88, 0, -90], chest: [0, 10, 0], head: [0, 10, 0], left: [14, 24, 8], right: [16, 20, 8], legs: [[20, 4, 30, -30], [8, 4, 20, -30]] }],
            [0.36, { hips: [-10, 11.5, 30], turn: [0, 88, 0, -190], chest: [0, 10, 0], head: [0, 14, 0], left: [14, 20, 4], right: [16, 22, 4], legs: [[14, 4, 30, -30], [30, 4, 40, -30]] }, "even"],
            [0.56, { hips: [-10, 12, 13], turn: [0, 88, 0, -80], chest: [0, 6, 0], head: [0, 4, 0], left: [16, 24, 8], right: [14, 20, 8], legs: [[6, 4, 20, -30], [20, 4, 34, -30]] }],
            [0.78, { hips: [-10, 12, -13], turn: [0, 88, 0, 80], chest: [0, 6, 0], head: [0, 4, 0], left: [14, 20, 8], right: [16, 24, 8], legs: [[20, 4, 34, -30], [6, 4, 20, -30]] }],
            [0.96, { hips: [-10, 11.5, -27], turn: [0, 88, 0, 170], chest: [0, 10, 0], head: [0, 14, 0], left: [16, 22, 4], right: [14, 20, 4], legs: [[30, 4, 40, -30], [14, 4, 30, -30]] }, "even"],
            [1.16, { hips: [-10, 12, -13], turn: [0, 88, 0, 84], chest: [0, 10, 0], head: [0, 10, 0], left: [16, 24, 8], right: [14, 20, 8], legs: [[8, 4, 20, -30], [20, 4, 30, -30]] }],
            [1.4, { ...AIMING, chest: [0, 0, 0], head: [0, 6, 0], leftAt: [22, 3, -20], rightAt: [24, 3, 20], legs: [[0, 10, 10, -50], [0, 10, 12, -50]] }],
            [1.7, null],
        ],
    },
} satisfies Record<string, Act>;
/** Whoever is thrown on his back while he is down, for the hardest hits. */
export const TURNED_OVER: Act = {
    name: "proneOver", from: Side.Front, rest: Rest.Back, way: [[0, 0], [0.12, 22], [0.45, 62]], rise: [[0, 0], [0.16, 12], [0.36, 0]],
    keys: [
        [0, null],
        [0.12, { hips: [-10, 20, 0], turn: [0, 30, 14], chest: [0, -20, 0], head: [0, -20, 0], left: [18, 40, 30], right: [18, 38, 30], legs: [[30, 10, 90, -20], [50, 10, 110, -20]] }, "hit"],
        [0.28, { hips: [-12, 18, 0], turn: [0, -46, 6], chest: [0, 12, 0], head: [0, 14, 0], left: [24, 34, 26], right: [20, 36, 30], legs: [[70, 12, 80, -10], [50, 14, 90, -10]] }],
        [0.42, { hips: [-14, 9.5, 0], turn: [0, -88, 0], chest: [0, 3, 0], head: [0, -8, 0], leftAt: [-44, 4, -40], rightAt: [-30, 4, 44], legs: [[30, 14, 40, -20], [24, 12, 50, -20]] }, "fall"],
        [0.85, { hips: [-14, 9.5, 0], turn: [0, -88, 0], chest: [0, 3, 0], head: [12, 4, 0], leftAt: [-44, 4, -40], rightAt: [-24, 4, 44], legs: [[4, 14, 10, -30], [16, 12, 34, -20]] }],
    ],
};
