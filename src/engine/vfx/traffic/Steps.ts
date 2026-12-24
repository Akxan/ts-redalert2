import { Surface } from "../core/GroundModel";
import type { Mover } from "./Mover";
import type { Splashes } from "./splash/Splashes";
import { STEP_WEAR } from "../terrain/turf/turfRules";
import { Puff, type TrafficKit } from "./TrafficKit";
import { Drive } from "./UnitProfile";
interface Gait {
    /** World units from one print to the next. */
    stride: number;
    /** Distance of the prints from the middle of the way. */
    aside: number;
}
const GAITS: Partial<Record<Drive, Gait>> = {
    [Drive.Boots]: { stride: 58, aside: 10 },
    [Drive.Jetpack]: { stride: 58, aside: 10 },
    [Drive.Paws]: { stride: 38, aside: 7 },
    [Drive.Legs]: { stride: 42, aside: 38 },
};
/** Seconds until a print is blown over, trampled or washed away. */
const SNOW_SECONDS = 45;
const SOFT_SECONDS = 25;
const MUD_SECONDS = 60;
/** Faster than this is running. */
const RUN = 420;
/** World units of swimming between two rings. */
const STROKE = 74;
/** Half the length and width of what somebody who crawls drags through soft ground, in world units, and of a boot. */
const FURROW = [36, 13] as const;
const BOOT = [10, 5] as const;
/** The same of the grass that a step wears down: nobody sets his foot exactly where the last one has been. */
const TRODDEN = [14, 20] as const;
/** Strength with which a boot sinks into mud: deep enough for water to run into the print. */
const TREAD = 2.4;
/** Whoever walks: foot prints left and right, a little dust, splashes in puddles. */
export class Steps {
    constructor(private kit: TrafficKit, private splashes: Splashes) { }
    update(mover: Mover): void {
        const { way, unit } = mover;
        const { stride, aside } = GAITS[unit.profile.drive]!;
        const length = Math.hypot(mover.x - mover.fromX, mover.z - mover.fromZ);
        if (!length) {
            return;
        }
        const dirX = (mover.x - mover.fromX) / length;
        const dirZ = (mover.z - mover.fromZ) / length;
        for (let mark = way.first(stride); mark <= way.last(stride); mark++) {
            const share = way.share(mark, stride);
            const side = mark & 1;
            const offset = side ? aside : -aside;
            this.step(mover, side, 2 * stride, dirX, dirZ,
                mover.fromX + (mover.x - mover.fromX) * share - dirZ * offset,
                mover.fromZ + (mover.z - mover.fromZ) * share + dirX * offset);
        }
        for (let mark = way.first(STROKE); mark <= way.last(STROKE); mark++) {
            this.swim(mover, dirX, dirZ);
        }
    }
    private step(mover: Mover, side: number, spacing: number, dirX: number, dirZ: number, x: number, z: number): void {
        const { kit } = this;
        const footing = kit.footing.read(x, mover.y, z);
        this.splashes.step(mover, footing, side, x, z, dirX, dirZ);
        if (footing.flooded) {
            mover.soles.touch(side, footing, spacing);
            if (footing.deep) {
                kit.plunge(mover, footing, x, z, 0.3);
            }
            return;
        }
        const { crawling, profile: { drive } } = mover.unit;
        if (crawling) {
            const pressure = footing.pressureAt(x, z, mover.y);
            if (pressure) {
                kit.ctx.terrain.press(x, z, dirX, dirZ, ...FURROW, 0.45 * pressure);
            }
        }
        else if (footing.snow || footing.surface === Surface.Sand || footing.mud > 0.15) {
            const sole = this.splashes.feet.getPrint(drive, footing);
            if (footing.snow) {
                kit.prints.addInSnow(sole, footing.printRow, x, footing.y, z, dirX, dirZ, SNOW_SECONDS);
            }
            else {
                kit.prints.add(sole, footing.printRow, x, footing.y, z, dirX, dirZ, footing.muddy ? MUD_SECONDS : SOFT_SECONDS, 0.8);
            }
            if (footing.muddy) {
                kit.ctx.terrain.press(x, z, dirX, dirZ, ...BOOT, TREAD * footing.mud);
            }
        }
        if (footing.surface === Surface.Grass || footing.surface === Surface.Soil) {
            // Where many walk a path appears. A thin meadow counts as earth already and wears off all the same.
            kit.ctx.terrain.wearTurf(x, z, dirX, dirZ, ...TRODDEN, STEP_WEAR);
        }
        kit.smear(mover.soles, side, spacing, crawling ? kit.sprites.tyre : kit.sprites.stain, footing, x, z, dirX, dirZ);
        const kick = mover.speed > RUN ? 0.9 : 0.28;
        if (footing.dust && kit.amount(footing.dust * kick)) {
            kit.puff(footing, Puff.Small, x, z, dirX * mover.speed * 0.1, dirZ * mover.speed * 0.1, 20);
        }
        else if (footing.muddy) {
            // Hides the soles for a moment, as if they had sunk in.
            if (kit.amount(0.4 + 0.5 * footing.mud)) {
                kit.float(kit.plop, footing, x, z);
            }
            kit.drops(kit.amount(kick * 1.5), footing, x, z, -dirX * 60, -dirZ * 60, 130);
        }
        else if (footing.wet > 0.6 && !footing.snow && kit.amount(0.3)) {
            kit.drops(1, footing, x, z, -dirX * 40, -dirZ * 40, 110);
        }
    }
    private swim(mover: Mover, dirX: number, dirZ: number): void {
        const { kit } = this;
        const footing = kit.footing.read(mover.x, mover.y, mover.z);
        if (!footing.water) {
            return;
        }
        kit.ripple(footing, mover.x, mover.z);
        for (const side of [-1, 1]) {
            kit.crest(footing, mover.x - dirZ * 16 * side, mover.z + dirX * 16 * side, -dirX - dirZ * side * 0.5, -dirZ + dirX * side * 0.5,
                -dirZ * side * 60, dirX * side * 60, 0.6);
        }
        kit.drops(kit.amount(1), footing, mover.x + dirX * 20, mover.z + dirZ * 20, dirX * 60, dirZ * 60, 130);
    }
}
