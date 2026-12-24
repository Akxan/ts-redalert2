import { METER } from "@/engine/view3d/things/proportions";
import type { AirField } from "./AirField";
/** A barrel or a launcher, and where it points with the length 1. */
interface Muzzle {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly dx: number;
    readonly dy: number;
    readonly dz: number;
}
/** Weaker guns do not move the air enough to be seen. */
const FAINT = 0.1;
/**
 * The gas that leaves a barrel of 120 mm stands under 500 bar. Next to the muzzle it tears off helmets, ten metres away it still
 * throws up the dust: radius of its ball in world units for a howitzer, and in the direction of the shot a stream for a moment.
 */
const BALL = [18, 34] as const;
const STREAM = { speed: 70 * METER, radius: 9, seconds: 0.16 };
/** World units in front of the muzzle where the ball is, most of it goes forwards. */
const AHEAD = 40;
/** A launcher throws as much to the back as the rocket weighs, 30 m/s ten metres behind it. Of a single man and of a vehicle: speed, radius, seconds. */
const BACK = [{ speed: 75 * METER, radius: 8, seconds: 0.3 }, { speed: 90 * METER, radius: 13, seconds: 0.45 }] as const;
/** A heavy gun was fired. @param pressure 0..1, 1 = a howitzer */
export function blowMuzzle(air: AirField, { x, y, z, dx, dy, dz }: Muzzle, pressure: number): void {
    if (pressure > FAINT) {
        air.blast(x + dx * AHEAD, y + dy * AHEAD, z + dz * AHEAD, BALL[0] + BALL[1] * pressure, 0.6);
        air.jet({}, x, y, z, dx, dy, dz, STREAM.speed * (0.4 + 0.6 * pressure), STREAM.radius, STREAM.seconds);
    }
}
/** A rocket leaves its tube. @param rear Its open end, pointing away from the shot */
export function blowBack(air: AirField, { x, y, z, dx, dy, dz }: Muzzle, byHand: boolean): void {
    const { speed, radius, seconds } = BACK[byHand ? 0 : 1];
    air.jet({}, x, y, z, dx, dy, dz, speed, radius, seconds);
}
