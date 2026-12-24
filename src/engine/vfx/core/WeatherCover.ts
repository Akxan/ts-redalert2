/** What the weather has left on one unit, all 0..1. It gathers slowly and goes slowly. */
export interface WeatherCover {
    readonly snow: number;
    readonly ice: number;
    readonly wet: number;
    readonly dust: number;
    /** @param share Of what lies loose that falls off now, and some of the water */
    shake(share: number): void;
}
/** What lies on something. Below 0 it is as much snow, ice and water as on everything that has always stood there. */
export type Fallen = Pick<WeatherCover, "snow" | "ice" | "wet" | "dust">;
