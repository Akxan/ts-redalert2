import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { isAlight } from "../fire/match/matchFires";
import { BuildingLooks } from "./BuildingLooks";
import { BuildingWorks } from "./BuildingWorks";
import { ColorWaves } from "./ColorWaves";
import { Emblems } from "./Emblems";
import { GroundDust } from "./GroundDust";
import { LifeEvents } from "./LifeEvents";
import { LifeStage } from "./LifeStage";
import { LifeTypes } from "./LifeTypes";
import { Nature } from "./nature/Nature";
import { Notices } from "./Notices";
import { OreDrills } from "./OreDrills";
import { Pictures } from "./Pictures";
import { RunningBuildings } from "./RunningBuildings";
import { Schedule } from "./Schedule";
import { Shutters } from "./Shutters";
import { Viewer } from "./Viewer";
/** Pixels around the screen in which something may start that will soon be seen. */
const MARGIN = 200;
/** World units that animals keep away from the smallest fire. */
const FIRE_RADIUS = 400;
/** What the shot of the heaviest gun does to trees and animals, as the power of an explosion. */
const SHOT_POWER = 0.45;
/**
 * The life of buildings and nature, and small signs for events. Everything can be
 * called without a match, `LifeEvents` translates what happens in one.
 */
export class LifeModule implements VfxModule {
    readonly name = "life";
    /** The pictures of the player's files. Plain blocks are used until they are opened. */
    readonly pictures = new Pictures();
    /** Buildings under construction and buildings being sold. */
    works!: BuildingWorks;
    /** Buildings in use. */
    running!: RunningBuildings;
    notices!: Notices;
    shutters!: Shutters;
    nature!: Nature;
    /** The rigs of the map that bring up ore. */
    drills!: OreDrills;
    viewer = new Viewer();
    private stage!: LifeStage;
    private emblems!: Emblems;
    private waves!: ColorWaves;
    private schedule = new Schedule();
    private events?: LifeEvents;
    private ctx!: VfxContext;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        const types = new LifeTypes(ctx);
        const stage = (this.stage = new LifeStage(ctx));
        const dust = new GroundDust(ctx, types);
        const looks = new BuildingLooks(this.pictures);
        const { schedule } = this;
        this.emblems = new Emblems(types.sprites, stage, ctx.palette.row("master"));
        this.waves = new ColorWaves(ctx, types);
        this.works = new BuildingWorks(ctx, types, stage, looks, dust);
        this.running = new RunningBuildings(ctx, types, stage, looks, dust, schedule, () => this.viewer);
        this.notices = new Notices(ctx, types, this.emblems, this.waves, looks, dust, schedule);
        this.shutters = new Shutters(ctx, types, looks, schedule);
        this.nature = new Nature(ctx, types, stage, this.pictures, dust, schedule);
        this.drills = new OreDrills(ctx, types, dust);
        ctx.signals.blast.on((blast) => this.nature.startle(blast));
        ctx.signals.shock.on(({ x, y, z, strength }) => this.nature.startle({ x, y, z, power: strength * SHOT_POWER, kind: "shell" }));
        ctx.signals.fire.on(({ x, z, size }) => this.nature.frighten(x, z, FIRE_RADIUS * (1 + size)));
        ctx.signals.fright.on(({ x, z, radius }) => this.nature.frighten(x, z, radius));
        ctx.signals.surge.on(({ x, z, radius, seconds }) => this.running.shock(x, z, radius, seconds));
        stage.applyQuality(ctx.quality);
    }
    connect(world: VfxWorld): void {
        this.pictures.open(world);
        this.viewer = new Viewer(world);
        this.nature.scout.isRevealed = world.isRevealed;
        this.nature.trees.isAlight = (tree) => isAlight(tree, world.game);
        this.nature.units = { *[Symbol.iterator]() {
            yield* world.scan.vehicles;
            yield* world.scan.infantry;
        } };
        this.drills.connect(world);
        this.events = new LifeEvents(world, this, ({ position: { worldPosition: { x, y, z } } }) => this.ctx.view.contains(x, y, z, MARGIN));
    }
    update(frame: VfxFrame): void {
        const { dt } = frame;
        this.events?.update(dt);
        this.stage.begin();
        this.schedule.update(dt);
        this.notices.update(dt);
        // Signs come first: they have to be seen, even if there is no room left for the rest.
        this.emblems.update(dt);
        this.waves.update(dt);
        this.works.update(dt);
        this.running.update(frame);
        this.nature.update(frame);
        this.drills.update(dt);
        this.stage.end();
    }
    onQualityChange(profile: QualityProfile): void {
        this.stage?.applyQuality(profile);
    }
    dispose(): void {
        this.schedule.clear();
        this.stage?.dispose();
        this.events = undefined;
    }
}
