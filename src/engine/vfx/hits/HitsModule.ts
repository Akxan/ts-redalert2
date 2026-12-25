import { EventType } from "@/game/event/EventType";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { Timeline } from "../combat/Timeline";
import { BodyHits } from "./body/BodyHits";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import type { MotionModule } from "../motion/MotionModule";
import { HitState, type HitLimits, type TargetState } from "./HitState";
import type { HitSurfaces } from "./HitSurfaces";
import type { HitTools, Reactions } from "./HitTools";
import { HitParticles } from "./HitParticles";
import type { HitTarget } from "./matchTypes";
import { addMatterColors } from "./matter";
import { MatterHits } from "./MatterHits";
import { MatterPieces } from "./MatterPieces";
import { Hangings } from "./Hangings";
import { HullHits } from "./hull/HullHits";
import { MarkLayer } from "./MarkLayer";
import { MatchBlows, type Arrival, type Blow } from "./MatchBlows";
import { MarkPicture } from "./model/MarkPicture";
import { ModelMarks } from "./model/ModelMarks";
import { WoundCoats } from "./model/WoundCoats";
import { WreckScars } from "./model/WreckScars";
import { StandingHits } from "./scenery/StandingHits";
import { SceneryHits } from "./SceneryHits";
import { WallHits } from "./wall/WallHits";
const MAX_PLANNED = 300;
/** World units beyond the edge of the screen. */
const MARGIN = 160;
/** Percent of health behind one mark of a hit that nobody has seen. Buildings with more cells than usual take more hits for it. */
const WEAR_PER_MARK = 9;
const USUAL_CELLS = 4;
/** Seconds between two looks at somebody who only stands there with old marks. What comes out of them does so as often as before. */
const REST_SECONDS = 0.065;
const LIMITS: Record<EffectsQuality, HitLimits> = {
    [EffectsQuality.Auto]: { marksPerTarget: 0, marksInTotal: 0 },
    [EffectsQuality.Minimal]: { marksPerTarget: 0, marksInTotal: 0 },
    [EffectsQuality.Low]: { marksPerTarget: 5, marksInTotal: 60 },
    [EffectsQuality.Medium]: { marksPerTarget: 12, marksInTotal: 240 },
    [EffectsQuality.High]: { marksPerTarget: 22, marksInTotal: 600 },
    [EffectsQuality.Ultra]: { marksPerTarget: 32, marksInTotal: 1200 },
};
/** Every hit on a vehicle, a building or a soldier shows: at its place, as hard as it was, by what has hit whom. */
export class HitsModule implements VfxModule {
    readonly name = "hits";
    /** What hits have done to every target, for everybody who draws them. */
    readonly state = new HitState(LIMITS[EffectsQuality.Minimal]);
    private ctx!: VfxContext;
    private layer!: MarkLayer;
    private picture!: MarkPicture;
    private coats!: ModelMarks;
    private wounds!: WoundCoats;
    private hangings!: Hangings;
    private scars!: WreckScars;
    private hulls!: HullHits;
    private walls!: WallHits;
    private bodies!: BodyHits;
    private scenery!: SceneryHits;
    private standing!: StandingHits;
    private timeline = new Timeline(MAX_PLANNED);
    private world?: VfxWorld;
    private blows?: MatchBlows;
    /** View that has shown the models in the last frame. */
    private view = -1;
    /** The frame as somebody sees it who was not looked at for a while. */
    private readonly look = { dt: 0, time: 0, realDt: 0 };
    /**
     * Comes after the module for wrecks, whose colours for dust it uses.
     * @param surfaces Shared with the module that shows the impacts
     * @param motion Moves whoever is hit
     */
    constructor(private surfaces: HitSurfaces, private motion: MotionModule) { }
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.layer = new MarkLayer(ctx);
        this.picture = new MarkPicture();
        this.coats = new ModelMarks(ctx.models, this.picture);
        this.wounds = new WoundCoats(ctx.models, this.picture);
        this.scars = new WreckScars(ctx.models, this.coats);
        const types = new HitParticles(ctx), pieces = new MatterPieces(ctx, types.debris);
        this.hangings = new Hangings(ctx, this.picture, pieces);
        const tools: HitTools = {
            ctx, types, hits: this.state, surfaces: this.surfaces, motion: this.motion, timeline: this.timeline, layer: this.layer,
            coats: this.coats, wounds: this.wounds, pieces, hangings: this.hangings,
        };
        addMatterColors(ctx.palette);
        const matter = new MatterHits(tools);
        this.hulls = new HullHits(tools, matter);
        this.walls = new WallHits(tools, matter);
        this.bodies = new BodyHits(tools);
        this.scenery = new SceneryHits(tools);
        this.standing = new StandingHits(tools, matter);
        this.onQualityChange(ctx.quality);
        ctx.source.settings.gore.onChange.subscribe(this.handleSwitch);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.surfaces.connect(world, this.ctx.models);
        this.bodies.connect(world);
        const { models } = this.ctx;
        models.findWounds = (thing) => {
            const state = this.state.find(thing), struckAt = this.standing.findHeight(thing);
            return state || struckAt !== undefined ? { marks: state?.marks ?? [], lost: state ? this.hulls.findLost(thing as HitTarget, state) : [], struckAt } : undefined;
        };
        models.shake = (thing, dirX, dirZ, strength) => {
            this.standing.shake(thing, dirX, dirZ, strength);
            return !!this.surfaces.getFigure(thing);
        };
        this.blows = new MatchBlows(world, this.ctx.ground, this.surfaces, this);
        const forget = ({ target }: { target: object }) => {
            this.state.forget(target);
            this.coats.forget(target);
            this.bodies.forget(target);
        };
        world.on(EventType.ObjectDestroy, forget);
        world.on(EventType.ObjectUnspawn, forget);
    }
    onQualityChange(profile: QualityProfile): void {
        this.state.setLimits(LIMITS[profile.tier]);
        this.layer.applyQuality(profile);
        this.coats.applyQuality(profile);
        this.wounds.isFine = profile.tier >= EffectsQuality.High;
        this.hangings.applyQuality(profile);
        this.standing.applyQuality(profile);
    }
    update(frame: VfxFrame): void {
        this.blows?.update();
        this.timeline.update(frame.dt);
        this.state.update(frame.dt, this.ctx.models.isShown ? this.ctx.weather.rain : 0);
        this.surfaces.update(frame.realDt);
        this.layer.begin();
        this.coats.begin();
        this.wounds.begin();
        this.hangings.begin(frame.dt);
        if (this.ctx.models.isShown && this.ctx.quality.tier > EffectsQuality.Minimal) {
            // Long before the first hit, so that nobody waits for its mark.
            this.picture.prepare();
            if (this.world) {
                this.bodies.prepare(this.world.scan, frame.dt);
            }
        }
        const { scan } = this.world ?? {}, { version } = this.ctx.models, isNewView = version !== this.view;
        this.view = version;
        for (const list of scan ? [scan.vehicles, scan.aircraft, scan.buildings, scan.infantry] : []) {
            for (const target of list as HitTarget[]) {
                const state = this.follow(target, target.healthTrait?.health ?? 100);
                if (!state) {
                    continue;
                }
                state.waited += frame.dt;
                if (!isNewView && this.rests(target, state)) {
                    continue;
                }
                if (this.surfaces.isShown(target)) {
                    this.adapt(target, state);
                    this.show(target, state, frame);
                }
                else {
                    state.look(false);
                }
            }
        }
        this.standing.update(frame.dt);
        this.scars.update(this.state.now);
        this.hangings.end((target, mark) => !!this.state.find(target)?.marks.length && !this.state.find(target)!.marks.includes(mark));
        this.layer.end();
    }
    private show(target: HitTarget, state: TargetState, { time, realDt }: VfxFrame): void {
        const { look } = this;
        look.dt = state.waited;
        look.time = time;
        look.realDt = realDt;
        const reactions = this.choose(target);
        reactions.update(target, state, look);
        state.look(!!state.isOnModel && !!reactions.rests?.(target, state));
    }
    /** Most of those who were ever hit stand there and have their marks painted on. Nobody has to look at them in every frame, see `rests` of the reactions. */
    private rests(target: HitTarget, state: TargetState): boolean {
        return state.isQuiet && state.waited < REST_SECONDS && !target.isMoving && !target.isFiring && !state.isBusy && !state.hasNewMarks;
    }
    /** Something was hit. */
    strike(blow: Blow): void {
        const { target, before, health } = blow;
        if (this.ctx.quality.tier <= EffectsQuality.Minimal || !this.isSeen(target)) {
            return;
        }
        if (isScenery(target)) {
            if (!this.standing.strike(blow) && target.isOverlay()) {
                this.scenery.strike(blow);
            }
            return;
        }
        if (target.isInfantry()) {
            this.bodies.bleed(blow, this.world!.scan);
        }
        const state = this.follow(target, before) ?? this.state.open(target);
        state.health = health;
        if (health > 0) {
            this.choose(target).strike(blow, state);
        }
    }
    /** A shot came down somewhere. */
    arrive(arrival: Arrival): void {
        const { x, z } = arrival;
        if (this.ctx.quality.tier > EffectsQuality.Minimal && this.world!.isRevealed(x, z)) {
            this.bodies.arrive(arrival, this.world!.scan.infantry);
        }
    }
    smear(vehicle: HitTarget): void {
        if (this.ctx.quality.tier > EffectsQuality.Minimal && this.isSeen(vehicle)) {
            this.bodies.smear(vehicle);
        }
    }
    dispose(): void {
        if (this.ctx) {
            this.ctx.source.settings.gore.onChange.unsubscribe(this.handleSwitch);
            this.ctx.models.findWounds = this.ctx.models.shake = undefined;
        }
        this.timeline.clear();
        this.state.clear();
        this.layer?.dispose();
        this.wounds?.dispose();
        this.hangings?.dispose();
        this.standing?.dispose();
        this.coats?.dispose();
        this.picture?.dispose();
    }
    /** When the view changes, the marks are made anew on what shows the target now: a model is larger than the picture. */
    private adapt(target: HitTarget, state: TargetState): void {
        const isOnModel = !!this.surfaces.getFigure(target);
        if (state.isOnModel === !isOnModel && !target.isInfantry()) {
            this.choose(target).wear(target, this.state.clean(target));
        }
        state.isOnModel = isOnModel;
    }
    /**
     * Catches up with what happened to the health of a target where no hit was seen: repairs, and damage out of sight.
     * @param health Percent, right now or just before a hit
     */
    private follow(target: HitTarget, health: number): TargetState | undefined {
        const known = this.state.find(target);
        const before = known?.health ?? 100;
        if (!target.isSpawned || health === before) {
            return known;
        }
        if (health > before) {
            const mended = this.state.mend(target, health);
            this.choose(target).mend?.(target, mended);
            return known;
        }
        const state = this.state.open(target);
        state.health = health;
        const { width, height } = target.art?.foundation ?? { width: 1, height: 1 };
        this.choose(target).wear(target, Math.floor(((before - health) / WEAR_PER_MARK) * Math.max(1, (width * height) / USUAL_CELLS)));
        return state;
    }
    private handleSwitch = (isGory: boolean) => {
        if (!isGory) {
            this.state.wash(0);
        }
    };
    private choose(target: HitTarget): Reactions {
        return target.isBuilding() ? this.walls : target.isInfantry() || this.isCreature(target) ? this.bodies : this.hulls;
    }
    /** Dolphins and squids: vehicles for the match, but they have a body. In the classic view they are pictures. */
    private isCreature(target: HitTarget): boolean {
        return target.isVehicle() && !!target.rules?.organic && !!target.rules.naval && !!this.surfaces.getFigure(target);
    }
    /** Hits must not give away what is cloaked, submerged, in the shroud or poses as a tree. */
    private isSeen(target: HitTarget): boolean {
        if (isScenery(target)) {
            const { x, y, z } = target.position.worldPosition;
            return this.ctx.view.contains(x, y, z, MARGIN) && this.world!.isRevealed(x, z);
        }
        const { vehicles, aircraft, buildings, infantry } = this.world!.scan;
        const list = target.isBuilding() ? buildings : target.isVehicle() ? vehicles : target.isAircraft() ? aircraft : infantry;
        return list.includes(target) && (target.isBuilding() || this.surfaces.isShown(target));
    }
}
/** Walls, bridges and other things of the map that belong to nobody, and what grows and stands there. */
function isScenery(target: HitTarget): boolean {
    return target.isOverlay() || !!target.isTerrain?.();
}
