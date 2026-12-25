import { Crowd } from "@/engine/view3d/things/Crowd";
import { EventType } from "@/game/event/EventType";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { warmTurbines } from "../air/turbines";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { Treading } from "../ore/Treading";
import { Airflow } from "./Airflow";
import { Dirt, passDirt } from "./Dirt";
import { Downdraft } from "./Downdraft";
import { Engine } from "./Engine";
import { Flight } from "./Flight";
import { Grounding } from "./Grounding";
import { Harvest } from "./Harvest";
import { Litter } from "./Litter";
import { Mover, Roster } from "./Mover";
import { Splashes } from "./splash/Splashes";
import { Steps } from "./Steps";
import { Struggle } from "./Struggle";
import { TrafficKit } from "./TrafficKit";
import { MatchUnit, type TrafficUnit } from "./TrafficUnit";
import { Treads } from "./Treads";
import { Drive, UnitProfiles, type UnitProfile } from "./UnitProfile";
import { Wake } from "./Wake";
const MAX_UNITS = 240;
/** Below this zoom people are small enough to take turns, see `Crowd`. */
const SMALL = 1.6;
const WALKERS = new Set([Drive.Boots, Drive.Legs, Drive.Paws]);
/** Damage of a tank gun that rocks the vehicle. Smaller guns do not. */
const HEAVY_SHOT = 30;
const BIG_SHOT = 100;
/** Pixels around the screen in which take-offs and shots still matter. */
const MARGIN = 100;
/** The small life around moving units: dust, tracks, splashes, wakes, foot prints, exhaust, rotor wind. */
export class TrafficModule implements VfxModule {
    readonly name = "traffic";
    private ctx!: VfxContext;
    private kit!: TrafficKit;
    private grounding!: Grounding;
    private treads!: Treads;
    private engine!: Engine;
    private splashes!: Splashes;
    private struggle!: Struggle;
    private steps!: Steps;
    private wake!: Wake;
    private downdraft!: Downdraft;
    private airflow!: Airflow;
    private flight!: Flight;
    private harvest!: Harvest;
    private treading!: Treading;
    private litter!: Litter;
    private dirt!: Dirt;
    private world?: VfxWorld;
    private profiles = new UnitProfiles();
    private roster = new Roster(MAX_UNITS);
    private guests = new Map<number, TrafficUnit>();
    /** Those of the roster that can be seen in this frame. */
    private readonly present: Mover[] = [];
    private readonly crowd = new Crowd();
    /** The look at the scene that the roster comes from, see `SceneScan`. */
    private mustered?: number;
    private getUnits = (): any[] => this.world!.game.getWorld().getAllObjects();
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        const kit = (this.kit = new TrafficKit(ctx));
        this.grounding = new Grounding(ctx, kit.footing);
        this.treads = new Treads(kit);
        this.engine = new Engine(kit);
        this.splashes = new Splashes(kit);
        this.struggle = new Struggle(kit, this.splashes);
        this.steps = new Steps(kit, this.splashes);
        this.wake = new Wake(kit);
        this.downdraft = new Downdraft(kit, this.wake);
        this.airflow = new Airflow(ctx);
        this.flight = new Flight(kit);
        this.harvest = new Harvest(kit);
        this.treading = new Treading(kit);
        this.litter = new Litter(kit);
        ctx.source.settings.gore.onChange.subscribe(this.handleGore);
        this.dirt = new Dirt(ctx, kit.footing, (unit, amount, dampness) =>
            this.world!.renderableManager?.getRenderableByGameObject(unit)?.setDirt?.(amount, dampness));
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.profiles = new UnitProfiles(world.voxels);
        this.kit.footing.look.setArt(world.theater);
        world.on(EventType.WeaponFire, ({ weapon, gameObject }) => this.handleShot(weapon, gameObject));
        world.on(EventType.ObjectLiftOff, ({ gameObject }) => this.handleGust(gameObject));
        world.on(EventType.ObjectLand, ({ gameObject }) => this.handleGust(gameObject));
        world.on(EventType.ShipSubmergeChange, ({ target }) => this.handleDive(target));
        // A yard is as dirty as the truck that it was, and the truck as the yard.
        world.on(EventType.ObjectMorph, ({ from, to }) => {
            passDirt(from, to);
            this.ctx.covers?.pass(from, to);
        });
        // It comes back as a new unit at its new place, without a trail between the two.
        world.on(EventType.ObjectTeleport, ({ target }) => {
            this.roster.movers.delete(target?.id);
            this.mustered = undefined;
        });
    }
    /** Follows a unit that does not belong to a match until `leave` is called. */
    follow(unit: TrafficUnit): void {
        this.guests.set(unit.id, unit);
    }
    leave(id: number): void {
        this.guests.delete(id);
    }
    /**
     * Dust and drops when a vehicle fires a heavy gun.
     * @param dirX Direction of the shot on the ground as a unit vector
     * @param power 1 = a big tank gun
     */
    recoil(x: number, y: number, z: number, dirX: number, dirZ: number, profile: UnitProfile, power: number): void {
        this.engine.recoil(x, y, z, dirX, dirZ, profile, power);
    }
    /** Ring of dust or spray of something that takes off or lands. */
    gust(x: number, y: number, z: number, radius: number, strength: number): void {
        this.downdraft.burst(x, y, z, radius, strength);
    }
    /** Something that swims comes up from below or dives. */
    breach(unit: TrafficUnit, rising: boolean): void {
        this.wake.breach(new Mover(unit), rising);
    }
    update({ dt, time }: VfxFrame): void {
        if (!dt) {
            return;
        }
        const { movers } = this.roster;
        const { traction, quality } = this.ctx;
        const { present, crowd } = this;
        const isNewRoster = this.muster();
        if (isNewRoster) {
            traction.clear();
        }
        // Without the motion module nobody would show a slide.
        const maySlide = quality.tier !== EffectsQuality.Minimal;
        present.length = 0;
        let moving = 0;
        crowd.begin(this.ctx.view.zoom < SMALL, dt);
        for (const mover of movers.values()) {
            if (mover.sleeps(dt)) {
                present.push(mover);
                if (isNewRoster) {
                    traction.set(mover.unit.id, mover.traction);
                }
                continue;
            }
            if (mover.unit.silent) {
                mover.reset();
                traction.delete(mover.unit.id);
                continue;
            }
            const isWalking = WALKERS.has(mover.unit.profile.drive) && !mover.unit.parachuting;
            mover.waited += dt;
            if (isWalking) {
                crowd.count();
            }
            mover.waits = isWalking && mover.moving && !crowd.isTurnOf(mover.unit.id);
            if (!mover.waits) {
                this.grounding.update(mover, mover.waited, maySlide);
                mover.update(mover.waited);
                mover.waited = 0;
                traction.set(mover.unit.id, mover.traction);
            }
            moving += mover.moving ? 1 : 0;
            present.push(mover);
        }
        this.kit.setCrowd(moving);
        this.splashes.begin(movers, dt);
        this.struggle.begin(present);
        for (const mover of present) {
            if (mover.waits) {
                continue;
            }
            if (mover.isAsleep) {
                // What falls lands on those who only stand there too.
                this.litter.update(mover);
            }
            else {
                this.trace(mover, dt);
                this.splashes.update(mover);
            }
        }
        this.harvest.step(dt);
        this.kit.prints.update(dt);
        if (this.world) {
            this.dirt.update(dt, time, this.getUnits);
        }
    }
    onQualityChange(profile: QualityProfile): void {
        this.kit.setQuality(profile);
    }
    dispose(): void {
        this.ctx.source.settings.gore.onChange.unsubscribe(this.handleGore);
        this.ctx.traction.clear();
        this.roster.clear();
        this.guests.clear();
        this.harvest.dispose();
        this.kit.dispose();
    }
    private trace(mover: Mover, dt: number): void {
        this.airflow.update(mover);
        this.litter.update(mover);
        switch (mover.unit.profile.drive) {
            case Drive.Tracks:
            case Drive.Wheels:
                this.treads.update(mover);
                this.treading.drive(mover);
                this.struggle.update(mover);
                this.engine.update(mover);
                this.harvest.update(mover, dt);
                break;
            case Drive.Legs:
            case Drive.Paws:
                this.steps.update(mover);
                this.treading.walk(mover);
                this.struggle.stumble(mover);
                break;
            case Drive.Boots:
                this.walk(mover);
                break;
            case Drive.Hover:
                this.downdraft.skirt(mover);
                break;
            case Drive.Ship:
                this.wake.update(mover);
                break;
            case Drive.Fins:
                this.wake.paddle(mover);
                break;
            case Drive.Rotor:
                this.downdraft.rotor(mover);
                if (this.isAloft(mover)) {
                    warmTurbines(mover, this.ctx.models);
                }
                break;
            case Drive.Wings:
            case Drive.Jet:
                this.downdraft.rotor(mover);
                this.flight.plane(mover, dt);
                break;
            case Drive.Jetpack:
                if (this.isAloft(mover)) {
                    this.flight.jetpack(mover);
                }
                else {
                    this.steps.update(mover);
                }
                break;
        }
    }
    private walk(mover: Mover): void {
        if (mover.touchedDown) {
            this.gust(mover.x, mover.y, mover.z, 14, 0.45);
        }
        else if (!mover.parachuting) {
            this.steps.update(mover);
            this.treading.walk(mover);
            this.struggle.stumble(mover);
        }
    }
    private isAloft({ x, y, z }: Mover): boolean {
        return this.kit.footing.heightOf(x, y, z) > 15;
    }
    /** Finds out who is on the screen, whenever the scene was looked through again. Returns whether it was. */
    private muster(): boolean {
        const { roster, guests, world } = this;
        const version = world?.scan.version;
        if (version !== undefined && version === this.mustered && !guests.size) {
            return false;
        }
        this.mustered = version;
        for (const unit of guests.values()) {
            if (!roster.keep(unit.id)) {
                roster.add(unit);
            }
        }
        if (world) {
            this.musterAll(world.scan.vehicles, world);
            this.musterAll(world.scan.infantry, world);
            this.musterAll(world.scan.aircraft, world);
        }
        roster.sweep();
        return true;
    }
    private musterAll(objects: any[], world: VfxWorld): void {
        for (const object of objects) {
            if (object.isSpawned && !this.roster.keep(object.id)) {
                this.roster.add(new MatchUnit(object, this.profiles.get(object), world));
            }
        }
    }
    private handleShot(weapon: any, unit: any): void {
        const damage = weapon?.rules?.damage ?? 0;
        if (!weapon?.projectileRules?.arcing || damage < HEAVY_SHOT || !unit?.isVehicle?.() || !this.isInSight(unit)) {
            return;
        }
        const { x, y, z } = unit.position.worldPosition;
        const angle = ((unit.turretTrait?.facing ?? unit.direction ?? 0) * Math.PI) / 180;
        const profile = this.profiles.get(unit);
        if (this.kit.footing.heightOf(x, y, z) < profile.top) {
            this.recoil(x, y, z, -Math.sin(angle), -Math.cos(angle), profile, Math.min(1.2, Math.max(0.4, damage / BIG_SHOT)));
        }
    }
    private handleGust(object: any): void {
        if (object && this.isInSight(object)) {
            const { x, y, z } = object.position.worldPosition;
            const { drive, front } = this.profiles.get(object);
            if (drive === Drive.Jetpack) {
                this.gust(x, y, z, 14, 0.35);
            }
            else if (drive !== Drive.None) {
                this.gust(x, y, z, front, 1);
            }
        }
    }
    private handleDive(ship: any): void {
        // Seen until now or from now on. Its cloak changes a moment earlier or later.
        if (ship && this.isOnScreen(ship)) {
            this.breach(new MatchUnit(ship, this.profiles.get(ship), this.world!), !ship.submergibleTrait?.isSubmerged());
        }
    }
    private handleGore = (enabled: boolean): void => {
        if (!enabled) {
            this.kit.prints.clear();
            this.roster.movers.forEach(({ soles }) => soles.clean());
        }
    };
    private isInSight(object: any): boolean {
        return this.isOnScreen(object) && !object.cloakableTrait?.isCloaked();
    }
    private isOnScreen(object: any): boolean {
        const { x, y, z } = object.position.worldPosition;
        return this.ctx.view.contains(x, y, z, MARGIN) && this.world!.isRevealed(x, z);
    }
}
