/** Ten seconds of a match. Times are in milliseconds. */
export interface Sample {
    /** Seconds since the match began. */
    readonly at: number;
    /** Pictures per second. */
    readonly fps: number;
    /** Between two pictures: as a rule, in the slowest twentieth, and the longest of all. */
    readonly mid: number;
    readonly p95: number;
    readonly most: number;
    /** Work of the main thread per picture for the rules of the match, and for what is seen. */
    readonly turns: number;
    readonly draw: number;
    /** Work of the graphics card per picture, missing where the browser does not tell. */
    readonly gpu?: number;
    /** The same for each step of a picture. */
    readonly steps: Record<string, number>;
    readonly level: string;
    readonly load: number;
    readonly canvas: readonly number[];
    /** Pixels that the battlefield is drawn with. */
    readonly picture?: readonly number[];
    readonly calls: number;
    readonly things: number;
    readonly particles: number;
    /** Pictures per second that the screen can show. */
    readonly screen?: number;
    /** Every second picture is left out on purpose. */
    readonly isHalved?: boolean;
    /** How often the graphics card has given up in this time. */
    readonly lost?: number;
    /** Megabytes of the program. */
    readonly heap?: number;
}
export interface Device {
    readonly gpu: string;
    readonly cores?: number;
    readonly memory?: number;
    readonly browser: string;
    readonly screen: readonly number[];
    readonly ratio: number;
}
export interface MatchReport {
    /** Time of day when it began, as a number. */
    readonly at: number;
    readonly map: string;
    readonly players: number;
    readonly device: Device;
    readonly samples: Sample[];
}
