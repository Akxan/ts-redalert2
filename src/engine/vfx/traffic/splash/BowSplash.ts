import type { Mover } from "../Mover";
import type { TrafficKit } from "../TrafficKit";
import { Matter } from "./Landings";
import type { Aim } from "./SplashKit";
import { getForce } from "./splashPhysics";
/** World units between two ribs of the sheet, which leave the bow to the left and to the right in turns. */
const STEP = 24;
const PIECES = 4;
/** Weaker than this a bow only makes waves. */
const SHEET = 0.25;
/** Share of the speed of the ship that the water takes on, so that the sheet stays at the bow. */
const DRAG = 0.6;
/** Part of the front half of a hull that throws water. */
const SHOULDER = 0.55;
const SEA = 40;
const SIDES = [-1, 1];
/** The curved sheets that a bow throws up at speed. */
export class BowSplash {
    private aim: Aim = { outX: 0, outZ: 0, alongX: 0, alongZ: 0 };
    constructor(private kit: TrafficKit) { }
    /** `draught` and `bow` as in `Wake`. */
    update(mover: Mover, draught: number, bow: number): void {
        const { kit, aim } = this;
        const { way, dirX, dirZ, speed, unit: { profile } } = mover;
        const force = getForce(speed, profile.heft, SEA) * draught;
        if (force < SHEET) {
            return;
        }
        aim.alongX = dirX * speed * DRAG;
        aim.alongZ = dirZ * speed * DRAG;
        for (let mark = way.first(STEP); mark <= way.last(STEP); mark++) {
            const side = SIDES[mark & 1];
            // Most of it at the stem, where the hull is still narrow.
            const back = kit.ctx.random.next() ** 2;
            const along = profile.front * (0.95 - SHOULDER * back);
            const across = profile.side * (bow + (1 - bow) * back) * side;
            const x = mover.x + dirX * along - dirZ * across;
            const z = mover.z + dirZ * along + dirX * across;
            const water = kit.footing.read(x, mover.y, z);
            if (water.deep) {
                aim.outX = -dirZ * side;
                aim.outZ = dirX * side;
                const local = force * (1 - 0.45 * back);
                kit.splash.fling(Matter.Water, PIECES * local ** 2, x, water.y, z, aim, local, water.waterRow);
            }
        }
    }
}
