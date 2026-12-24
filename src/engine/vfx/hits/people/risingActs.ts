import { Rest, type Act } from "./Act";
import type { Key } from "./Key";
import { ASIDE, FLAT, ON_KNEE, SEATED, SUPINE } from "./uprightActs";
/** Bent low over his feet, a hand still on the ground. */
const CROUCHED: Key = {
    hips: [-2, 23, 0], turn: [0, 26, 0], chest: [0, 30, 0], head: [0, -12, 0], leftAt: [24, 3, -20], right: [18, 4, 16], feet: [[4, 0, 9], [-16, 4, 9, -40]],
};
const HALF_UP: Key = { hips: [0, 37, 0], turn: [0, 14, 0], chest: [0, 18, 0], head: [0, 2, 0], left: [16, 4, 18], right: [18, 4, 14], feet: [[7, 0, 9], [-7, 1, 9, -8]] };
/** Tipping forwards over his knees to lie down on his belly again. */
const OVER_KNEES: Key = {
    hips: [-14, 23, 0], turn: [0, 54, 0], chest: [0, 28, 0], head: [0, -20, 0], leftAt: [26, 3, -18], rightAt: [28, 3, 16], legs: [[62, 6, 118, -40], [56, 6, 122, -40]],
};
/** How people go on after an act that has left them on the ground: back on their feet, or into cover on their belly. */
const RISING = {
    kneesToStand: { name: "kneesToStand", keys: [[0, ON_KNEE], [0.26, { ...HALF_UP, hips: [5, 35, 0] }], [0.52, null]] },
    kneesToProne: { name: "kneesToProne", keys: [[0, ON_KNEE], [0.2, { ...OVER_KNEES, hips: [-8, 20, 0], turn: [0, 60, 0] }, "fall"], [0.42, null]] },
    seatToStand: {
        name: "seatToStand",
        keys: [[0, SEATED], [0.3, { ...CROUCHED, hips: [-6, 21, 0], leftAt: [-26, 3, -24] }], [0.55, HALF_UP], [0.8, null]],
    },
    seatToProne: {
        name: "seatToProne",
        keys: [[0, SEATED], [0.22, { ...SEATED, hips: [-14, 13, 0], turn: [0, 8, 0], chest: [0, 36, 0], leftAt: undefined, rightAt: undefined, left: [28, 10, 14], right: [26, 8, 14], legs: [[90, 8, 112, 0], [84, 8, 116, 0]] }],
            [0.42, OVER_KNEES], [0.7, null]],
    },
    backToStand: {
        name: "backToStand",
        keys: [[0, SUPINE], [0.32, { ...SEATED, turn: [0, -34, 0], chest: [0, 32, 0], rightAt: undefined, right: [22, 2, 14], legs: [[84, 8, 88, 0], [56, 8, 44, 0]] }],
            [0.62, CROUCHED], [0.9, HALF_UP], [1.15, null]],
    },
    /** Over his side, and up with his back to the blow. */
    backOverSide: {
        name: "backOverSide", spin: [[0, 0], [0.85, 0], [1.45, 180]],
        keys: [
            [0, SUPINE],
            [0.28, { hips: [-14, 12, 0], turn: [0, -88, 0, 95], chest: [0, 14, 0], head: [0, 10, 0], left: [20, 2, 6], right: [30, 20, 6], legs: [[24, 6, 40, -20], [60, 0, 70, -20]] }],
            [0.55, { hips: [-14, 13, 0], turn: [180, 84, 0], chest: [0, 4, 0], head: [0, -20, 0], left: [18, 26, 20], right: [20, 24, 20], legs: [[20, 8, 50, -40], [44, 10, 80, -40]] }],
            [0.85, { hips: [-10, 24, 0], turn: [180, 40, 0], chest: [0, 26, 0], head: [0, -10, 0], left: [26, -8, 14], right: [22, 2, 14], legs: [[92, 4, 116, 0], [28, 6, 108, -30]] }],
            [1.1, { hips: [-4, 36, 0], turn: [180, 16, 0], chest: [0, 20, 0], head: [30, 0, 0], left: [16, 4, 18], right: [18, 4, 14], legs: [[52, 5, 74, 0], [10, 5, 50, -10]] }],
            [1.45, { hips: [0, 43, 0], turn: [180, 6, 0], chest: [0, 8, 0], head: [6, 0, 0], left: [18, 6, 10], right: [16, 4, 14], legs: [[12, 5, 24, 0], [2, 5, 20, 0]] }],
            [1.65, { hips: [0, 45, 0], turn: [180, 2, 0], chest: [0, 4, 0], head: [0, 0, 0], legs: [[8, 5, 20, 0], [2, 5, 18, 0]] }],
        ],
    },
    backToProne: {
        name: "backToProne",
        keys: [[0, SUPINE], [0.28, { hips: [-14, 12, 0], turn: [0, -14, 0], chest: [0, 36, 0], head: [0, 10, 0], left: [28, 14, 14], right: [26, 10, 14], legs: [[88, 8, 102, 0], [80, 8, 108, 0]] }],
            [0.52, OVER_KNEES], [0.84, null]],
    },
    bellyToStand: {
        name: "bellyToStand",
        keys: [[0, FLAT], [0.28, { hips: [-15, 21, 0], turn: [0, 54, 0], chest: [0, 8, 0], head: [0, -26, 0], leftAt: [25, 3, -18], rightAt: [26, 3, 18], legs: [[30, 8, 92, -40], [62, 6, 108, -30]] }],
            [0.55, CROUCHED], [0.8, HALF_UP], [1.05, null]],
    },
    asideToStand: {
        name: "asideToStand",
        keys: [[0, ASIDE], [0.28, { hips: [-6, 16, 4], turn: [0, 26, 52], chest: [0, 14, -14], head: [0, 0, -16], left: [20, 6, 16], rightAt: [10, 3, 40], legs: [[70, 6, 96, -10], [60, 4, 104, -30]] }],
            [0.55, { ...CROUCHED, leftAt: undefined, left: [18, -4, 14], rightAt: [20, 3, 20], right: undefined }], [0.8, HALF_UP], [1.05, null]],
    },
    asideToProne: {
        name: "asideToProne",
        keys: [[0, ASIDE], [0.3, { hips: [-10, 12, 2], turn: [0, 60, 40], chest: [0, 6, 0], head: [0, -10, 0], left: [22, 24, 18], right: [22, 26, 10], legs: [[24, 8, 50, -40], [16, 6, 40, -40]] }], [0.62, null]],
    },
    bellyToProne: { name: "bellyToProne", keys: [[0, FLAT], [0.4, null]] },
} satisfies Record<string, Act>;
export const RISING_ACTS: Readonly<Record<string, Act>> = RISING;
const risings = new Set<Act>(Object.values(RISING));
export function isRising(act: Act): boolean {
    return risings.has(act);
}
/** What follows each way to lie or to sit: on his feet, or in cover. */
export const RISES: Readonly<Record<Rest, readonly [up: readonly Act[], down: readonly Act[]]>> = {
    [Rest.Upright]: [[], []],
    [Rest.Knees]: [[RISING.kneesToStand], [RISING.kneesToProne]],
    [Rest.Seat]: [[RISING.seatToStand], [RISING.seatToProne]],
    [Rest.Back]: [[RISING.backToStand, RISING.backOverSide], [RISING.backToProne]],
    [Rest.Belly]: [[RISING.bellyToStand], [RISING.bellyToProne]],
    [Rest.Aside]: [[RISING.asideToStand], [RISING.asideToProne]],
};
