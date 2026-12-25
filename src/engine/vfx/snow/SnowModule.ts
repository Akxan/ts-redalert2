import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { OutdoorsModule } from "../outdoors/OutdoorsModule";
import { describeAir } from "../weather/climate";
import type { WeatherKind } from "../WeatherInfo";
import { Crumbs } from "./Crumbs";
import { Dusting } from "./Dusting";
import { LeeDrifts } from "./LeeDrifts";
import { PowderCloud } from "./PowderCloud";
import { RoofSnowfall } from "./RoofSnowfall";
import { SnowField } from "./SnowField";
import { SnowHealing } from "./SnowHealing";
import { snowLand } from "./SnowLand";
import { SnowLoads } from "./SnowLoads";
import { SnowMelt } from "./SnowMelt";
import { SnowPack } from "./SnowPack";
import { SnowSweeper } from "./SnowSweeper";
import { SnowVeils } from "./SnowVeils";
/** Change of the weather that is seen in the light of the powder. */
const INTENSITY_STEP = 0.1;
/** Share of the sun that clouds without a gap take away. */
const OVERCAST = 0.9;
/**
 * Snow that moves: rotors, storms and explosions take it from the ground, it hangs in the air as a cloud, settles somewhere else,
 * melts, freezes again and is covered by new snow. Only in the 3D view. Nothing of it costs anything as long as nothing blows.
 */
export class SnowModule implements VfxModule {
    readonly name = "snow";
    readonly comesLate = true;
    private ctx!: VfxContext;
    pack!: SnowPack;
    field!: SnowField;
    cloud!: PowderCloud;
    sweeper!: SnowSweeper;
    loads!: SnowLoads;
    private healing!: SnowHealing;
    private melt!: SnowMelt;
    private roofs!: RoofSnowfall;
    private veils!: SnowVeils;
    private dusting!: Dusting;
    private lee!: LeeDrifts;
    private world?: VfxWorld;
    private isSettled = false;
    private kind?: WeatherKind;
    private intensity = 0;
    private sunlight = 1;
    /** @param outdoors Knows the trees, posts and fences that are on the screen */
    constructor(private readonly outdoors: Pick<OutdoorsModule, "landmarks">) { }
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        const pack = this.pack = new SnowPack(ctx), field = this.field = new SnowField(ctx.ground), cloud = this.cloud = new PowderCloud(ctx, field);
        const crumbs = new Crumbs(ctx, pack, field, cloud);
        this.sweeper = new SnowSweeper(ctx, field, cloud, crumbs);
        this.loads = new SnowLoads(ctx, cloud, crumbs);
        this.roofs = new RoofSnowfall(ctx, cloud, crumbs);
        this.veils = new SnowVeils(ctx, cloud, this.loads);
        this.dusting = new Dusting(ctx, cloud);
        this.lee = new LeeDrifts(ctx, field);
        this.healing = new SnowHealing(ctx, field);
        this.melt = new SnowMelt(ctx, field);
        snowLand.field = field;
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.ctx.signals.blast.on(world.guard((blast) => {
            if (viewFrame.isSolid) {
                this.melt.hit(blast);
            }
        }));
    }
    update({ dt, realDt }: VfxFrame): void {
        const { pack, field, cloud, sweeper, healing, melt, loads, roofs, veils, dusting, lee, world, outdoors: { landmarks } } = this;
        if (!viewFrame.isSolid) {
            // The classic view shows nothing of it, so it begins anew with the next look at the 3D view.
            if (field.isUsed || cloud.count) {
                this.clear();
            }
            return;
        }
        if (!this.isSettled) {
            this.isSettled = true;
            pack.settle();
        }
        pack.update(dt);
        sweeper.update(dt, pack);
        if (world && landmarks) {
            const { visible } = landmarks, { scan } = world;
            loads.update(dt, pack, visible);
            roofs.update(dt, pack, scan.buildings);
            veils.update(dt, pack, visible, scan.buildings);
            lee.update(dt, pack, scan.vehicles, visible);
            dusting.update(dt, pack, scan);
        }
        melt.update(dt, pack);
        healing.update(dt, pack);
        cloud.update(dt);
        cloud.draw(this.readSunlight());
        field.update(realDt);
        snowLand.show(field.isUsed, pack.powder * Math.min(1, pack.cover * 6), this.ctx.wind);
    }
    onQualityChange(profile: QualityProfile): void {
        this.cloud.applyQuality(profile);
    }
    onContextRestored(): void {
        this.field.invalidate();
    }
    dispose(): void {
        if (snowLand.field === this.field) {
            snowLand.field = undefined;
        }
        this.cloud.dispose();
        this.field.dispose();
    }
    private clear(): void {
        this.field.clear();
        this.cloud.clear();
        this.sweeper.clear();
        this.loads.clear();
        this.melt.clear();
        snowLand.show(false, 0, this.ctx.wind);
    }
    private readSunlight(): number {
        const { weather: { kind, intensity }, source: { theater } } = this.ctx;
        if (kind !== this.kind || Math.abs(intensity - this.intensity) > INTENSITY_STEP) {
            this.kind = kind;
            this.intensity = intensity;
            this.sunlight = 1 - OVERCAST * Math.min(1, describeAir(kind, intensity, theater).clouds);
        }
        return this.sunlight;
    }
}
