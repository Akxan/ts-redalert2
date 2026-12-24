import { RAMPS } from "../core/VfxPalette";
import { hash } from "./beams";
import type { Point } from "./ScreenLine";
import type { Act, Stage } from "./Stage";
import { strokeBeside } from "./strokeShapes";
import { getCraterNearer, getSurfaceY } from "./surface";
import type { ObjectShape } from "./weaponEnergy";
const { ink, red } = RAMPS;
const THREADS = 180;
/** Pixels that a thread falls. */
const HEIGHT = 74;
const CLOSE_SECONDS = 1.1;
/** Red and black threads of energy that rain down around a place and close in on it. */
export class CurtainFall implements Act {
    private age = 0;
    /** @param from Radius in world units at the beginning */
    constructor(private center: Point, private from: number, private to: number) { }
    play({ ctx, front, detail }: Stage, dt: number): boolean {
        this.age += dt;
        const progress = this.age / CLOSE_SECONDS;
        if (progress >= 1) {
            return false;
        }
        const { x, y, z } = this.center;
        const radius = this.from + (this.to - this.from) * progress * (2 - progress);
        const threads = Math.ceil(THREADS * (0.3 + 0.7 * detail));
        for (let thread = 0; thread < threads; thread++) {
            // They start one after the other, and not again when there is no time left to come down.
            const fall = this.age * (1.5 + hash(thread, 1)) - hash(thread, 2) * 0.7;
            const flight = fall - Math.floor(fall);
            if (fall < 0 || progress + (1 - flight) * 0.4 > 1.1) {
                continue;
            }
            const seed = thread + Math.floor(fall) * 211;
            const angle = hash(seed, 3) * Math.PI * 2;
            const reach = radius * (0.9 + hash(seed, 4) * 0.2);
            const base = { x: x + Math.cos(angle) * reach, y, z: z + Math.sin(angle) * reach };
            base.y = getSurfaceY(ctx, base.x, base.z, y);
            const nearer = 5 + getCraterNearer(ctx, base.x, base.y, base.z);
            const head = HEIGHT * (1 - flight * flight);
            const tail = Math.min(HEIGHT, head + 12 + hash(seed, 5) * 26);
            const isBlack = hash(seed, 6) < 0.45;
            strokeBeside(front, base, 0, head, 0, tail, isBlack ? 2 : 1, isBlack ? ink[0] : red[3], 1, nearer, 0.2);
            if (!isBlack) {
                strokeBeside(front, base, 0, head, 0, head + 4, 1, red[5], 1, nearer + 1);
            }
            if (flight > 0.86) {
                // It splashes on the ground.
                const spread = 1 + (flight - 0.86) * 36;
                strokeBeside(front, base, -spread, 1, -spread, 1, 1, red[4], 1, nearer + 1);
                strokeBeside(front, base, spread, 1, spread, 1, 1, isBlack ? ink[0] : red[5], 1, nearer + 1);
            }
        }
        return true;
    }
}
const GLINT_PERIOD = 1.5;
const GLINT_SECONDS = 0.32;
/** Light that runs over something made of iron, and small black sparks at its edge. */
export function strokeGuard({ front, beat }: Stage, base: Point, { width, height }: ObjectShape, time: number, salt: number): void {
    const phase = (time + hash(salt) * GLINT_PERIOD) % GLINT_PERIOD;
    const a = width / 2;
    const b = height / 2;
    if (phase < GLINT_SECONDS) {
        // Slanting lines, cut off where the outline of the object ends.
        const middle = -a - b + (phase / GLINT_SECONDS) * (width + height);
        for (const [offset, line, color] of [[-3, 1, red[4]], [0, 2, red[5]], [2, 1, 0xffffff]] as const) {
            const shift = middle + offset;
            const p = (shift / (a * a)) / (1 / (a * a) + 1 / (b * b));
            const root = p * p - (shift * shift / (a * a) - 1) / (1 / (a * a) + 1 / (b * b));
            if (root > 0) {
                const reach = Math.sqrt(root) * 0.9;
                strokeBeside(front, base, shift + reach - p, b + reach - p, shift - reach - p, b - reach - p, line, color);
            }
        }
    }
    for (let i = 0; i < 2; i++) {
        const seed = beat * 3 + i * 71 + salt;
        const angle = hash(seed, 1) * Math.PI * 2;
        const right = Math.cos(angle) * a;
        const up = b + Math.sin(angle) * b;
        strokeBeside(front, base, right, up, right + 2, up + 2, 1, hash(seed, 2) > 0.5 ? ink[0] : red[3]);
    }
}
