import { EffectsQuality, type QualityProfile, type QualityTier } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import { dust } from "./Dust";
import { DustClouds } from "./DustClouds";
import { DustLayer } from "./DustLayer";
import { DustLifter } from "./DustLifter";
import { DustLight } from "./DustLight";
import { createDustTones } from "./dustTones";
import { Grit } from "./Grit";
import { LooseGround } from "./LooseGround";
import { WindDust } from "./WindDust";
/** Clouds at the same time for each quality level, and how many of them the same wind raises. */
const LIMITS: Readonly<Record<QualityTier, number>> = {
    [EffectsQuality.Minimal]: 48, [EffectsQuality.Low]: 110, [EffectsQuality.Medium]: 280, [EffectsQuality.High]: 640, [EffectsQuality.Ultra]: 1100,
};
const DETAIL: Readonly<Record<QualityTier, number>> = {
    [EffectsQuality.Minimal]: 0.25, [EffectsQuality.Low]: 0.4, [EffectsQuality.Medium]: 0.7, [EffectsQuality.High]: 1, [EffectsQuality.Ultra]: 1.4,
};
/** What there is only while the 3D view draws. */
interface Parts {
    readonly clouds: DustClouds;
    readonly loose: LooseGround;
    readonly lifter: DustLifter;
    readonly weather: WindDust;
    readonly grit: Grit;
    readonly light: DustLight;
    readonly layer: DustLayer;
}
/** Everything dry that flies in the 3D view: dust, sand and ash, raised by moving air and by whatever hits the ground. */
export class DustModule implements VfxModule {
    readonly name = "dust";
    readonly comesLate = true;
    private ctx!: VfxContext;
    private parts?: Parts;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        ctx.particles.dust = dust;
    }
    update({ dt }: VfxFrame): void {
        if (!viewFrame.isSolid) {
            this.close();
            return;
        }
        const { loose, grit, lifter, weather, clouds, light, layer } = this.parts ??= this.open(), { lamps, view } = this.ctx;
        loose.update(dt);
        grit.update(dt);
        lifter.update(dt);
        weather.update(dt);
        clouds.update(dt);
        if (clouds.count) {
            light.update(dt, lamps);
        }
        layer.draw(view);
    }
    onQualityChange(profile: QualityProfile): void {
        if (this.parts) {
            this.setQuality(this.parts, profile.tier);
        }
    }
    /** Its shaders are built behind the loading screen. */
    rehearse(): void {
        if (viewFrame.isSolid) {
            this.parts ??= this.open();
        }
    }
    dispose(): void {
        this.close();
        this.ctx.particles.dust = undefined;
    }
    private open(): Parts {
        const { ctx } = this, { ground, air, wind, random, weather, view, palette, quality, root } = ctx;
        // Sized for a good device, so that the level can go up during a match.
        const clouds = new DustClouds(LIMITS[quality.tier === EffectsQuality.Ultra ? EffectsQuality.Ultra : EffectsQuality.High], { ground, air, wind, random, weather });
        const loose = new LooseGround(ctx), light = new DustLight(clouds), layer = new DustLayer(clouds, light);
        const lifter = new DustLifter({ air, ground, view, random }, clouds, loose), grit = new Grit(ctx);
        lifter.onTorn = grit.tear;
        const parts: Parts = { clouds, loose, lifter, weather: new WindDust(ctx, clouds, lifter), grit, light, layer };
        dust.connect({ clouds, loose, light, palette, random }, createDustTones(loose.footing.tones, ctx.source.theater));
        root.add(layer.root);
        this.setQuality(parts, quality.tier);
        return parts;
    }
    private close(): void {
        if (this.parts) {
            dust.connect(undefined);
            this.parts.layer.dispose();
            this.parts = undefined;
        }
    }
    private setQuality({ clouds, lifter, layer }: Parts, tier: QualityTier): void {
        clouds.setLimit(LIMITS[tier]);
        lifter.detail = DETAIL[tier];
        layer.setQuality(tier);
    }
}
