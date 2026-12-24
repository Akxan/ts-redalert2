import { Surface } from "../core/GroundModel";
import { pickPlace } from "../weather/places";
import type { SingleName } from "./levels";
import type { SoundTools } from "./SoundTools";
import { ramp } from "./WeatherSound";
/** Share of the view, around its middle, in which small water is heard. */
const MIDDLE = 0.6;
/** World units from the water up to which a place leads to it, steps on the way there, and how close they have to come. */
const FAR = 1100, STEPS = 3, CLOSE = 40;
/** World units over which the direction of a bank is measured. */
const PROBE = 60;
/** Seconds between two waves on a still day and in a storm, and until the next look when no bank was found. */
const STILL = 2.4, STORMY = 0.8, NEXT_LOOK = 0.25;
/** Speeds of the wind at which waves begin to topple, and at which all do that meet the bank. */
const BREEZE = 110, STORM = 420;
/** Seconds between the calls of a frog. */
const CALLS = [5, 26] as const;
/** World units towards the land from the water's edge, where frogs sit and where the ground is told apart. */
const ASHORE = 45;
interface Bank {
    x: number;
    z: number;
    /** Towards the water. */
    nx: number;
    nz: number;
}
/** Single waves at the banks near the middle of the view: they lap at earth and stones, run up the sand or topple in the wind. And a frog now and then. */
export class Lapping {
    private pause = STILL;
    private call: number = CALLS[1];
    constructor(private tools: SoundTools) { }
    /**
     * @param seconds Match time
     * @param frogs How much they are in the mood, 0 = there are none
     */
    update(seconds: number, frogs: number): void {
        const { voices, ctx: { water: { shore }, wind, random, ground } } = this.tools;
        this.call -= seconds * Math.min(1, frogs);
        if (!shore || (this.pause -= seconds) > 0) {
            return;
        }
        const bank = this.findBank(shore.distanceAt), force = ramp(Math.hypot(wind.x, wind.z), BREEZE, STORM);
        this.pause = bank ? (STILL + (STORMY - STILL) * force) * random.range(0.6, 1.5) : NEXT_LOOK;
        if (bank) {
            this.lap(bank, force);
            if (this.call <= 0 && frogs > 0) {
                this.call = random.range(...CALLS);
                voices.play("frogCall", { x: bank.x, y: ground.groundY(bank.x, bank.z), z: bank.z }, random.range(0.55, 1), { delay: random.range(0.3, 1.5) });
            }
        }
    }
    private lap({ x, z, nx, nz }: Bank, force: number): void {
        const { voices, ctx: { ground, wind, random } } = this.tools, speed = Math.hypot(wind.x, wind.z);
        const place = { x, y: ground.groundY(x, z), z };
        // The wind blows the waves at one bank and away from the other.
        const facing = speed > 1 ? -(wind.x * nx + wind.z * nz) / speed : 0, isRough = random.chance(force * ramp(facing, -0.3, 0.5));
        const isSand = ground.surfaceAt(x - nx * ASHORE, z - nz * ASHORE) === Surface.Sand;
        const name: SingleName = isRough ? "lapWind" : isSand && random.chance(0.75) ? "lapSand" : "lapBank";
        voices.play(name, place, (0.6 + 0.4 * force) * random.range(0.7, 1.1) * (1 - 0.35 * Math.max(0, -facing) * force));
    }
    /** Goes from somewhere in the view to the water's edge. */
    private findBank(distanceAt: (x: number, z: number) => number): Bank | undefined {
        const { view, random } = this.tools.ctx;
        let { x, z } = pickPlace(view, random, MIDDLE);
        for (let i = 0; i < STEPS; i++) {
            const way = distanceAt(x, z), dx = distanceAt(x + PROBE, z) - distanceAt(x - PROBE, z), dz = distanceAt(x, z + PROBE) - distanceAt(x, z - PROBE);
            const slope = Math.hypot(dx, dz);
            if (!(Math.abs(way) < FAR && slope > 1)) {
                return undefined;
            }
            const nx = dx / slope, nz = dz / slope;
            x -= nx * way;
            z -= nz * way;
            if (Math.abs(way) < CLOSE) {
                return { x, z, nx, nz };
            }
        }
        return undefined;
    }
}
