import type { Footing } from "./Footing";
import type { Mover } from "./Mover";
import type { TrafficKit } from "./TrafficKit";
import { Drive } from "./UnitProfile";
import { BowSplash } from "./splash/BowSplash";
/** World units between two pieces of a wave. */
const WAVE_STEP = 46;
const FOAM_STEP = 64;
/** Speed of a wave to the side compared with the ship: the arms open by about 15 degrees. */
const SPREAD = 0.27;
/** Slower than this a hull parts the water without a wave. */
const SLOW = 90;
const FAST = 700;
const RING_SECONDS = 1.7;
/** World units between two places along a hull where water runs off it. */
const HULL_STEP = 62;
/** World units per second of the waves that something pushes aside when it comes up. */
const SWELL = 130;
/** World units per second of loose foam. */
const DRIFT = 30;
const SIDES = [-1, 1];
/** Bow wave, foam along the hull and the wake that opens behind everything that swims. */
export class Wake {
    private bowSplash: BowSplash;
    constructor(private kit: TrafficKit) {
        this.bowSplash = new BowSplash(kit);
    }
    /**
     * @param draught 1 = a hull that cuts through the water, less for a hovercraft that only touches it
     * @param bow Width of the bow where it meets the water, compared with the whole width
     */
    update(mover: Mover, draught: number = 1, bow: number = 0.3): void {
        if (mover.stopped) {
            this.settle(mover);
        }
        const { way, unit: { profile } } = mover;
        if (!way.length || mover.speed < SLOW) {
            return;
        }
        const { speed } = mover;
        const fast = Math.min(1.2, speed / FAST);
        const lifeScale = (0.7 + 0.5 * profile.heft) * draught;
        for (let mark = way.first(WAVE_STEP); mark <= way.last(WAVE_STEP); mark++) {
            const share = way.share(mark, WAVE_STEP);
            const x = mover.fromX + (mover.x - mover.fromX) * share;
            const z = mover.fromZ + (mover.z - mover.fromZ) * share;
            for (const side of SIDES) {
                // The bow wave, and every other time a weaker one from the stern.
                this.wave(mover, x, z, profile.front * 0.86, profile.side * bow, side, lifeScale);
                if (mark & 1) {
                    this.wave(mover, x, z, -profile.rear * 0.8, profile.side * 0.8, side, lifeScale * 0.7);
                }
            }
        }
        for (let mark = way.first(FOAM_STEP); mark <= way.last(FOAM_STEP); mark++) {
            const { random } = this.kit.ctx;
            const side = mark & 1 ? 1 : -1;
            const along = mark % 3 ? random.range(-0.2, 0.7) * profile.front : -profile.rear * random.range(0.9, 1.1);
            const across = (mark % 3 ? 1 : random.next() * 0.7) * profile.side * side;
            if (this.kit.amount(0.5 + fast * 0.5)) {
                this.foam(mover, along, across, side * DRIFT);
            }
        }
        this.bowSplash.update(mover, draught, bow);
    }
    /** The water that a hull touches at this place, if there is any. */
    private waterAt(mover: Mover, x: number, z: number): Footing | undefined {
        const footing = this.kit.footing.read(x, mover.y, z);
        return footing.deep ? footing : undefined;
    }
    private wave(mover: Mover, x: number, z: number, along: number, across: number, side: number, lifeScale: number): void {
        const { dirX, dirZ, speed } = mover;
        const outX = -dirZ * side;
        const outZ = dirX * side;
        x += dirX * along + outX * across;
        z += dirZ * along + outZ * across;
        const water = this.waterAt(mover, x, z);
        if (water) {
            this.kit.crest(water, x, z, outX * SPREAD - dirX, outZ * SPREAD - dirZ, outX * speed * SPREAD, outZ * speed * SPREAD, lifeScale);
        }
    }
    /** @param push World units per second to the right of the hull, negative to the left */
    private foam(mover: Mover, along: number, across: number, push: number, lifeScale: number = 1): void {
        const { kit } = this;
        const { dirX, dirZ } = mover;
        const x = mover.x + dirX * along - dirZ * across;
        const z = mover.z + dirZ * along + dirX * across;
        const water = this.waterAt(mover, x, z);
        if (water) {
            kit.float(kit.foam, water, x, z, -dirZ * push + mover.vx * 0.12, dirX * push + mover.vz * 0.12, lifeScale);
        }
    }
    /** The water swings on for a moment when a ship stops. */
    private settle(mover: Mover): void {
        const water = this.waterAt(mover, mover.x, mover.z);
        if (water) {
            this.kit.float(this.kit.bigRing, water, mover.x, mover.z);
        }
    }
    /** An animal at the surface. */
    paddle(mover: Mover): void {
        const { kit } = this;
        const { clock, unit: { profile } } = mover;
        const step = mover.moving ? RING_SECONDS / 5 : RING_SECONDS;
        for (let mark = clock.first(step); mark <= clock.last(step); mark++) {
            kit.ripple(kit.footing.read(mover.x, mover.y, mover.z), mover.x, mover.z);
            if (mover.moving) {
                this.foam(mover, -profile.rear * 0.5, 0, mark & 1 ? DRIFT : -DRIFT);
            }
        }
    }
    /** Something comes up and the water runs off it, or it goes down and the sea closes above it. */
    breach(mover: Mover, rising: boolean): void {
        const { kit } = this;
        const { x, z, unit: { profile: { drive, front, rear, side } } } = mover;
        const water = this.waterAt(mover, x, z);
        if (!water) {
            return;
        }
        kit.ctx.signals.splash.emit({ x, y: water.y, z, size: (rising ? 2 : 1) * Math.min(1, side / 60) });
        if (drive === Drive.Fins) {
            kit.float(kit.plop, water, x, z);
            kit.ripple(water, x, z);
            this.foam(mover, 0, 0, 0);
            return;
        }
        if (!rising) {
            kit.float(kit.wash, water, x, z);
        }
        for (let along = HULL_STEP / 2 - rear; along < front; along += HULL_STEP) {
            // Narrow at both ends.
            const across = side * Math.sqrt(1 - (along / (along < 0 ? rear : front)) ** 2);
            for (const out of SIDES) {
                this.partWater(mover, along, across, out, rising);
            }
        }
    }
    private partWater(mover: Mover, along: number, across: number, side: number, rising: boolean): void {
        const { kit } = this;
        const { random } = kit.ctx;
        const { dirX, dirZ } = mover;
        if (kit.amount(1)) {
            this.foam(mover, along + random.spread(HULL_STEP / 2), across * side * (rising ? 1 : random.range(0.1, 1)),
                (rising ? 3 : -1) * DRIFT * side, random.range(1, 1.7));
        }
        const outX = -dirZ * side;
        const outZ = dirX * side;
        const x = mover.x + dirX * along + outX * across;
        const z = mover.z + dirZ * along + outZ * across;
        const water = this.waterAt(mover, x, z);
        if (!water) {
            return;
        }
        const speed = rising ? SWELL : -DRIFT;
        kit.crest(water, x, z, dirX, dirZ, outX * speed, outZ * speed);
        if (rising) {
            if (kit.amount(0.6)) {
                kit.sheet(water, x, z, outX, outZ);
            }
            kit.drops(kit.amount(2), water, x, z, outX * 90, outZ * 90, 240);
        }
    }
}
