import type { ExposureKit } from "../ExposureKit";
import type { Craft } from "./Craft";
import type { HullModel, Point } from "./HullModel";
/** Seconds on the road in dry heat, or of standing in a sandstorm, until a hull is covered. */
const FILL_SECONDS = 60;
/** Share of it that gathers on a hull that waits. */
const WAITING = 0.2;
/** Seconds of thick rain until it is clean. */
const RINSE_SECONDS = 9;
const FAINT = 0.12;
/** Clouds of a hull that is covered, and the share of the dust that a start or a stop shakes off. */
const CLOUDS = 9;
const JOLT_SHARE = 0.25;
/** Clouds per second that the wind of the ride tears off the edges, and the speed in world units per second at which it does. */
const FLAGS = 7;
const RIDE = 520;
const spot: Point = { x: 0, y: 0, z: 0 };
/** Dust on a hull in heat and sand: a shot, a hit or a jolt shakes it off, the ride tears flags of it off the edges. */
export class Dusting {
    private load = 0;
    constructor(private readonly kit: ExposureKit) { }
    update(craft: Craft, model: HullModel): void {
        const { ctx: { random }, elements: { dt, heat, sand, wetness, rain } } = this.kit;
        const { mover, airSpeed } = craft;
        const gain = Math.max(sand, heat * (mover.moving ? 1 : WAITING)) * (1 - wetness);
        this.load = craft.cover?.dust ?? Math.min(1, Math.max(0, this.load + ((gain / FILL_SECONDS) - (rain / RINSE_SECONDS)) * dt));
        if (this.load < FAINT) {
            return;
        }
        if (craft.isJolted) {
            this.shakeOff(craft, model, JOLT_SHARE);
        }
        const ride = Math.min(1, Math.hypot(mover.speed, airSpeed * 0.4) / RIDE);
        for (let i = random.round(FLAGS * this.load * ride * ride * dt); i > 0; i--) {
            this.puff(craft, model, 0.4);
        }
    }
    /** @param share Of the dust that flies off now */
    shakeOff(craft: Craft, model: HullModel, share: number): void {
        const { random } = this.kit.ctx;
        for (let i = random.round(CLOUDS * this.load * Math.min(1, share * 1.5)); i > 0; i--) {
            this.puff(craft, model, 1);
        }
        this.load *= 1 - share;
    }
    private puff({ mover: { vx, vz } }: Craft, model: HullModel, force: number): void {
        const { ctx: { particles, random }, grit } = this.kit;
        const part = random.chance(0.3) && model.turret ? model.turret : model.body;
        const rim = random.pick(part.shape.rims);
        const { x, y, z } = part.toWorld(rim.x, rim.y, rim.top, spot);
        particles.spawn(grit, x, y, z, vx * 0.4 + random.spread(70) * force, random.range(15, 70) * force, vz * 0.4 + random.spread(70) * force);
    }
}
