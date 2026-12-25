import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { BuildingLooks } from "../life/BuildingLooks";
import { Pictures } from "../life/Pictures";
import { ChimneySmoke } from "./houses/ChimneySmoke";
import { Houses } from "./houses/Houses";
import { LeeSide } from "./houses/LeeSide";
import { RoofIce } from "./houses/RoofIce";
import { RoofRain } from "./houses/RoofRain";
import { RoofSnow } from "./houses/RoofSnow";
import { RoofWeather } from "./houses/RoofWeather";
import { RoofWind } from "./houses/RoofWind";
import { Shocks } from "./houses/Shocks";
import { Tarps } from "./houses/Tarps";
import { Windows } from "./houses/Windows";
import { Drifts } from "./Drifts";
import { LocalAir } from "./LocalAir";
import { CornerWhirls } from "./loose/CornerWhirls";
import { Flyers } from "./loose/Flyers";
import { describeLoose } from "./loose/looseKinds";
import { StreetLitter } from "./loose/StreetLitter";
import { OutdoorsStage } from "./OutdoorsStage";
import { OutdoorsTypes } from "./OutdoorsTypes";
import { Showers } from "./Showers";
import { Smoulder } from "./Smoulder";
import { Sunlight } from "./Sunlight";
import { Landmarks } from "./landmarks/Landmarks";
import { Straps } from "./landmarks/Straps";
import { StreetLamps } from "./landmarks/StreetLamps";
import { TreeWeather } from "./landmarks/TreeWeather";
import { Wires } from "./landmarks/Wires";
import { WindField } from "./WindField";
/** Share of what swings and shakes that is left for players who want less motion. */
const REDUCED_MOTION = 0.35;
/** What the weather does to everything that stands or lies outside: houses, trees, fences, lamps, wires and loose things. */
export class OutdoorsModule implements VfxModule {
    readonly name = "outdoors";
    /** Where the air moves how fast, and what it carries along. */
    air!: LocalAir;
    flyers!: Flyers;
    houses!: Houses;
    wind!: RoofWind;
    rain!: RoofRain;
    snow!: RoofSnow;
    ice?: RoofIce;
    windows!: Windows;
    drifts!: Drifts;
    trees!: TreeWeather;
    landmarks!: Landmarks;
    wires!: Wires;
    showers!: Showers;
    private weather!: RoofWeather;
    private smoke?: ChimneySmoke;
    private tarps!: Tarps;
    private lee!: LeeSide;
    private lamps!: StreetLamps;
    private straps!: Straps;
    private smoulder!: Smoulder;
    private whirls!: CornerWhirls;
    private litter!: StreetLitter;
    private field?: WindField;
    private light?: Sunlight;
    private stage?: OutdoorsStage;
    private readonly pictures = new Pictures();
    private readonly shocks = new Shocks();
    init(ctx: VfxContext): void {
        const motion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? REDUCED_MOTION : 1;
        const types = new OutdoorsTypes(ctx);
        const stage = (this.stage = new OutdoorsStage(ctx));
        stage.applyQuality(ctx.quality);
        const air = (this.air = new LocalAir(ctx));
        this.field = new WindField(ctx, air, motion);
        this.light = new Sunlight(ctx);
        this.flyers = new Flyers(ctx, air, stage);
        const looks = new BuildingLooks(this.pictures);
        this.houses = new Houses(ctx, looks);
        this.smoke = new ChimneySmoke(air, looks);
        this.landmarks = new Landmarks(ctx, this.pictures);
        const kinds = describeLoose(types);
        this.wind = new RoofWind(ctx, air, this.flyers, kinds);
        this.rain = new RoofRain(ctx, stage, types);
        const snow = (this.snow = new RoofSnow(ctx, air, stage, types));
        const ice = (this.ice = new RoofIce(ctx, types));
        this.windows = new Windows(ctx, air, stage, types);
        this.weather = new RoofWeather(ctx, types);
        this.tarps = new Tarps(ctx, air, stage, types, this.flyers, kinds.cloth);
        this.lee = new LeeSide(ctx);
        this.drifts = new Drifts(ctx, stage, types);
        this.trees = new TreeWeather(ctx, air, this.flyers, kinds, types);
        this.whirls = new CornerWhirls(ctx, air, this.flyers, kinds);
        this.showers = new Showers(ctx, air, types);
        this.litter = new StreetLitter(ctx, this.flyers, kinds);
        this.wires = new Wires(ctx, air, stage, types, motion, this.showers);
        this.lamps = new StreetLamps(ctx, air, stage, types, motion);
        this.straps = new Straps(ctx, air, stage, types);
        this.smoulder = new Smoulder(ctx);
        [ctx.signals.blast, ctx.signals.gust].forEach((signal) => signal.on((blast) => this.shocks.spread(blast, this.houses.list)));
        this.shocks.felt.on((shock) => {
            snow.shake(shock);
            ice.shake(shock);
        });
    }
    connect(world: VfxWorld): void {
        this.pictures.open(world);
        this.houses.connect(world);
        this.smoke!.connect(world);
        this.landmarks.connect(world);
    }
    update({ dt }: VfxFrame): void {
        const { stage, houses, landmarks } = this;
        // What was drawn last stays where it is while the match is paused.
        if (dt <= 0 || !stage) {
            return;
        }
        this.air.update();
        this.field!.update(dt);
        this.light!.update(dt);
        houses.update(dt);
        landmarks.update(dt);
        stage.begin();
        // There is a limit on what the stage shows: first what everybody would miss, last the snow on the roofs.
        this.wires.update(dt, landmarks.masts);
        this.litter.update(dt);
        this.flyers.update(dt);
        this.shocks.update(houses.list);
        for (const part of [this.wind, this.windows, this.tarps, this.ice!, this.rain, this.weather, this.smoke!, this.lee, this.whirls]) {
            part.update(dt, houses.list);
        }
        this.drifts.update(dt, houses.list, landmarks.visible);
        for (const part of [this.lamps, this.trees, this.straps, this.smoulder]) {
            part.update(dt, landmarks.visible);
        }
        this.snow.update(dt, houses.list);
        this.showers.update(dt, landmarks.visible, houses.list);
        stage.end();
    }
    onQualityChange(profile: QualityProfile): void {
        this.stage?.applyQuality(profile);
        this.smoke?.restore();
    }
    dispose(): void {
        this.flyers?.clear();
        this.smoke?.restore();
        this.field?.dispose();
        this.light?.dispose();
        this.ice?.dispose();
        this.stage?.dispose();
    }
}
