import type { Flow } from "../air/AirField";
import type { VfxContext } from "../core/VfxContext";
import type { SceneScan } from "../core/SceneScan";
import { coverOf } from "./covers";
import type { PowderCloud } from "./PowderCloud";
import type { SnowPack } from "./SnowPack";
/** Seconds between two looks at everybody in the view. */
const STEP_SECONDS = 0.2;
/** How white the thickest cloud makes what stands in it, and seconds until most of that has settled there. */
const WHITEST = 0.85;
const SETTLING_SECONDS = 1.6;
/** Less snow in the air than this leaves nothing. */
const THIN = 0.06;
/** World units per second that blow loose snow off a hull or a coat, how much more takes all of it, and how fast that goes, per second. */
const BLOWING = 520;
const RANGE = 900;
const RATE = 1.4;
/** World units above its feet at which it is asked for. */
const CHEST = 55;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Whoever stands in a cloud of powder is white afterwards, and fast air blows it off again. */
export class Dusting {
    private clock = 0;
    constructor(private readonly ctx: VfxContext, private readonly cloud: PowderCloud) { }
    update(dt: number, pack: SnowPack, { vehicles, infantry, aircraft }: SceneScan): void {
        this.clock += dt;
        if (this.clock < STEP_SECONDS) {
            return;
        }
        const seconds = Math.min(0.5, this.clock);
        this.clock = 0;
        if (this.cloud.count || pack.onThings > 0.05) {
            this.treat(vehicles, seconds);
            this.treat(infantry, seconds);
            this.treat(aircraft, seconds);
        }
    }
    private treat(units: readonly any[], seconds: number): void {
        const { ctx, ctx: { air, wind }, cloud } = this, isStormy = Math.hypot(wind.x, wind.z) > BLOWING * 0.8;
        for (const unit of units) {
            const cover = unit.isSpawned ? coverOf(ctx, unit) : undefined;
            if (!cover) {
                continue;
            }
            const { x, y, z } = unit.position.worldPosition;
            if (cover.snow > 0.02 && (isStormy || !air.isCalm(x, z))) {
                air.at(x, y + CHEST, z, flow);
                const force = Math.min(1, (Math.hypot(flow.x, flow.y, flow.z) - BLOWING) / RANGE);
                if (force > 0) {
                    cover.shake(1 - Math.exp(-RATE * force * seconds));
                }
            }
            const thick = cloud.count ? cloud.thicknessAt(x, y + CHEST, z) : 0, goal = Math.min(cover.most, WHITEST * Math.min(1, thick * 1.3));
            if (thick > THIN && cover.snow < goal) {
                cover.snow += (goal - cover.snow) * (1 - Math.exp(-seconds / SETTLING_SECONDS));
            }
        }
    }
}
