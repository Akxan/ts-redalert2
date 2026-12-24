import type { VfxRandom } from '../../core/VfxRandom';
import { createPebble } from './breakWall';
import type { Stone } from './Stone';
/** Work of a shot that throws stones as far as a bomb does, and what more than that can add. */
const BOMB = 350, MOST_VIGOR = 1.7;
/** How many stones the weakest shell throws out, and how many more a bomb. */
const COUNT = [6, 19] as const;
/** World units per second at which they fly off, in the same way, and how unlike they are in that. A bomb throws some of them four cells far. */
const SPEED = [235, 400] as const, UNLIKE = [0.5, 1.2] as const;
/** Radians to both sides, and up. */
const ASIDE = 1.05, LIFT = [0.3, 1.05] as const;
/** World units across, from half a metre to a block of more than two. They are about 0.6 times as high, and grass hides 25 units of that. The higher the second number the rarer the large ones. */
const SIZE = [26, 118] as const, RARE = 1.5;
/** A stone and how it flies off. */
export interface Flight {
    readonly stone: Stone;
    readonly vx: number;
    readonly vy: number;
    readonly vz: number;
}
/** Where they come from: somewhere along a line across the way out. */
export interface FlingSource {
    readonly x: number;
    readonly z: number;
    readonly low: number;
    readonly high: number;
    /** Out of the rock, of length 1. */
    readonly outX: number;
    readonly outZ: number;
    /** World units to both sides of the place. */
    readonly wide: number;
}
/**
 * Stones that a hit on rock throws into the open. The stronger the shell, the more of them and the further: a tank leaves some
 * right in front of the wall, a bomb strews the whole meadow.
 * @param power Work of the shot, see `TerrainBreachEvent`
 * @param share Of the usual number of stones
 */
export function flingStones({ x, z, low, high, outX, outZ, wide }: FlingSource, power: number, share: number, random: VfxRandom): Flight[] {
    const vigor = Math.min(MOST_VIGOR, Math.sqrt(Math.max(0, power) / BOMB)), count = random.round(share * (COUNT[0] + COUNT[1] * vigor));
    return Array.from({ length: count }, () => {
        const side = random.spread(wide), turn = random.spread(ASIDE), lift = random.range(...LIFT), light = random.next();
        // The large ones are rare, and slower.
        const size = SIZE[0] + (SIZE[1] - SIZE[0]) * light ** RARE, speed = (SPEED[0] + SPEED[1] * vigor) * random.range(...UNLIKE) * (1 - 0.3 * light ** RARE);
        const wayX = outX * Math.cos(turn) - outZ * Math.sin(turn), wayZ = outZ * Math.cos(turn) + outX * Math.sin(turn), ahead = speed * Math.cos(lift);
        const stone = createPebble(x - outZ * side + outX * size, low + (high - low) * random.range(0.25, 0.95), z + outX * side + outZ * size, size, random);
        return { stone, vx: wayX * ahead, vy: speed * Math.sin(lift), vz: wayZ * ahead };
    });
}
