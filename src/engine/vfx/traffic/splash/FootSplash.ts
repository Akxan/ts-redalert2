import type { SpriteRef } from "../../core/SpriteBank";
import type { Footing } from "../Footing";
import type { Mover } from "../Mover";
import type { TrafficKit } from "../TrafficKit";
import { Drive } from "../UnitProfile";
import { getWaterRow } from "./HullSplash";
import { Matter } from "./Landings";
import type { Aim, SplashKit } from "./SplashKit";
import { FRESH_BLOOD } from "./underfoot";
/** Faster than this is running. */
const RUN = 420;
/** Walking machines above this weight stamp, all others trip along. */
const STAMPING = 0.5;
/** Seconds that somebody drips who came out of deep water, and out of a puddle. */
const DRENCHED = 2;
const SPLASHED = 0.7;
/** World units around a leg that the water moves with it. */
const STRIDE = 20;
/** What a single foot throws up: water, slush, blood or snow. */
export class FootSplash {
    private aim: Aim = { outX: 0, outZ: 0, alongX: 0, alongZ: 0 };
    constructor(private kit: TrafficKit, private splash: SplashKit) { }
    /** Snow keeps a deep print with a raised edge. */
    getPrint(drive: Drive, footing: Footing): SpriteRef {
        const { sprites } = this.kit;
        const { deepBoot, deepPaw } = this.splash.sprites;
        const isBoot = drive === Drive.Boots || drive === Drive.Jetpack;
        return footing.snow ? (isBoot ? deepBoot : deepPaw) : isBoot ? sprites.boot : sprites.paw;
    }
    /**
     * A foot comes down at (x, z), which `footing` has just read.
     * @param side 0 = left, 1 = right
     * @param dirX Direction of the way as a unit vector
     */
    fall(mover: Mover, footing: Footing, side: number, x: number, z: number, dirX: number, dirZ: number): void {
        const { kit, splash, aim } = this;
        const { crawling, profile: { drive, heft } } = mover.unit;
        const { speed } = mover;
        // Mostly forwards and away from the other foot.
        const out = side ? 0.6 : -0.6;
        aim.outX = dirX * 0.8 - dirZ * out;
        aim.outZ = dirZ * 0.8 + dirX * out;
        aim.alongX = dirX * speed * 0.12;
        aim.alongZ = dirZ * speed * 0.12;
        const weight = drive === Drive.Legs ? 0.5 + heft : drive === Drive.Paws ? 0.45 : crawling ? 0.5 : 0.75;
        const force = weight * (0.45 + 0.4 * Math.min(1.3, speed / RUN));
        if (footing.flooded) {
            this.wade(mover, footing, x, z, force);
        }
        else if (footing.blood > FRESH_BLOOD) {
            splash.scatter(Matter.Blood, 3 * force, x, footing.y, z, aim, force, footing.wet > 0.5 ? footing.tones.bloody : -1);
        }
        else if (footing.slush) {
            splash.scatter(Matter.Slush, 2.4 * force, x, footing.y, z, aim, force * 0.8);
        }
        else if (footing.snow) {
            kit.clods(kit.amount(1.3 * force), footing, x, z, dirX * speed * 0.3, dirZ * speed * 0.3, 60 + 150 * force);
            splash.glitter(0.9 * force, x, footing.y + 8, z, 14, dirX * speed * 0.1, dirZ * speed * 0.1);
        }
    }
    private wade(mover: Mover, footing: Footing, x: number, z: number, force: number): void {
        const { kit, splash, aim } = this;
        const { particles, random, terrain } = kit.ctx;
        const row = getWaterRow(footing, footing.puddle || 40);
        const isDeep = footing.deep;
        mover.soak(isDeep ? DRENCHED : SPLASHED, row);
        if (footing.water) {
            return;
        }
        // Not two steps look the same.
        const vigour = force * random.range(0.7, 1.25);
        if (vigour > 0.42 && kit.amount(1)) {
            particles.spawn(splash.crown, x, footing.y + 1, z, aim.alongX * 0.5, 0, aim.alongZ * 0.5, 1, row, 0.75 + 0.5 * vigour);
        }
        else if (kit.amount(0.8)) {
            kit.float(kit.plop, footing, x, z);
        }
        splash.scatter(Matter.Water, 5 * vigour ** 2 + 0.4, x, footing.y, z, aim, 0.25 + 0.55 * vigour, row);
        kit.ripple(footing, x, z);
        terrain.wade(x, z, STRIDE, vigour);
        if (isDeep) {
            particles.spawn(splash.collar, mover.x, footing.y + 1, mover.z, mover.vx * 0.5, 0, mover.vz * 0.5, 1, row);
            this.bow(mover, footing);
        }
        const { profile: { drive, heft } } = mover.unit;
        if (drive === Drive.Legs && heft > STAMPING) {
            particles.spawn(splash.gush, x, footing.y, z, 0, 0, 0, 1, row, 1.2);
            splash.fling(Matter.Water, 6 * heft, x, footing.y, z, aim, 0.7 * heft, row);
            kit.ripple(footing, x, z, true);
        }
    }
    /** Small waves that run off both legs. */
    private bow({ x, z, vx, vz, speed }: Mover, footing: Footing): void {
        if (speed < 60) {
            return;
        }
        const dirX = vx / speed;
        const dirZ = vz / speed;
        for (const side of [-1, 1]) {
            const outX = -dirZ * side;
            const outZ = dirX * side;
            this.kit.crest(footing, x + outX * 12, z + outZ * 12, outX * 0.6 - dirX, outZ * 0.6 - dirZ, outX * 70, outZ * 70, 0.55);
        }
    }
}
