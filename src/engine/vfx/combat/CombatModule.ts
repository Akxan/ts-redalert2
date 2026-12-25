import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import type { BlastKind } from "../core/VfxSignals";
import type { HitSurfaces } from "../hits/HitSurfaces";
import { Aftermath } from "./Aftermath";
import { BlastFx, type HitBlast } from "./BlastFx";
import { Budget } from "./Budget";
import { BuildingEntry } from "./BuildingEntry";
import { CombatTypes } from "./CombatTypes";
import { Crowd } from "./Crowd";
import { FlightFx } from "./FlightFx";
import type { Arrival } from "./ground/arrival";
import { GroundHits } from "./ground/GroundHits";
import { GroundFire } from "./GroundFire";
import { GroundMatter } from "./GroundMatter";
import { HitFinder } from "./HitFinder";
import { RockTargets } from "../breach/shots/RockTargets";
import { ImpactFx, type HitMaterial } from "./ImpactFx";
import { MatchHits } from "./MatchHits";
import { MatchShots } from "./MatchShots";
import { MuzzleFx } from "./MuzzleFx";
import { NukeFx } from "./NukeFx";
import { ReloadFx } from "./ReloadFx";
import type { Shot } from "./Shot";
import { SmokeSources } from "./SmokeSources";
import { StandingObjects } from "./StandingObjects";
import { Timeline } from "./Timeline";
const MAX_PLANNED = 400;
const MAX_SMOKE_SOURCES = 48;
const MAX_FLYING = 96;
/** Ticks per second at the usual match speed, for places without a match. */
const TICKS_PER_SECOND = 30;
/** The match goes on while the browser does not draw it, in a hidden tab for example. */
const MAX_UNSEEN_TICKS = 45;
/** Firing, reloading, hits and explosions of all conventional weapons and the nuclear missile. */
export class CombatModule implements VfxModule {
    readonly name = "combat";
    impacts!: ImpactFx;
    flight!: FlightFx;
    fires!: GroundFire;
    reloads!: ReloadFx;
    /** What flies out of the ground in the 3D view. */
    ground!: GroundHits;
    private ctx!: VfxContext;
    private muzzle!: MuzzleFx;
    private blasts!: BlastFx;
    private nuke!: NukeFx;
    private aftermath!: Aftermath;
    private smoke!: SmokeSources;
    private timeline = new Timeline(MAX_PLANNED);
    private crowd = new Crowd();
    private lights = new Budget(0);
    private casings = new Budget(0);
    private magazines = new Budget(0);
    private marks = new Budget(0);
    private ticks = 0;
    private closed = false;
    private readTicks?: () => number;
    private isRevealed: (x: number, z: number) => boolean = () => true;
    /** @param surfaces Shared with the marks that hits leave behind */
    constructor(private surfaces?: HitSurfaces) { }
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        const types = new CombatTypes(ctx, this.marks);
        const matter = new GroundMatter(ctx, types.palettes);
        this.smoke = new SmokeSources(ctx.particles, ctx.random, MAX_SMOKE_SOURCES);
        this.reloads = new ReloadFx(ctx, types, this.smoke, this.casings, this.magazines);
        this.muzzle = new MuzzleFx(ctx, types, this.timeline, this.lights, this.reloads, matter);
        this.ground = new GroundHits(ctx, types, this.timeline, matter);
        this.impacts = new ImpactFx(ctx, types, this.timeline, matter, this.marks, this.ground);
        this.fires = new GroundFire(ctx, types, this.lights);
        this.nuke = new NukeFx(ctx, types, this.timeline, this.fires, matter);
        this.blasts = new BlastFx(ctx, types, this.timeline, this.smoke, this.crowd, this.fires, this.nuke, matter, this.ground);
        this.flight = new FlightFx(ctx, types, matter, MAX_FLYING, (x, z) => this.isRevealed(x, z));
        this.aftermath = new Aftermath(ctx, types, this.timeline, this.fires, this.smoke);
        ctx.zeros.onStrike.on((zero) => this.isRevealed(zero.x, zero.z) && this.aftermath.start(zero));
        this.onQualityChange(ctx.quality);
        ctx.signals.blast.on((blast) => {
            if (!this.closed) {
                this.blasts.explode(blast, this.isRevealed(blast.x, blast.z));
            }
        });
    }
    connect(world: VfxWorld): void {
        this.ctx.signals.scald.on(({ x, y, z, power, isBolt }) => !this.closed && world.isRevealed(x, z) && this.ground.scald(x, y, z, power, isBolt));
        this.isRevealed = world.isRevealed;
        this.readTicks = () => world.game.currentTick;
        this.ticks = this.readTicks();
        this.surfaces?.connect(world, this.ctx.models);
        const { ground, random } = this.ctx;
        const hits = new HitFinder(ground, random, new StandingObjects(world, ground), world.imageFinder && new BuildingEntry(world), this.surfaces,
            new RockTargets(world, ground, random, this.surfaces));
        new MatchShots(this.ctx, world, this, hits);
        new MatchHits(this.ctx, world, this, hits);
    }
    /** False while nobody looks, so that nothing piles up until somebody does. */
    get isWatched(): boolean {
        return !this.readTicks || this.readTicks() - this.ticks < MAX_UNSEEN_TICKS;
    }
    onQualityChange(profile: QualityProfile): void {
        this.lights.limit = Math.floor(profile.groundLights * 0.4);
        this.casings.limit = Math.floor(profile.maxBodies * 0.25);
        this.magazines.limit = Math.max(2, Math.floor(profile.maxBodies * 0.04));
        // Every new mark takes the place of the oldest one, which can be a corpse or a wreck.
        this.marks.limit = Math.floor(profile.maxDecals * 0.1);
        this.ground.setQuality(profile);
    }
    update({ dt }: VfxFrame): void {
        this.ticks = this.readTicks?.() ?? this.ticks + dt * TICKS_PER_SECOND;
        this.lights.update(dt);
        this.casings.update(dt);
        this.magazines.update(dt);
        this.marks.update(dt);
        this.crowd.update(dt);
        this.ground.update(dt);
        this.timeline.update(dt);
        this.reloads.update(this.ticks);
        this.flight.update(dt);
        this.fires.update(dt);
        this.smoke.update(dt, this.ctx.amount(100) / 100);
        this.nuke.update(dt);
        this.aftermath.update(dt);
    }
    /** Fires a weapon: flash, smoke, light, tracers. */
    fire(shot: Shot): void {
        this.muzzle.fire(shot);
    }
    /**
     * Fires a weapon and shows how it is reloaded.
     * @param shooter Whoever fired, to count its shots
     * @param cooldown Match ticks until the next shot
     * @param burstOver False while more shots of the same burst follow
     */
    fireAndReload(shooter: object, shot: Shot, cooldown: number, burstOver: boolean): void {
        this.muzzle.fire(shot);
        this.reloads.shoot(shooter, shot, this.ticks, cooldown, burstOver);
    }
    /** Bright line of a bullet, for a shooter who is off the screen. */
    trace(shot: Shot): void {
        this.muzzle.trace(shot);
    }
    /** Hit of a bullet. `dx, dz` is the direction of its flight on the map. */
    impact(x: number, y: number, z: number, material: HitMaterial, dx: number, dz: number): void {
        this.impacts.hit(x, y, z, material, dx, dz);
    }
    /**
     * Tells all modules about an explosion. This one draws it and changes the ground.
     * Where nobody sees it, only the ground changes.
     * @param arrival What came in and from where, if it was a shot
     */
    explode(x: number, y: number, z: number, power: number, kind: BlastKind, material?: HitMaterial, arrival?: Arrival): void {
        const blast: HitBlast = { x, y, z, power, kind, material, arrival };
        if (this.isWatched && this.isRevealed(x, z)) {
            this.ctx.signals.blast.emit(blast);
        }
        else {
            this.blasts.explode(blast, false);
        }
    }
    /** Sets an area of the ground on fire. */
    ignite(x: number, y: number, z: number, radius: number, count: number): void {
        this.fires.ignite(x, y, z, radius, count);
    }
    dispose(): void {
        this.closed = true;
        this.timeline.clear();
        this.reloads?.clear();
        this.flight?.clear();
        this.fires?.clear();
        this.smoke?.clear();
        this.nuke?.dispose();
        this.aftermath?.clear();
        this.ground?.dispose();
    }
}
