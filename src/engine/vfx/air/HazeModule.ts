import * as THREE from "three";
import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule } from "../core/VfxContext";
import { toPlace } from "../weather/places";
import { AirKind, airField, type AirSource } from "./AirField";
import { airLens, PRESSED_OUT } from "./AirLens";
import { FireWhirl } from "./FireWhirl";
import { FlashHeat, GLARING } from "./FlashHeat";
import { flameWind } from "./FlameWind";
/** Seconds that the hot gas of an explosion stays, at least and for each world unit of its fireball. */
const GAS_SECONDS = [0.7, 0.016] as const;
/** Its strength in pixels, at least, for each unit, and at most. */
const GAS_POWER = [0.9, 0.009, 3.4] as const;
/** From this radius on the ground of the crater goes on heating the air, in so many places. */
const HOT_GROUND = 130;
const HOT_PLACES = 3;
/** Seconds between two looks at the weather. */
const LOOK_SECONDS = 0.5;
/** An explosion that has been seen before. */
interface Known { x: number; z: number; front: number }
/** Hot and pressed air: what it does to flames, and how it bends what is seen through it. */
export class HazeModule implements VfxModule {
    readonly name = "haze";
    private ctx!: VfxContext;
    private readonly calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
    private readonly tone = new THREE.Color();
    private readonly known = new WeakMap<object, Known>();
    private whirl!: FireWhirl;
    private flash!: FlashHeat;
    private untilLook = 0;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        flameWind.wind = ctx.wind;
        this.whirl = new FireWhirl(ctx);
        this.flash = new FlashHeat(ctx);
        airLens.open(ctx);
        airLens.setQuality(ctx.quality);
    }
    update({ dt }: VfxFrame): void {
        this.untilLook -= dt;
        if (this.untilLook <= 0) {
            this.untilLook = LOOK_SECONDS;
            this.look();
        }
        flameWind.update(dt);
        this.whirl.update(dt);
        airField.forEachOf(AirKind.Blast, this.meet);
        this.flash.update(dt);
        airLens.update(dt, !!this.calm?.matches);
    }
    onQualityChange(profile: QualityProfile): void {
        airLens.setQuality(profile);
    }
    dispose(): void {
        airLens.close();
    }
    /** Every explosion leaves its hot gas once, whoever has made it. */
    private readonly meet = (blast: Readonly<AirSource>): void => {
        const { x, z, front, radius, pull } = blast, last = this.known.get(blast);
        this.flash.follow(blast);
        if (!last) {
            this.known.set(blast, { x, z, front });
        }
        else {
            const isKnown = last.x === x && last.z === z && last.front <= front;
            last.x = x;
            last.z = z;
            last.front = front;
            if (isKnown) {
                return;
            }
        }
        if (pull >= PRESSED_OUT) {
            this.leaveGas(blast);
        }
        if (radius > GLARING) {
            this.flash.light(blast);
        }
    };
    /** Behind the front stays a ball of hot gas that rises, and the picture swims in it. */
    private leaveGas({ x, y, z, radius }: Readonly<AirSource>): void {
        if (!airLens.isOn) {
            return;
        }
        const { random, ground } = this.ctx, seconds = GAS_SECONDS[0] + GAS_SECONDS[1] * radius, power = Math.min(GAS_POWER[2], GAS_POWER[0] + GAS_POWER[1] * radius);
        airLens.puff(x, y + radius * 0.35, z, radius * 0.8, seconds, power);
        if (radius > HOT_GROUND) {
            // Some of the heat stays below: the ground of the crater glows on.
            const floor = ground.groundY(x, z);
            for (let i = 0; i < HOT_PLACES; i++) {
                airLens.puff(x + random.spread(radius * 0.4), floor + radius * 0.2, z + random.spread(radius * 0.4), radius * random.range(0.45, 0.7), seconds * random.range(0.9, 1.6), power * 0.6, 40 + radius * 0.12);
            }
        }
    }
    /** Air that holds much water shows a white veil behind the front of an explosion, in the light of the hour. */
    private look(): void {
        const { ctx: { weather, light, view }, tone } = this, { x, z } = toPlace(view.centerX, view.centerY), tint = light.tintAt(x, z);
        const moisture = 0.25 + weather.rain + weather.snowfall * 0.8 + weather.wetness * 0.5 + weather.snow * 0.5, dryness = weather.heat * 1.2 + weather.parched;
        tone.setRGB((tint & 255) / 160, ((tint >> 8) & 255) / 160, ((tint >> 16) & 255) / 160);
        airLens.setMoisture(Math.min(1, moisture) * (1 - Math.min(1, dryness)), tone);
    }
}
