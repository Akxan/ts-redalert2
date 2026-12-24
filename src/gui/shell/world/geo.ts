/** Degrees to the east and to the north. */
export interface Place {
    readonly lon: number;
    readonly lat: number;
}
const DEGREES = 180 / Math.PI;
/** Beyond these degrees the Mercator square ends. */
export const MAX_LAT = 85;
/** Inside, the world is the Mercator square 0..1: u grows to the east, v to the south. */
export const toU = (lon: number): number => lon / 360 + 0.5;
export const toV = (lat: number): number => 0.5 - Math.asinh(Math.tan(lat / DEGREES)) / (2 * Math.PI);
export const toLon = (u: number): number => (u - 0.5) * 360;
export const toLat = (v: number): number => Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * DEGREES;
export const toRadians = (degrees: number): number => degrees / DEGREES;
/** The shorter way round the world from one degree of longitude to another, -180..180. */
export const turnTo = (from: number, to: number): number => to - from - Math.round((to - from) / 360) * 360;
/** The same place between -180 and 180. */
export const wrapLon = (lon: number): number => ((lon + 180) % 360 + 360) % 360 - 180;
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
