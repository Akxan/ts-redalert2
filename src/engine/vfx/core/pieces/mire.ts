/** Share of a thing that soft ground covers in the end, and seconds until most of that has happened. */
const MOST = 0.42;
const SECONDS = 28;
/**
 * Mud on something that lies on the ground and does not move any more.
 * @param softness Of the ground there, see `Terrain.mudAt`
 */
export function getMuddy(mud: number, softness: number, dt: number): number {
    const most = softness * MOST;
    return mud < most ? mud + (most - mud) * (1 - Math.exp(-dt / SECONDS)) : mud;
}
