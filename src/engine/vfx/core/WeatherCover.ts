/** What the weather has left on a thing, all 0..1. Below 0 it has as much snow or water as everything that has always stood there. */
export interface Fallen {
    readonly snow: number;
    readonly ice: number;
    readonly wet: number;
    readonly dust: number;
}
/** Snow, ice, water and dust on the model of one thing, as the effects see it. */
export interface WeatherCover extends Fallen {
    /** How much of the snow turns into water right now, 0..1. */
    readonly melting: number;
    /** A knock. @param share Of what lies loose */
    shake(share: number): void;
    /** Water and dust that come up from the ground, as shares of all that it can have. */
    splash(water: number, dust: number): void;
}
/** Those of all things that are outside. Only the 3D view has them. */
export interface WeatherCovers {
    get(thing: object): WeatherCover | undefined;
    /** One thing has become another one, as a vehicle that unfolds into a building. */
    pass(from: object, to: object): void;
}
