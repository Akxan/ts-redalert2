import { viewFrame } from "../core/ViewFrame";
import type { VfxRandom } from "../core/VfxRandom";
import { airField } from "./AirField";
import { flameWind } from "./FlameWind";
/** A front this strong tears flames off. */
const TEARING = 0.2;
/** Fires up to this size go out in the strongest front. 1 = a burning tank. */
const BLOWN_OUT = 0.42;
/** Seconds without flames, and until the flare that follows is over. */
const TORN_SECONDS = 0.34;
const FLARE_SECONDS = 1.1;
const FLARE = 0.7;
/** Seconds after which a fire can be blown out: what an explosion sets on fire lives through its front. */
const NEW_SECONDS = 0.7;
/** World units per second: from here on wind makes a fire roar, at the second speed with its full force. */
const ROAR = [350, 1500] as const;
const ROARING = 0.45;
/** Fires smaller than this flicker in such a wind, and go out at the end. */
const LITTLE = 0.22;
/**
 * What the air does to one fire in the 3D view. The front of an explosion tears its flames off: a small one stays out, a big one catches
 * again a moment later and flares up. Wind makes it roar.
 */
export class Fanning {
    /** Share of the flames that are there, 1 = in still air. */
    flames = 1;
    /** 0..1, how hard the wind blows into it, and that wind in world units per second. */
    roar = 0;
    windX = 0;
    windZ = 0;
    /** True in the one frame in which torn off flames come back: sparks fly. */
    isCatching = false;
    private age = 0;
    private torn = 0;
    private flare = 0;
    private shock = 0;
    /**
     * @param size 1 = a burning tank
     * @returns False when it has been blown out for good
     */
    update(dt: number, x: number, y: number, z: number, size: number, random: VfxRandom): boolean {
        this.isCatching = false;
        if (!viewFrame.isSolid) {
            this.flames = 1;
            this.roar = this.windX = this.windZ = 0;
            return true;
        }
        this.age += dt;
        const air = flameWind.at(x, y, z), shock = this.age < NEW_SECONDS || airField.isCalm(x, z) ? 0 : airField.shockAt(x, y + 30, z);
        if (shock > TEARING && this.shock <= TEARING) {
            if (size * random.range(0.7, 1.3) < BLOWN_OUT * shock) {
                return false;
            }
            this.torn = TORN_SECONDS * Math.min(1, 0.4 + shock);
            this.flare = 0;
        }
        this.shock = shock;
        if (this.torn > 0) {
            this.torn -= dt;
            if (this.torn <= 0) {
                this.flare = 1;
                this.isCatching = true;
            }
        }
        else {
            this.flare = Math.max(0, this.flare - dt / FLARE_SECONDS);
        }
        this.windX = air.x;
        this.windZ = air.z;
        const roar = Math.min(1, Math.max(0, (Math.hypot(air.x, air.z) - ROAR[0]) / (ROAR[1] - ROAR[0])));
        this.roar += (roar - this.roar) * (1 - Math.exp(-dt / 0.25));
        if (roar > 0.6 && size < LITTLE && random.chance(roar * 0.5 * dt)) {
            return false;
        }
        const goal = this.torn > 0 ? 0.05 : (size < LITTLE ? 1 - 0.5 * this.roar : 1 + ROARING * this.roar) + FLARE * this.flare;
        this.flames += (goal - this.flames) * (1 - Math.exp(-dt / (goal < this.flames ? 0.05 : 0.12)));
        return true;
    }
}
