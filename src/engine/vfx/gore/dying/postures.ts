import type { Sprawl } from "./sprawl";
/** How a body lies on the ground. */
export enum Lay {
    Back = 0,
    Belly = 1,
    /** On the back with the arms above the head. */
    Flung = 2,
    /** With the legs drawn up to one side. */
    Curled = 3,
    /** On the belly, pulling himself forward: its bodies are the steps. */
    Crawling = 4
}
/** Different bodies for each way to lie. */
export const POSTURES: Record<Lay, readonly Sprawl[]> = {
    [Lay.Back]: [
        { head: 12, leftArm: [50, 20], rightArm: [85, 10], leftLeg: [10, 0], rightLeg: [30, -15] },
        { head: -16, leftArm: [120, 30], rightArm: [30, -70], leftLeg: [42, -80], rightLeg: [8, 0] },
        { head: 4, leftArm: [75, 0], rightArm: [100, 25], leftLeg: [22, 5], rightLeg: [22, 0] },
    ],
    [Lay.Belly]: [
        { head: 20, leftArm: [140, 30], rightArm: [40, -30], leftLeg: [10, 0], rightLeg: [32, -50] },
        { head: -20, leftArm: [30, 50], rightArm: [160, 10], leftLeg: [38, -75], rightLeg: [6, 0] },
        { head: 8, leftArm: [100, 60], rightArm: [120, 50], leftLeg: [16, 0], rightLeg: [18, 10] },
    ],
    [Lay.Flung]: [
        { head: 6, leftArm: [150, 10], rightArm: [165, -15], leftLeg: [12, 0], rightLeg: [34, -35] },
        { head: -14, leftArm: [165, 0], rightArm: [110, 40], leftLeg: [36, -60], rightLeg: [14, 0] },
        { head: 0, leftArm: [130, 35], rightArm: [150, 20], leftLeg: [24, 0], rightLeg: [24, 0] },
    ],
    [Lay.Curled]: [
        { head: 18, leftArm: [-25, -70], rightArm: [55, -95], leftLeg: [-55, 95], rightLeg: [62, -95] },
        { head: 10, leftArm: [20, -60], rightArm: [140, 0], leftLeg: [-35, 60], rightLeg: [48, -72] },
        { head: -10, leftArm: [140, 0], rightArm: [60, -110], leftLeg: [-60, 70], rightLeg: [70, -60] },
    ],
    [Lay.Crawling]: [
        { head: 8, leftArm: [168, 0], rightArm: [75, 60], leftLeg: [12, 0], rightLeg: [32, -55] },
        { head: 0, leftArm: [130, 35], rightArm: [110, 50], leftLeg: [18, -15], rightLeg: [16, 0] },
        { head: -8, leftArm: [75, 60], rightArm: [168, 0], leftLeg: [32, -55], rightLeg: [12, 0] },
        { head: 0, leftArm: [110, 50], rightArm: [130, 35], leftLeg: [16, 0], rightLeg: [18, -15] },
    ],
};
/** What the limbs of somebody do who stands, runs or flies through the air. */
export enum Gesture {
    None = 0,
    ArmsUp = 1,
    WaveLeft = 2,
    WaveRight = 3,
    HoldHead = 4,
    HoldThroat = 5,
    HoldShoulder = 6,
    HoldBelly = 7,
    /** Arms and legs stretched out to the sides. */
    Stiff = 8,
    Kneel = 9,
    LimpA = 10,
    LimpB = 11,
    LimpC = 12,
    LimpD = 13,
    /** Without strength, on the belt of a parachute. */
    Hang = 14
}
/** One after the other they wave with both arms. */
export const WAVING = [Gesture.WaveLeft, Gesture.ArmsUp, Gesture.WaveRight, Gesture.ArmsUp];
/** One after the other they are limbs without strength that swing about. */
export const LIMP = [Gesture.LimpA, Gesture.LimpB, Gesture.LimpC, Gesture.LimpD];
export const GESTURES: Record<Gesture, Sprawl> = {
    [Gesture.None]: { head: 0, leftArm: [0, 0], rightArm: [0, 0], leftLeg: [0, 0], rightLeg: [0, 0] },
    [Gesture.ArmsUp]: { head: 0, leftArm: [148, 15], rightArm: [152, 10], leftLeg: [0, 0], rightLeg: [0, 0] },
    [Gesture.WaveLeft]: { head: -10, leftArm: [100, 30], rightArm: [165, 15], leftLeg: [0, 0], rightLeg: [0, 0] },
    [Gesture.WaveRight]: { head: 10, leftArm: [165, 15], rightArm: [100, 30], leftLeg: [0, 0], rightLeg: [0, 0] },
    [Gesture.HoldHead]: { head: 8, leftArm: [125, 115], rightArm: [125, 115], leftLeg: [0, 0], rightLeg: [0, 0] },
    [Gesture.HoldThroat]: { head: -8, leftArm: [50, -165], rightArm: [50, -165], leftLeg: [0, 0], rightLeg: [0, 0] },
    [Gesture.HoldShoulder]: { head: 12, leftArm: [8, 0], rightArm: [45, -150], leftLeg: [0, 0], rightLeg: [0, 0] },
    [Gesture.HoldBelly]: { head: 10, leftArm: [38, -125], rightArm: [38, -125], leftLeg: [0, 0], rightLeg: [0, 0] },
    [Gesture.Stiff]: { head: 0, leftArm: [88, 5], rightArm: [88, 5], leftLeg: [22, 0], rightLeg: [22, 0] },
    [Gesture.Kneel]: { head: 10, leftArm: [14, 0], rightArm: [14, 0], leftLeg: [14, -165], rightLeg: [14, -165] },
    [Gesture.LimpA]: { head: 15, leftArm: [135, 20], rightArm: [95, 30], leftLeg: [32, -40], rightLeg: [10, 0] },
    [Gesture.LimpB]: { head: 0, leftArm: [70, 40], rightArm: [150, 10], leftLeg: [6, -20], rightLeg: [46, -60] },
    [Gesture.LimpC]: { head: -15, leftArm: [165, 0], rightArm: [65, -30], leftLeg: [52, -30], rightLeg: [26, -70] },
    [Gesture.LimpD]: { head: 0, leftArm: [35, 60], rightArm: [120, 40], leftLeg: [20, 0], rightLeg: [58, -20] },
    [Gesture.Hang]: { head: 24, leftArm: [16, 8], rightArm: [10, 12], leftLeg: [13, -6], rightLeg: [8, 6] },
};
