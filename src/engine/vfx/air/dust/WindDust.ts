import type { VfxContext } from "../../core/VfxContext";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import { pickPlace } from "../../weather/places";
import type { DustClouds } from "./DustClouds";
import type { DustLifter } from "./DustLifter";
/** World units per second below which the wind leaves the ground alone, even in its gusts. */
const LIGHT = 230;
/** Places per second at which it is asked how hard it blows, and the share of all clouds that the wind may have. */
const LOOKS = 90;
const MOST = 0.45;
/** Size of a banner of dust: as a share of the width of the view, so that it is one from near and from far. */
const BANNER = { share: 0.018, least: 45, most: 190 } as const;
/** How thin they are: there are many of them, and one has to see what happens. */
const VEIL = 0.55;
/** Tries per second around a tornado, how far they are away from it as shares of its reach, the size of its clouds, and the share of all clouds that it may have. */
const WHIRL_LOOKS = 130;
const WHIRL_RING = [0.17, 0.85] as const;
const WHIRL_SIZE = [38, 105] as const;
const WHIRL_MOST = 0.55;
/** The air in it is so rough that it tears off as much as air that is faster by this. */
const WHIRL_ROUGH = 1.6;
/** The dust runs in along arms that turn much slower than the air: how many, turns per second, how far they wind around it, and how wide they are, in turns. */
const ARMS = 3;
const ARM_TURNS = 0.22;
const ARM_WINDING = 0.33;
const ARM_WIDTH = 0.045;
/** The dust that the wind of the weather takes along: banners that a gust draws over open ground, off roofs and rubble, and the skirt of a tornado. */
export class WindDust {
    private turns = 0;
    constructor(private readonly ctx: VfxContext, private readonly clouds: DustClouds, private readonly lifter: DustLifter) { }
    /** @param dt Seconds at match speed */
    update(dt: number): void {
        const { ctx: { wind, weather: { whirl }, random, view }, clouds, lifter } = this;
        if (dt <= 0) {
            return;
        }
        if (whirl && view.contains(whirl.x, 0, whirl.z, whirl.radius / PIXEL_IN_WORLD)) {
            this.spin(whirl, dt);
        }
        if (wind.x * wind.x + wind.z * wind.z < LIGHT * LIGHT || clouds.count > clouds.limit * MOST) {
            return;
        }
        const size = Math.min(BANNER.most, Math.max(BANNER.least, view.halfWidth * 2 * PIXEL_IN_WORLD * BANNER.share));
        for (let count = random.round(LOOKS * lifter.detail * dt); count > 0; count--) {
            const { x, z } = pickPlace(view, random, 1.15);
            lifter.lift(x, z, size, 0.8, 0, 0, false, VEIL, 1, false);
        }
    }
    /** Around the foot of a tornado everything that lies loose goes up, in the colours of the ground that it crosses. */
    private spin({ x, z, radius, strength }: { x: number; z: number; radius: number; strength: number }, dt: number): void {
        const { ctx: { random }, lifter, clouds } = this;
        this.turns = (this.turns + ARM_TURNS * dt) % 1;
        for (let count = clouds.count < clouds.limit * WHIRL_MOST ? random.round(WHIRL_LOOKS * strength * lifter.detail * dt) : 0; count > 0; count--) {
            const share = random.next() ** 1.4, far = radius * (WHIRL_RING[0] + (WHIRL_RING[1] - WHIRL_RING[0]) * share);
            const angle = (random.int(0, ARMS - 1) / ARMS - this.turns + ARM_WINDING * Math.log(far / radius) + random.spread(ARM_WIDTH)) * Math.PI * 2;
            lifter.lift(x + Math.cos(angle) * far, z + Math.sin(angle) * far, WHIRL_SIZE[0] + (WHIRL_SIZE[1] - WHIRL_SIZE[0]) * random.next(), 0.8, 0, 0, true, 1, WHIRL_ROUGH);
        }
    }
}
