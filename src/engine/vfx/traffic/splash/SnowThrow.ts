import type { Footing } from "../Footing";
import type { Mover } from "../Mover";
import { Puff, type TrafficKit } from "../TrafficKit";
import { Drive } from "../UnitProfile";
import type { SplashKit } from "./SplashKit";
import { isThawing } from "./underfoot";
const STEP = 32;
const FAST = 700;
/** World units between two heaps in front of a hull. */
const PLOUGH_STEP = 40;
/** Slower than this a hull only presses the snow down. */
const PLOUGHING = 130;
/** Degrees per second at which a vehicle slides sideways through the snow. */
const SHARP = 200;
const SIDES = [-1, 1];
/** Dry snow around tracks and wheels: powder that hangs in the wind, pressed lumps, and the heap in front of the hull. */
export class SnowThrow {
    constructor(private kit: TrafficKit, private splash: SplashKit) { }
    update(mover: Mover): void {
        const { ctx } = this.kit;
        if (isThawing(ctx) || (!ctx.ground.isSnowy && ctx.weather.snow < 0.2)) {
            return;
        }
        if (mover.stopped) {
            this.brake(mover);
        }
        const { way, fromX, fromZ } = mover;
        for (let mark = way.first(STEP); mark <= way.last(STEP); mark++) {
            const share = way.share(mark, STEP);
            this.throwBack(mover, fromX + (mover.x - fromX) * share, fromZ + (mover.z - fromZ) * share, SIDES[mark & 1]);
        }
        for (let mark = way.first(PLOUGH_STEP); mark <= way.last(PLOUGH_STEP); mark++) {
            const share = way.share(mark, PLOUGH_STEP);
            this.plough(mover, fromX + (mover.x - fromX) * share, fromZ + (mover.z - fromZ) * share, mark);
        }
    }
    private throwBack(mover: Mover, x: number, z: number, side: number): void {
        const { kit, splash } = this;
        const { random, particles } = kit.ctx;
        const { dirX, dirZ, speed, turn, clock, traction: { slip, violence }, unit: { profile } } = mover;
        const outX = -dirZ * side;
        const outZ = dirX * side;
        x += outX * profile.side * 0.72 - dirX * profile.rear * 0.85;
        z += outZ * profile.side * 0.72 - dirZ * profile.rear * 0.85;
        const footing = kit.footing.read(x, mover.y, z);
        if (!footing.snow) {
            return;
        }
        const fast = Math.min(1.25, speed / FAST);
        const sliding = Math.min(1, turn.length / Math.max(0.001, clock.length) / SHARP);
        // Tracks that spin or slide dig deeper than those that roll.
        const effort = Math.min(1.8, fast * violence + (mover.revving > 0 ? 0.7 : 0) + sliding * 0.6);
        const amount = effort * (0.4 + 0.6 * profile.heft);
        const back = 0.1 * speed + (mover.revving > 0 ? 130 : 0) + 160 * Math.max(0, slip);
        for (let i = kit.amount(amount * 0.7); i > 0; i--) {
            kit.puff(footing, random.chance(0.6) ? Puff.Big : Puff.Usual, x, z,
                outX * (40 + 60 * sliding) - dirX * back, outZ * (40 + 60 * sliding) - dirZ * back, 50 + 55 * effort);
        }
        splash.glitter(amount, x, footing.y + 22, z, 34, outX * 40 - dirX * speed * 0.05, outZ * 40 - dirZ * speed * 0.05);
        if (profile.drive === Drive.Tracks) {
            for (let i = kit.amount(amount * 0.55); i > 0; i--) {
                particles.spawn(splash.slab, x + random.spread(14), footing.y + 8, z + random.spread(14),
                    outX * random.range(0, 70) - dirX * random.range(0.1, 0.45) * speed, random.range(120, 260) * (0.5 + 0.5 * effort),
                    outZ * random.range(0, 70) - dirZ * random.range(0.1, 0.45) * speed);
            }
        }
    }
    /** Deep snow piles up in front of the hull and falls off to both sides. */
    private plough(mover: Mover, x: number, z: number, mark: number): void {
        const { kit, splash } = this;
        const { ctx } = kit;
        const { dirX, dirZ, speed, vx, vz, unit: { profile } } = mover;
        if (speed < PLOUGHING) {
            return;
        }
        const across = ((((mark * 7) % 5) - 2) / 2) * profile.side * 0.85;
        x += dirX * profile.front * 0.95 - dirZ * across;
        z += dirZ * profile.front * 0.95 + dirX * across;
        const footing = kit.footing.read(x, mover.y, z);
        const depth = footing.snow && !footing.onDeck ? ctx.terrain.snowAt(x, z) * (ctx.ground.isSnowy ? 1 : ctx.weather.snow) : 0;
        const amount = depth * (0.35 + 0.65 * profile.heft) * Math.min(1, speed / 400);
        if (depth < 0.55 || !kit.amount(amount)) {
            return;
        }
        const out = (across / profile.side) * 90;
        ctx.particles.spawn(splash.roll, x, footing.y, z, vx * 0.95 - dirZ * out, 0, vz * 0.95 + dirX * out, 1, footing.row, 0.7 + 0.4 * profile.heft);
        this.crumble(footing, x, z, vx * 0.7 - dirZ * out, vz * 0.7 + dirX * out, amount);
    }
    private crumble(footing: Footing, x: number, z: number, vx: number, vz: number, amount: number): void {
        this.kit.clods(this.kit.amount(amount * 0.8), footing, x, z, vx, vz, 120);
        this.splash.glitter(amount * 0.5, x, footing.y + 14, z, 20, vx * 0.4, vz * 0.4);
    }
    /** The locked tracks push a wave of snow ahead. */
    private brake(mover: Mover): void {
        const { kit, splash } = this;
        const { random } = kit.ctx;
        const { dirX, dirZ, lastSpeed, unit: { profile } } = mover;
        const force = Math.min(1.2, lastSpeed / FAST) * (0.4 + 0.6 * profile.heft);
        for (const side of SIDES) {
            const x = mover.x + dirX * profile.front * 0.8 - dirZ * profile.side * 0.7 * side;
            const z = mover.z + dirZ * profile.front * 0.8 + dirX * profile.side * 0.7 * side;
            const footing = kit.footing.read(x, mover.y, z);
            if (!footing.snow) {
                continue;
            }
            for (let i = kit.amount(force * 3); i > 0; i--) {
                const out = random.range(0, 80) * side;
                kit.puff(footing, Puff.Big, x, z, dirX * lastSpeed * 0.4 - dirZ * out, dirZ * lastSpeed * 0.4 + dirX * out, 90 * force);
            }
            splash.glitter(force * 5, x, footing.y + 20, z, 40, dirX * lastSpeed * 0.3, dirZ * lastSpeed * 0.3);
        }
    }
}
