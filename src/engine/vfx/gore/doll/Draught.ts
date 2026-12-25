import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import type { Flow } from "../../air/AirField";
import { feelAir, feelPressure } from "../../air/feelAir";
import type { VfxContext } from "../../core/VfxContext";
import { Pose, type Corpse } from "../Corpse";
import { BodyAir } from "./BodyAir";
import type { Doll } from "./Doll";
/** So many bodies move in the wind at the same time, besides those that fall. */
const MOST: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 1, [EffectsQuality.Medium]: 4, [EffectsQuality.High]: 7, [EffectsQuality.Ultra]: 11,
};
/** Frames in which each of the dead is asked once whether the air can move him. What the front of an explosion passes is asked at once. */
const ROUNDS = 6;
/** World units per second. Slower air does not even move a hand. On a slope a weaker wind is enough to let the whole body slide. */
const STIRRING = 950;
const SLIDING = 620;
/** Rise of the ground from which on he is close to sliding. */
const STEEP = 0.42;
/** Only so much stronger a wind moves somebody again who came to rest in it, and seconds after which it does not matter any more. */
const STRONGER = 1.14;
const FORGETTING = 7;
/** World units above the ground at which somebody who lies there feels the wind. */
const CHEST = 9;
/** What is read of somebody who is dead. */
interface Fallen extends Corpse {
    doll?: Doll;
    isLimp?: boolean;
    readonly slope: Readonly<{ x: number; y: number }>;
}
/** What a body remembers of the wind. */
interface Rest {
    /** World units per second in which he lay still. */
    held: number;
    at: number;
    speed: number;
}
/** The dead in moving air: below a rotor, in a gale, a tornado and in the front of an explosion. In still air it costs nothing. */
export class Draught {
    private readonly rests = new WeakMap<Doll, Rest>();
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    private readonly air: BodyAir;
    private time = 0;
    private frame = 0;
    private sources = 0;
    /** Those that only the air moves, in the last and in this frame. */
    private blown = 0;
    private counting = 0;
    constructor(private readonly ctx: VfxContext) {
        this.air = new BodyAir((x, y, z, flow) => feelAir(ctx, x, y, z, flow), (x, y, z) => ctx.air.isShaken ? feelPressure(ctx, x, y, z) : 1);
    }
    update(dt: number, corpses: readonly Corpse[]): void {
        const { ctx: { air, wind, weather } } = this;
        this.time += dt;
        this.frame++;
        this.air.advance(dt);
        this.sources = 0;
        air.forEachSource(this.count);
        if (dt <= 0 || !corpses.length || (!this.sources && !weather.whirl && Math.hypot(wind.x, wind.z) < SLIDING * 0.7)) {
            this.blown = 0;
            return;
        }
        this.counting = 0;
        for (let i = 0; i < corpses.length; i++) {
            this.stir(corpses[i] as Fallen, i, dt);
        }
        this.blown = this.counting;
    }
    private readonly count = (): void => {
        this.sources++;
    };
    private stir(corpse: Fallen, index: number, dt: number): void {
        const { doll } = corpse;
        if (!doll || doll.isFlat || corpse.pose === Pose.Sinking || corpse.pose === Pose.Falling || corpse.isCovered) {
            return;
        }
        const { limp } = doll, { ctx: { air, quality, ground }, time, flow } = this, { x, y, z } = corpse;
        if (limp) {
            limp.breathe(this.air, dt);
            const rest = this.rests.get(doll);
            if (rest) {
                this.counting++;
                feelAir(this.ctx, x, y + CHEST, z, flow);
                rest.at = time;
                rest.speed += (Math.hypot(flow.x, flow.y, flow.z) - rest.speed) * Math.min(1, dt * 5);
                rest.held = rest.speed;
            }
            return;
        }
        if ((index + this.frame) % ROUNDS && (!air.isShaken || air.shockAt(x, y, z) < 0.1)) {
            return;
        }
        feelAir(this.ctx, x, y + CHEST, z, flow);
        const speed = Math.hypot(flow.x, flow.y, flow.z), { slope } = corpse, steep = Math.hypot(slope.x, slope.y);
        const isDownhill = steep > STEEP && flow.x * slope.x + flow.z * slope.y < speed * steep * 0.35;
        if (speed < (isDownhill ? SLIDING : STIRRING) || this.blown >= MOST[quality.tier] || ground.roofY(x, z) > y + 40) {
            return;
        }
        const known = this.rests.get(doll);
        if (known && speed < known.held * STRONGER * Math.exp(-Math.max(0, time - known.at - 1) / FORGETTING)) {
            return;
        }
        const started = doll.letGo();
        if (started) {
            corpse.isLimp = true;
            corpse.snow = 0;
            this.blown++;
            this.rests.set(doll, { held: speed, at: time, speed });
            started.breathe(this.air, dt);
        }
    }
}
