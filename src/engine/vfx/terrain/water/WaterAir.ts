import * as THREE from "three";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import type { WeatherState } from "../../core/VfxSignals";
import type { ViewWindow } from "../../core/ViewWindow";
import { toPlace } from "../../weather/places";
import { landAir } from "../paint/LandAir";
/** Seconds until the water has followed the wind. */
const FOLLOW_SECONDS = 4;
/** Wind in world units per second that begins to ruffle still water, and wind in which every gust is seen. */
const RUFFLING = [18, 190] as const;
/** Wind in which the crests begin to break into rows of foam, and wind that covers the water with them. */
const TEARING = [330, 860] as const;
/** Seconds in which the foot of a tornado grows and fades on the water. */
const WHIRL_SECONDS = 1.2;
/** What the weather tells besides: the fronts of its gusts as values for a shader (see `GUST_FRONTS`), and a tornado. */
type Blowing = WeatherState & {
    fronts?: { uNoise: THREE.IUniform<THREE.Texture>; uGusts: THREE.IUniform<THREE.Texture>; uGustWay: THREE.IUniform<THREE.Vector4> };
    whirl?: { x: number; z: number; radius: number; strength: number };
};
const soft = (value: number, [from, to]: readonly [number, number]) => {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
};
/** What the air does to open water: values for its shader, see `WATER_AIR`. The rotors and the blasts are those of `landAir`. */
export class WaterAir {
    readonly uniforms = {
        uGustNoise: { value: null as THREE.Texture | null },
        uGusts: { value: null as THREE.Texture | null },
        uGustWay: { value: new THREE.Vector4() },
        /** How well gusts are seen, and how much foam the wind draws out, both 0..1. */
        uGale: { value: new THREE.Vector2() },
        /** Middle of a tornado on the ground, its reach and its strength 0..1. */
        uWhirl: { value: new THREE.Vector4() },
    };
    private speed = 0;
    /** @param dt Seconds at match speed */
    update(dt: number, { wind, weather }: VfxContext): void {
        const { fronts, whirl } = weather as Blowing, { uGustNoise, uGusts, uGustWay, uGale, uWhirl } = this.uniforms;
        this.speed += (Math.hypot(wind.x, wind.z) - this.speed) * Math.min(1, dt / FOLLOW_SECONDS);
        if (fronts) {
            uGustNoise.value = fronts.uNoise.value;
            uGusts.value = fronts.uGusts.value;
            uGustWay.value.copy(fronts.uGustWay.value);
        }
        uGale.value.set(fronts ? soft(this.speed, RUFFLING) : 0, soft(this.speed, TEARING));
        const now = uWhirl.value.w, goal = whirl?.strength ?? 0;
        if (whirl) {
            uWhirl.value.set(whirl.x, whirl.z, whirl.radius, now);
        }
        uWhirl.value.w = Math.abs(goal - now) < 0.01 ? goal : now + (goal - now) * Math.min(1, dt / WHIRL_SECONDS);
    }
    /**
     * Whether anything but the weather blows on the water in the view: then its waves have something to do.
     * @param distanceAt World units to the bank, below 0 on land
     */
    isStirred(view: ViewWindow, distanceAt: (x: number, z: number) => number): boolean {
        const { uRushes, uRushCount } = landAir.uniforms, { uWhirl: { value: whirl } } = this.uniforms;
        if (!uRushCount.value && !whirl.w) {
            return false;
        }
        const { x, z } = toPlace(view.centerX, view.centerY, middle), reach = Math.hypot(view.halfWidth, view.halfHeight * 2) * PIXEL_IN_WORLD;
        const isFelt = (rush: THREE.Vector4) => Math.hypot(rush.x - x, rush.y - z) < reach + rush.z && distanceAt(rush.x, rush.y) > -rush.z;
        for (let i = 0; i < uRushCount.value; i++) {
            if (isFelt(uRushes.value[i])) {
                return true;
            }
        }
        return whirl.w > 0 && isFelt(whirl);
    }
    /** The next match begins with calm air, and with fronts of its own. */
    clear(): void {
        const { uGustNoise, uGusts, uGale, uWhirl } = this.uniforms;
        this.speed = 0;
        uGustNoise.value = uGusts.value = null;
        uGale.value.set(0, 0);
        uWhirl.value.set(0, 0, 0, 0);
    }
}
const middle = { x: 0, z: 0 };
export const waterAir = new WaterAir();
