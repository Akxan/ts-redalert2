/** What wind, ice and hail do to the picture of a unit, on top of its own movements. The match never sees it. */
export interface WeatherPose {
    /** Lean of its top towards (x, z), in radians. */
    leanX: number;
    leanZ: number;
    /** World units it is moved by. */
    wayX: number;
    wayZ: number;
    /** World units a vehicle or an aircraft rises. */
    lift: number;
    /** Radians it is turned by. */
    turn: number;
    /** Share of its height that a person ducks. */
    duck: number;
}
export const CALM: Readonly<WeatherPose> = { leanX: 0, leanZ: 0, wayX: 0, wayZ: 0, lift: 0, turn: 0, duck: 0 };
