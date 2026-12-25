import type { VfxWorld } from "../core/VfxContext";
import type { Air } from "./climate";
import type { GroundWeather } from "./GroundWeather";
import type { WindModel } from "./WindModel";
/** The weather in one frame, the same for all its parts. */
export interface WeatherFrame {
    /** Seconds at match speed, 0 while paused. */
    readonly dt: number;
    readonly realDt: number;
    readonly air: Air;
    /** Wind in the middle of the view. */
    readonly wind: WindModel;
    readonly ground: GroundWeather;
    /** 0 to 1, how much of the own light to show. The light of the game comes first. */
    readonly light: number;
    /** 0 to 1, warm light between the clouds during and after rain. */
    readonly sunlight: number;
}
/** One kind of thing the weather does. It looks after its own meshes. */
export interface WeatherPart {
    connect?(world: VfxWorld): void;
    /** Runs in every frame, also while the match is paused. */
    update(frame: WeatherFrame): void;
    dispose(): void;
}
