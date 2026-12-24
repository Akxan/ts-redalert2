import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import type { House } from "./House";
/** Strips of ground that are swept per second by quality level from Minimal to Ultra. */
const RATE = [0, 0, 0, 16, 32, 40];
/** Wind that carries snow, and snow on the ground that can be carried. 0 to 1 */
const BLOWING = 0.18;
const LEAST_SNOW = 0.18;
/** A wall has to stand away from the wind at least so much. */
const FACING = 0.25;
/** World units: half the length and half the width of a strip, and how far the middle is away from the wall. */
const HALF_LENGTH = 130;
const HALF_WIDTH = 36;
const WAY = [16, 130] as const;
/** Blowing snow fills a place again, so it takes strong strokes. */
const PRESSURE = 0.9;
/** Snow that is left where the wind has done its work. */
const SWEPT = 0.35;
const EDGE = 8;
/** Only every fourth edge of a model looks away from the wind. */
const TRIES = 4;
const spot: Point = { x: 0, y: 0, z: 0 };
/** Sweeps the snow from the ground behind the walls that stand away from the wind. */
export class LeeSide {
    constructor(private readonly ctx: VfxContext) { }
    update(dt: number, houses: readonly House[]): void {
        const { ctx: { random, wind, weather: { gale, snow }, quality } } = this;
        if (gale < BLOWING || snow < LEAST_SNOW || !houses.length) {
            return;
        }
        const speed = Math.hypot(wind.x, wind.z) || 1;
        const left = Math.max(0, wind.z / speed - FACING), right = Math.max(0, wind.x / speed - FACING);
        for (let i = random.round(RATE[quality.tier] * gale * dt); i > 0; i--) {
            const house = random.pick(houses);
            if (house.isSolid) {
                this.sweepBehind(house, wind.x / speed, wind.z / speed);
            }
            else if (left + right > 0) {
                this.sweep(house, random.chance(left / (left + right)));
            }
        }
    }
    /** A model has walls on all sides. Those that stand away from the wind are found by their edges. */
    private sweepBehind(house: House, windX: number, windZ: number): void {
        const { terrain, random } = this.ctx;
        for (let i = 0; i < TRIES; i++) {
            const edge = house.pickEdge(random);
            if (!edge) {
                return;
            }
            const { x: outX, z: outZ } = house.faceOf(edge, spot);
            if (outX * windX + outZ * windZ > FACING) {
                const { x, z } = house.placeAtEdge(edge, 0, spot), out = WAY[0] + (WAY[1] - WAY[0]) * random.next() ** 2;
                if (terrain.snowAt(x + outX * out, z + outZ * out) > SWEPT) {
                    terrain.press(x + outX * out, z + outZ * out, -outZ, outX, HALF_LENGTH * random.range(0.5, 1), HALF_WIDTH, PRESSURE);
                }
                return;
            }
        }
    }
    private sweep({ corner, facade }: House, isLeft: boolean): void {
        const { terrain, random } = this.ctx;
        const { outline } = facade;
        const [from, to] = isLeft ? [outline.left + EDGE, corner - EDGE] : [corner + EDGE, outline.right - EDGE];
        if (to <= from) {
            return;
        }
        // The nearer to the wall, the more often.
        const out = WAY[0] + (WAY[1] - WAY[0]) * random.next() ** 2;
        const { x, z } = facade.placeAtFoot(random.int(from, to), spot);
        const placeX = x + (isLeft ? 0 : out), placeZ = z + (isLeft ? out : 0);
        if (terrain.snowAt(placeX, placeZ) > SWEPT) {
            terrain.press(placeX, placeZ, isLeft ? 1 : 0, isLeft ? 0 : 1, HALF_LENGTH * random.range(0.5, 1), HALF_WIDTH, PRESSURE);
        }
    }
}
