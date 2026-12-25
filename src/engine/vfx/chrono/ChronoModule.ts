import { EventType } from "@/game/event/EventType";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { SuperWeaponStatus } from "@/game/SuperWeapon";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { Figure } from "@/engine/view3d/model/Figure";
import { Phase } from "@/engine/view3d/phase/Phase";
import type { LampSink } from "../core/LampLight";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { makesWeapon } from "../energy/makesWeapon";
import { MarkKind, SurfaceMarks } from "../marks/SurfaceMarks";
import { DeepLamps } from "../glow/DeepLamps";
import { GlowStrokes } from "../glow/GlowStrokes";
import { AirDust } from "./airDust";
import { Choice } from "./Choice";
import { ChronoMachine, type MachineState } from "./ChronoMachine";
import { TICKS_PER_SECOND, TILE, type ChronoContext } from "./ChronoContext";
import { Cubes } from "./Cubes";
import { Rifts } from "./Rifts";
import { Rupture, RuptureKind } from "./Rupture";
import { Travellers, Way } from "./Travellers";
/** Radius of the ball of the chronosphere: it holds three by three cells. */
const SPHERE = 2.3 * TILE;
/** Cubes in the air at the same time, by quality level from Auto to Ultra. */
const CUBES = [0, 0, 500, 1400, 2800, 4400];
const MAX_RUPTURES = 14;
/** Lines of light around the machines, by quality level from Auto to Ultra. */
const STROKES = [0, 220, 400, 700, 1000, 1200];
const MARKS = 16;
/** Ticks after which a hole closes though the match has moved nothing through it. */
const LATE = 6;
/** Ticks in which a single thing leaves the place that it has jumped away from. */
const QUICK = 11;
interface Point {
    x: number;
    y: number;
    z: number;
}
/** One use of the chronosphere. */
interface Shift {
    /** Tiles in the middle of both places. */
    from: { rx: number; ry: number };
    to: { rx: number; ry: number };
    leave?: Rupture;
    arrive?: Rupture;
    ticks: number;
}
/**
 * Jumps through time in the 3D view: the chronosphere, miners and soldiers who jump on their own, and what the weapon of the
 * legionnaires erases. The classic view keeps the strokes of `energy/timeEffects.ts`.
 */
