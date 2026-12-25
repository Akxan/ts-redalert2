import type { Furrow } from "../../core/Terrain";
import type { VfxRandom } from "../../core/VfxRandom";
import { createTable, type Outline } from "./outline";
/** How much longer than wide the hole of the flattest shot is, ahead of where it went in, and how much narrower. */
const LONGER = 0.85;
const NARROWER = 0.32;
/** How much further than usual it throws the earth ahead, and how much less behind. */
const FURTHER = 0.75;
const NEARER = 1.5;
/** It digs less deep, and deepest near the end of its way. */
const SHALLOWER = 0.3;
const SLANT = 0.55;
/** Dirt flies out to the sides of its way as well, like the wings of a butterfly. */
const WINGS = 0.35;
const WING_ANGLE = 1.15;
/** Many holes have a second one in them, where a part of the shell went off a little later. */
const TWINS = 0.3;
/** The shape that a hole gets from the way in which the shot came down. */
export interface Lie {
    readonly dx: number;
    readonly dz: number;
    /** Factor for the depth. */
    readonly shallow: number;
    /** Factor for how far the changed ground reaches, and how many radii its middle lies ahead. */
    readonly reach: number;
    readonly ahead: number;
    /** Turns a distance from where it hit into one that is 1 at the edge of the hole and grows as fast as the earth gets less. */
    measure(way: number, angle: number): number;
    /** Factor for the depth at a place in the hole, given in radii from its middle. */
    slant(x: number, z: number): number;
    /** Factor for how much earth lies in a direction. */
    weight: Outline;
}
export function createLie(random: VfxRandom, { dx, dz, graze }: Furrow = { dx: 0, dz: 0, graze: 0 }): Lie {
    const heading = Math.atan2(dz, dx);
    const forward = 1 + LONGER * graze, backward = 1 + 0.12 * graze, half = 1 / (1 + NARROWER * graze);
    // How it lies in the ground is chance as well: some earth always goes to one side.
    const lean = random.next() * Math.PI * 2, leaning = random.range(0.08, 0.3) * (1 - graze);
    const isTwin = random.chance(TWINS), side = heading + random.spread(Math.PI - 2 * graze), far = random.range(0.35, 0.6);
    const twinX = far * Math.cos(side), twinZ = far * Math.sin(side), wide = random.range(0.25, 0.4), deep = isTwin ? random.range(0.25, 0.5) : 0;
    /** Distance of the edge in a direction. */
    const edge = createTable((angle) => {
        const turn = angle - heading, along = Math.cos(turn) / (Math.cos(turn) > 0 ? forward : backward), across = Math.sin(turn) / half;
        return 1 / Math.sqrt(along * along + across * across);
    });
    const fling = createTable((angle) => {
        const turn = wrap(angle - heading), ahead = Math.cos(turn), wing = Math.exp(-((Math.abs(turn) - WING_ANGLE) ** 2) / 0.18);
        return (ahead > 0 ? 1 + FURTHER * graze * ahead : 1 / (1 - NEARER * graze * ahead)) + WINGS * graze * wing;
    });
    const front = forward + 1.6 * (1 + FURTHER * graze), back = backward + 1.6 / (1 + NEARER * graze);
    return {
        dx, dz, shallow: 1 - SHALLOWER * graze, reach: (front + back) / 5.2, ahead: (front - back) / 2,
        measure(way, angle) {
            const rim = edge(angle);
            return way < rim ? way / rim : 1 + (way - rim) / fling(angle);
        },
        slant(x, z) {
            const away = deep && 1 - ((x - twinX) ** 2 + (z - twinZ) ** 2) / (wide * wide);
            return 1 + SLANT * graze * (x * dx + z * dz) + deep * Math.max(0, away);
        },
        weight: createTable((angle) => Math.max(0.12, 1 + 0.75 * graze * Math.cos(angle - heading) + leaning * Math.cos(angle - lean))),
    };
}
/** The same angle between -PI and PI. */
function wrap(angle: number): number {
    return angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2));
}
