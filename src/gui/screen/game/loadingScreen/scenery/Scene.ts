import type { Stage } from './Stage';
/** A way that repeats. Browsers run it beside the main thread, so it stays smooth while the match is being loaded. */
export interface Motion {
    /** Seconds for one round. */
    period: number;
    /** Seconds of the first round that are already over at the start. */
    ahead?: number;
    /** Moment of the round (0..1), pixels of the picture to the right and down, course until the next moment. */
    path: readonly (readonly [moment: number, right: number, down: number, easing?: string])[];
}
/** Planes that move together. */
export interface PlaneGroup {
    /** Names from back to front. A plane that the sheet does not have starts empty, `Scene.rooms` says how large it is. */
    planes: readonly string[];
    motion?: Motion;
    /** What a single plane does on top of that. */
    own?: Readonly<Record<string, Motion>>;
}
export interface SceneColors {
    /** Darkest tone of the picture; the texts lie on it. */
    ink: string;
    /** Light of the picture, for what matters most. */
    accent: string;
    /** Names and numbers. */
    bright: string;
    /** Everything else that has to be read. */
    text: string;
}
export interface Actor {
    /** Called before the planes are at rest again: the only moment to change the light. */
    light?(time: number): void;
    paint(time: number): void;
}
export interface Scene {
    /** Columns that belong together, and the most important ones for narrow windows. */
    readonly group: readonly [number, number];
    readonly heart: readonly [number, number];
    /** Rows above this one may be cut off. */
    readonly top: number;
    /** Rows of something that must not be cut in half: it is seen in full or not at all. */
    readonly whole?: readonly [number, number];
    /** The lowest row that the name of the country should not cover. */
    readonly floor: number;
    readonly colors: SceneColors;
    readonly groups: readonly PlaneGroup[];
    /** Trembling of the whole picture. */
    readonly shake?: Motion;
    /** Size of planes that are larger than on the sheet or not there at all. */
    readonly rooms?: Readonly<Record<string, readonly [x: number, y: number, width: number, height: number]>>;
    /** What travels along the gauge flies above the line instead of driving on it. */
    readonly flies?: boolean;
    /** The moment to show when nothing may move. */
    readonly still: number;
    /** Sets up what lives in the picture. Runs away from the main thread if possible. */
    start(stage: Stage): Actor;
}
/** To and fro between two places, slower at the ends. */
export const sway = (pixels: number, period: number, ahead = 0, down = 0): Motion => ({ period, ahead, path: [[0, -pixels, -down, 'ease-in-out'], [0.5, pixels, down, 'ease-in-out'], [1, -pixels, -down]] });