export class ChronoModule implements VfxModule {
    readonly name = "chrono";
    readonly comesLate = true;
    private ctx!: ChronoContext;
    private world?: VfxWorld;
    private dust!: AirDust;
    private travellers!: Travellers;
    private stage?: typeof viewFrame.stage;
    private rifts?: Rifts;
    private marks?: SurfaceMarks;
    private strokes?: GlowStrokes;
    /** The buildings of the chronosphere that one has seen. */
    private readonly machines = new Map<any, ChronoMachine>();
    private readonly deep = new DeepLamps();
    private readonly state: MachineState = { hasPower: false, charge: 0, isReady: false };
    private readonly ruptures: Rupture[] = [];
    /** What the player is about to send away. */
    private readonly choice = new Choice(SPHERE);
    private shifts: Shift[] = [];
    /** Figures of our own that stand for something that has just left. */
    private readonly ghosts: { figure: Figure; version: number; thing: object }[] = [];
    /** Somebody is there who can travel through time. */
    private wanted?: object;
    private primed?: { figure: Figure; phase: Phase };
    init(ctx: VfxContext): void {
        this.ctx = ctx as ChronoContext;
        this.dust = new AirDust(this.ctx);
        this.travellers = new Travellers(this.ctx);
        this.ctx.lamps.add({ light: (lamps: LampSink) => this.shine(lamps) } as never);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        const objects = world.game.getWorld(), look = world.guard((thing: any) => {
            if (!this.wanted && (thing.rules?.teleporter || makesWeapon(thing, SuperWeaponType.ChronoSphere, world.game.rules))) {
                this.wanted = thing;
            }
        });
        objects.getAllObjects().forEach(look);
        objects.onObjectSpawned.subscribe(look);
        world.onDispose(() => objects.onObjectSpawned.unsubscribe(look));
        world.on(EventType.SuperWeaponActivate, ({ target: type, owner, atTile, atTile2 }: { target: SuperWeaponType; owner: any; atTile: any; atTile2: any }) => {
            if (type === SuperWeaponType.ChronoSphere && atTile && atTile2 && viewFrame.isSolid) {
                this.shift(atTile, atTile2);
                this.machines.forEach((machine, building) => building.owner === owner && machine.fire());
            }
        });
        world.on(EventType.ObjectTeleport, ({ target, isChronoshift, prevTile }: any) => {
            if (viewFrame.isSolid && isChronoshift && target?.position && prevTile && !target.submergibleTrait?.isSubmerged()) {
                this.jump(target, prevTile);
            }
        });
        world.on(EventType.ObjectDestroy, ({ target }: any) => {
            if (viewFrame.isSolid && target?.deathType === DeathType.Temporal && target.position) {
                this.erase(target);
            }
        });
    }
    update(frame: VfxFrame): void {
        const { ruptures, travellers, ctx } = this, { dt } = frame, isShown = this.follow(), chosen = this.world?.renderableManager.choice;
        if (chosen) {
            chosen.picture.isOnlyHeard = isShown && !!this.rifts;
        }
        if (!isShown) {
            return;
        }
        // The player may choose while the match stands still.
        this.choice.update(chosen?.place, frame.realDt);
        const ticks = dt > 0 ? frame.realDt * TICKS_PER_SECOND * ctx.source.speed.value : 0;
        this.shifts = this.shifts.filter((shift) => {
            shift.ticks -= ticks;
            if (shift.ticks < -LATE) {
                // Nothing stood there, or nothing of it got through.
                shift.leave?.jump();
                shift.arrive?.jump();
                return false;
            }
            return true;
        });
        for (let i = ruptures.length - 1; i >= 0; i--) {
            ruptures[i].update(dt, ticks);
            if (ruptures[i].isOver) {
                ruptures.splice(i, 1);
            }
        }
        this.watch();
        travellers.update(dt);
        this.dropGhosts();
        const { rifts, marks } = this;
        travellers.cubes?.update();
        rifts?.begin();
        marks?.begin();
        this.runMachines(dt);
        if (this.choice.isSeen) {
            rifts?.add(this.choice.rift);
        }
        for (const rupture of ruptures) {
            if (rupture.isSeen) {
                const { x, y, z, radius, frost, edge, rift } = rupture;
                if (!rupture.isClosed) {
                    rifts?.add(rift);
                }
                marks?.add(MarkKind.Frost, x, y, z, radius, frost, edge, rift.seed);
            }
        }
        rifts?.end();
        marks?.end();
    }
    rehearse(): void {
        this.follow(true);
    }
    onQualityChange(): void {
        // Another number of cubes, and spheres that bend the light or do not.
        this.drop();
    }
    dispose(): void {
        this.drop();
    }
    /**
     * Everything of ours in the 3D view comes and goes with it.
     * @param isWanted It is needed, or will be
     * @returns False in the classic view
     */
    private follow(isWanted = !!this.wanted): boolean {
        const { stage, surfaces } = viewFrame;
        if (stage !== this.stage) {
            this.drop();
            this.stage = stage;
        }
        if (!stage || !surfaces) {
            return false;
        }
        const { primed } = this;
        if (primed) {
            // One picture was enough for the card to know the shader.
            if (primed.figure.phase === primed.phase) {
                primed.figure.phase = undefined;
            }
            this.primed = undefined;
        }
        if (!this.rifts && isWanted) {
            const { quality: { tier }, models } = this.ctx, cubes = CUBES[tier];
            this.rifts = new Rifts(surfaces, stage.uniforms.uTime, tier >= EffectsQuality.Medium);
            stage.late.add(this.rifts.mesh);
            this.marks = new SurfaceMarks(stage, surfaces, MARKS);
            this.strokes = new GlowStrokes(stage, surfaces, STROKES[tier] || 400);
            if (cubes) {
                this.travellers.cubes = new Cubes(cubes);
                stage.solids.add(this.travellers.cubes.mesh);
            }
            const figure = this.wanted && models.find(this.wanted);
            if (figure && !figure.phase) {
                this.primed = { figure, phase: figure.phase = new Phase(figure.model.def, 0) };
            }
            stage.prepareShaders();
        }
        return true;
    }
    private drop(): void {
        const { travellers, rifts, marks, ruptures } = this;
        this.strokes?.dispose();
        this.machines.clear();
        travellers?.clear();
        travellers?.cubes?.dispose();
        rifts?.dispose();
        marks?.dispose();
        this.ghosts.splice(0).forEach(({ figure, version }) => this.ctx.models.remove(figure, version));
        ruptures.length = this.shifts.length = 0;
        if (travellers) {
            travellers.cubes = undefined;
        }
        this.rifts = this.marks = this.strokes = this.primed = this.stage = undefined;
    }
    /** The buildings themselves: they load, wait and discharge. */
    private runMachines(dt: number): void {
        const { machines, strokes, state, world, rifts, ctx, dust } = this;
        if (!strokes || !world) {
            return;
        }
        strokes.begin();
        for (const building of world.scan.buildings) {
            if (!machines.has(building) && makesWeapon(building, SuperWeaponType.ChronoSphere, world.game.rules)) {
                machines.set(building, new ChronoMachine(ctx, dust));
            }
        }
        machines.forEach((machine, building) => {
            if (!building.isSpawned) {
                machines.delete(building);
                return;
            }
            const figure = ctx.models.find(building), weapon = building.superWeaponTrait.getSuperWeapon(building), { x, z } = building.position.worldPosition;
            if (figure && weapon && this.isSeen(x, z)) {
                state.hasPower = figure.hasPower && figure.built === 1 && !building.warpedOutTrait?.isActive();
                state.charge = weapon.getChargeProgress();
                state.isReady = weapon.status === SuperWeaponStatus.Ready;
                machine.draw(strokes, figure, state, dt);
                rifts?.add(machine.lens);
            }
            else {
                machine.hide();
            }
        });
        strokes.end(ctx);
    }
    private shine(sink: LampSink): void {
        const lamps = this.deep.over(sink);
        this.ruptures.forEach((rupture) => rupture.light(lamps));
        this.choice.light(lamps);
        this.machines.forEach((machine) => machine.shine(lamps));
    }
    /** The chronosphere takes everything on three by three cells to another place. */
    private shift(from: Shift["from"], to: Shift["to"]): void {
        const ticks = this.world!.game.rules.general.chronoDelay, open = (kind: RuptureKind, tile: Shift["from"]) => {
            const x = (tile.rx + 0.5) * TILE, z = (tile.ry + 0.5) * TILE;
            // On top of a bridge if there is one.
            return this.isSeen(x, z) ? this.open(kind, { x, y: this.ctx.ground.floorY(x, z, Infinity), z }, SPHERE, ticks, 1) : undefined;
        };
        this.shifts.push({ from, to, ticks, leave: open(RuptureKind.Leave, from), arrive: open(RuptureKind.Arrive, to) });
    }
    private open(kind: RuptureKind, { x, y, z }: Point, radius: number, ticks: number, force: number): Rupture {
        const { ruptures } = this;
        if (ruptures.length >= MAX_RUPTURES) {
            // What only melts makes room.
            const old = ruptures.findIndex(({ isClosed }) => isClosed);
            ruptures.splice(Math.max(0, old), 1);
        }
        const rupture = new Rupture(this.ctx, this.dust, kind, x, y, z, radius, ticks, force);
        ruptures.push(rupture);
        return rupture;
    }
    private jump(target: any, prevTile: { rx: number; ry: number }): void {
        const { travellers, ctx: { models } } = this, figure = models.find(target);
        const shift = this.shifts.find(({ from, ticks }) => ticks < LATE * 2 && isNear(from, prevTile));
        const { x, y, z } = target.position.worldPosition, isShown = this.isSeen(x, z);
        if (shift) {
            shift.leave?.jump();
            shift.arrive?.jump();
            // What is set into water dies before the next frame, and its wreck begins where its model stands.
            figure?.place.set(x, y, z);
            if (figure && isShown) {
                travellers.begin(target, figure, Way.Arriving, shift.arrive, colorOf(target), target.id ?? 0);
            }
            return;
        }
        if (!figure) {
            return;
        }
        // The figure is still where it was, in the pose that it had.
        const { place: { x: fromX, y: fromY, z: fromZ } } = figure, size = sizeOf(figure), force = Math.min(0.45, size / 900);
        if (this.isSeen(fromX, fromZ) && this.ctx.view.contains(fromX, fromY, fromZ, 300)) {
            const leave = this.open(RuptureKind.Leave, { x: fromX, y: fromY, z: fromZ }, size, QUICK, force);
            // It is over in a moment, so the ball is there at once.
            leave.progress = 0.12;
            this.leaveGhost(figure, leave, colorOf(target), target.id ?? 0);
            this.shifts.push({ from: { rx: NaN, ry: NaN }, to: prevTile, ticks: QUICK - LATE, leave });
        }
        if (isShown) {
            const arrive = this.open(RuptureKind.Arrive, { x, y, z }, size, 1, force);
            arrive.jump();
            travellers.begin(target, figure, Way.Arriving, arrive, colorOf(target), target.id ?? 0);
        }
    }
    /** Something that looks like the thing stays where it was and falls apart there. */
    private leaveGhost({ model, place, turn, scale, pose, state, rust, soot, mud, snow, ice, wet, dust }: Figure, rupture: Rupture, color: number, number: number): void {
        const { models } = this.ctx, ghost = models.show(model, color);
        if (!ghost) {
            return;
        }
        ghost.place.copy(place);
        ghost.turn.copy(turn);
        Object.assign(ghost, { scale, state, rust, soot, mud, snow, ice, wet, dust });
        ghost.pose.matrices.set(pose.matrices);
        ghost.pose.needsUpload = true;
        const thing = {}, traveller = this.travellers.begin(thing, ghost, Way.Leaving, rupture, color, number);
        traveller.isGhost = true;
        this.ghosts.push({ figure: ghost, version: models.version, thing });
    }
    private dropGhosts(): void {
        const { ghosts, travellers, ctx: { models } } = this;
        for (let i = ghosts.length - 1; i >= 0; i--) {
            const { thing, figure, version } = ghosts[i];
            if (!travellers.get(thing)) {
                models.remove(figure, version);
                ghosts.splice(i, 1);
            }
        }
    }
    /** The last of it is gone from time: the gap closes. */
    private erase(target: any): void {
        const { travellers, ctx: { ground } } = this, traveller = travellers.get(target), { x, y, z } = target.position.worldPosition;
        if (!traveller) {
            return;
        }
        traveller.erased = 1;
        const size = sizeOf(traveller.figure) * 0.9;
        this.ctx.signals.energy.emit({ x, y, z, noise: "timeErase", strength: 1 });
        this.open(RuptureKind.Leave, { x, y: ground.floorY(x, z, y), z }, size, 1, Math.min(0.5, size / 900)).progress = 0.8;
        this.shifts.push({ from: { rx: NaN, ry: NaN }, to: { rx: NaN, ry: NaN }, ticks: 7 - LATE, leave: this.ruptures[this.ruptures.length - 1] });
    }
    /** Looks for things that are out of time now, and for those that are back. */
    private watch(): void {
        const { travellers, world, shifts, ctx: { models } } = this;
        if (!world) {
            return;
        }
        const { vehicles, infantry, buildings, aircraft } = world.scan;
        for (let k = 0; k < 4; k++) {
            const list = k === 0 ? vehicles : k === 1 ? infantry : k === 2 ? buildings : aircraft;
            for (const thing of list) {
                const isOut = thing.isSpawned && thing.warpedOutTrait?.isActive();
                let known = travellers.get(thing);
                if (!isOut) {
                    if (known && known.way === Way.Erased && known.erased < 1) {
                        known.way = Way.Back;
                    }
                    if (known) {
                        known.isHeld = false;
                    }
                    continue;
                }
                const left = thing.temporalTrait?.eraseTicks, total = 10 * (thing.healthTrait?.maxHitPoints ?? 0);
                if (!known) {
                    const figure = models.find(thing);
                    if (!figure || !figure.isInView) {
                        continue;
                    }
                    const shift = left === undefined ? shifts.find(({ from, leave }) => leave && isNear(from, thing.tile)) : undefined;
                    known = travellers.begin(thing, figure, left !== undefined ? Way.Erased : shift ? Way.Leaving : Way.Back, shift?.leave, colorOf(thing), thing.id ?? 0);
                }
                if (left !== undefined && total) {
                    known.way = Way.Erased;
                    known.erased = Math.min(0.999, 1 - left / total);
                }
                else if (known.way === Way.Erased) {
                    known.way = Way.Back;
                }
                known.isHeld = known.way === Way.Back;
            }
        }
    }
    private isSeen(x: number, z: number): boolean {
        return !!this.world?.isRevealed(x, z);
    }
}
function isNear(middle: { rx: number; ry: number }, tile: { rx: number; ry: number } | undefined): boolean {
    return !!tile && Math.abs(middle.rx - tile.rx) <= 1 && Math.abs(middle.ry - tile.ry) <= 1;
}
function colorOf(thing: any): number {
    return thing.owner?.color?.asHex?.() ?? 0x808080;
}
/** Radius of a ball that holds a figure. */
function sizeOf({ model: { def: { bounds: [x0, y0, z0, x1, y1, z1] } }, scale }: Figure): number {
    return Math.max(70, 0.62 * scale * Math.hypot(x1 - x0, y1 - y0, z1 - z0));
}
