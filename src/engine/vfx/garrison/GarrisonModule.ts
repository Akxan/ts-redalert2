import { EventType } from "@/game/event/EventType";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
import { PlantC4Task } from "@/game/gameobject/task/PlantC4Task";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { UnitProfiles } from "../traffic/UnitProfile";
import { getFabric } from "../wreck/match/describe";
import { House } from "./House";
import { HousePlans } from "./HousePlans";
import type { DrawnPerson, GarrisonContext, MatchBuilding, MatchPerson, Tracer } from "./tools";
import type { Leaving } from "./walkers";
import { setWhereabouts } from "./whereabouts";
import { WindowFx } from "./WindowFx";
/** Seconds between two looks at the houses on the screen. */
const LOOKING = 0.25;
/** Soldiers in buildings: they run in through the door, fight from the windows and come out again. Empty houses cost nothing. */
export class GarrisonModule implements VfxModule {
    readonly name = "garrison";
    private ctx!: GarrisonContext;
    private world?: VfxWorld;
    private fx!: WindowFx;
    private profiles?: UnitProfiles;
    private readonly plans = new HousePlans();
    private readonly houses = new Map<MatchBuilding, House>();
    /** Who is in which building. Whoever comes back to the map comes out of it. */
    private homes = new WeakMap<object, MatchBuilding>();
    /** They still come out of houses that are gone. */
    private goers: Leaving[] = [];
    /** Of the models, see `ModelPlaces.version`. */
    private version = -1;
    private clock = 0;
    /** @param tracer Leaves the foot prints of those whom the match does not move */
    constructor(private readonly tracer: Tracer) { }
    init(ctx: VfxContext): void {
        this.ctx = ctx as GarrisonContext;
        this.fx = new WindowFx(this.ctx);
        const { signals } = ctx;
        signals.strike.on((strike) => this.houses.forEach((house) => house.strike(strike, strike.force)));
        signals.blast.on((blast) => this.houses.forEach((house) => house.blast(blast, blast.power)));
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.profiles = new UnitProfiles(world.voxels);
        world.on(EventType.EnterObject, ({ target, source }) => this.receive(target, source));
        world.on(EventType.ObjectSpawn, ({ gameObject }) => this.release(gameObject));
        world.on(EventType.WeaponFire, ({ gameObject }) => this.houses.get(gameObject)?.fire());
        for (const type of [EventType.ObjectUnspawn, EventType.ObjectDestroy]) {
            world.on(type, ({ gameObject, target }) => this.forget(gameObject ?? target));
        }
    }
    update({ dt, time }: VfxFrame): void {
        const { ctx: { models }, houses, goers, world, plans } = this;
        if (!world) {
            return;
        }
        if (models.version !== this.version) {
            this.clear();
            this.version = models.version;
        }
        if (!this.isShown) {
            houses.size && this.clear();
            return;
        }
        this.fx.begin();
        this.clock -= dt;
        const isLooking = this.clock <= 0;
        if (isLooking) {
            this.clock = LOOKING;
            this.look();
        }
        plans.update();
        for (const [building, house] of houses) {
            const figure = models.find(building);
            if (!figure || figure.model.name !== house.model.name) {
                this.forget(building);
                continue;
            }
            isLooking && house.look();
            house.update(dt, time, world.game.currentTick, figure);
            if (house.isDone && !building.garrisonTrait?.isOccupied()) {
                this.forget(building);
            }
        }
        for (let i = goers.length - 1; i >= 0; i--) {
            goers[i].update(dt, Infinity);
            if (goers[i].isGone) {
                goers.splice(i, 1);
            }
        }
    }
    onQualityChange(): void {
        this.clear();
    }
    dispose(): void {
        this.clear();
        this.plans.clear();
    }
    private get isShown(): boolean {
        return this.ctx.models.isShown && this.ctx.quality.tier > EffectsQuality.Minimal;
    }
    /** Finds the houses that somebody holds, and works out the ones to which somebody is on his way. */
    private look(): void {
        const { scan } = this.world!, { models, quality } = this.ctx, canForesee = quality.tier > EffectsQuality.Low;
        for (const building of scan.buildings as MatchBuilding[]) {
            if (building.garrisonTrait && !this.houses.has(building)) {
                if (building.garrisonTrait.isOccupied()) {
                    this.open(building, false);
                }
                else if (canForesee) {
                    const figure = models.find(building);
                    figure?.isVisible && this.plans.foresee(figure.model.whole ?? figure.model, true);
                }
            }
        }
        for (const person of scan.infantry as MatchPerson[]) {
            const task = person.unitOrderTrait?.getCurrentTask();
            if (task instanceof EnterBuildingTask && !(task instanceof PlantC4Task)) {
                this.findPlan(task.target);
            }
        }
    }
    private findPlan(building: MatchBuilding): ReturnType<HousePlans["find"]> {
        const figure = this.ctx.models.find(building);
        return figure && this.plans.find(figure.model.whole ?? figure.model, !!building.garrisonTrait);
    }
    /** @param isKnown One sees how they come there */
    private open(building: MatchBuilding, isKnown: boolean): House | undefined {
        let house = this.houses.get(building);
        const figure = house ? undefined : this.ctx.models.find(building), plan = figure && this.findPlan(building);
        if (plan) {
            house = new House(this.ctx, this.fx, this.tracer, building, plan, getFabric(building as object as Parameters<typeof getFabric>[0]), figure.place, isKnown);
            if (!this.ctx.models.furnish(building, house)) {
                return undefined;
            }
            this.houses.set(building, house);
        }
        return house;
    }
    /** Somebody has got to a building, and the match takes him away. */
    private receive(target: MatchBuilding, person: MatchPerson): void {
        if (!target.isBuilding() || !person.isInfantry() || person.unitOrderTrait?.getCurrentTask() instanceof PlantC4Task) {
            return;
        }
        this.homes.set(person, target);
        const { x, y, z } = person.position.worldPosition;
        if (!this.isShown || !this.ctx.view.contains(x, y, z, 0) || !this.world!.isRevealed(x, z)) {
            return;
        }
        const house = this.open(target, true), stride = house && (this.world!.renderableManager.getRenderableByGameObject(person) as DrawnPerson | undefined)?.modelStride;
        const body = house && this.ctx.models.takeBody(person);
        if (body) {
            house.receive(person, body, this.profiles!.get(person as never), stride ?? 0);
        }
    }
    /** Somebody comes to the map: out of a house, if he was in one. */
    private release(person: MatchPerson): void {
        const home = this.homes.get(person);
        if (!home) {
            return;
        }
        this.homes.delete(person);
        const drawn = this.world!.renderableManager.getRenderableByGameObject(person) as DrawnPerson | undefined;
        const house = this.isShown && drawn && home.isSpawned ? this.houses.get(home) : undefined;
        if (house?.isShown) {
            house.release(person, drawn!, this.profiles!.get(person as never), false);
        }
        else {
            setWhereabouts(person);
        }
    }
    private forget(building: MatchBuilding): void {
        const house = this.houses.get(building);
        if (house) {
            const { models } = this.ctx;
            this.houses.delete(building);
            this.goers.push(...house.remove(models.version));
            models.furnish(building);
        }
    }
    private clear(): void {
        const { houses, goers, version, ctx: { models } } = this;
        for (const [building, house] of houses) {
            goers.push(...house.remove(version));
            models.furnish(building);
        }
        houses.clear();
        goers.forEach((goer) => goer.release());
        goers.length = 0;
    }
}
