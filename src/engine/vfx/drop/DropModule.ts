import { Color, Quaternion, Vector3 } from "three";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import type { Figure } from "@/engine/view3d/model/Figure";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { ChronoContext } from "../chrono/ChronoContext";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { CALM, type WeatherPose } from "../core/WeatherPose";
import { thud } from "../gore/thud";
import { CanopyMesh } from "./CanopyMesh";
import { CANOPIES } from "./canopyShader";
import type { CanopySource, Hanger } from "./CanopySource";
import { CORDS } from "./Cloth";
import { Jumper, Stage } from "./Jumper";
/** Cloth of the Allies, of the others, and the harness of all. */
const ALLIED = new Color(0.86, 0.83, 0.74);
const OTHERS = new Color(0.72, 0.67, 0.52);
const ALLIES = 0;
/** World units around an aeroplane in which somebody who has just appeared has come out of it. */
const NEAR_PLANE = 420;
const TICKS_PER_SECOND = 15;
/** Height above the feet of a dead man at which his model holds on to a canopy, see `VictimLayer`. */
const NECK = 96;
/** Somebody is dead: whoever wants his canopy has to say so within these seconds. */
const WAITING = 0.12;
/** So many world units per pixel are too many to tell sixteen cords from each other. */
const FAR_AWAY = 5.2;
/** Lines that stay at the door of the aeroplane when somebody has jumped, and their length. */
const STATIC_LINES = 10;
const LINE = 74;
interface DropContext extends ChronoContext {
    readonly weatherPoses: Map<number, WeatherPose>;
    canopies?: CanopySource;
}
interface Plane {
    readonly unit: any;
    jumps: number;
    readonly last: Vector3;
    readonly speed: Vector3;
}
/** Somebody else moves it. */
class Held implements Hanger {
    readonly place = new Vector3();
    readonly turn = new Quaternion();
    readonly scale = 1;
    isTaken = false;
    waits = 0;
    constructor(readonly jumper: Jumper, private readonly giveBack: (jumper: Jumper, isDown: boolean) => void) { }
    release(isDown: boolean): void {
        this.giveBack(this.jumper, isDown);
    }
}
const door = new Vector3(), speed = new Vector3(), feet = new Vector3();
/** Paratroopers: they leave the aeroplane, their canopies burst open, carry them down and come to lie on the ground behind them. */
export class DropModule implements VfxModule, CanopySource {
    readonly name = "drop";
    private ctx!: DropContext;
    private world?: VfxWorld;
    private mesh?: CanopyMesh;
    private stage?: unknown;
    private readonly jumpers = new Map<any, Jumper>();
    /** Whose soldier is not there any more. */
    private readonly others: Jumper[] = [];
    private readonly held = new Map<Jumper, Held>();
    private readonly fresh = new Map<any, number>();
    private readonly planes = new Map<any, Plane>();
    private readonly places: (Jumper | undefined)[] = new Array(CANOPIES).fill(undefined);
    private readonly movements = new WeakMap<Jumper, { heading?: number }>();
    private stay = 1;
    private readonly owner = new Color();
    private readonly air = { x: 0, z: 0, floor: (x: number, z: number, y: number) => this.floor(x, z, y) };
    init(ctx: VfxContext): void {
        this.ctx = ctx as DropContext;
        this.ctx.canopies = this;
        this.onQualityChange(ctx.quality);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        const { onObjectSpawned } = world.game.getWorld(), greet = world.guard((object: any) => {
            if (object.isInfantry?.() && object.stance === StanceType.Paradrop) {
                this.fresh.set(object, 0);
            }
        });
        onObjectSpawned.subscribe(greet);
        world.onDispose(() => onObjectSpawned.unsubscribe(greet));
    }
    onQualityChange({ tier }: QualityProfile): void {
        this.stay = tier === EffectsQuality.Minimal ? 0.2 : tier === EffectsQuality.Low ? 0.5 : 1;
    }
    get isShown(): boolean {
        return !!this.mesh;
    }
    adopt(x: number, y: number, z: number): Hanger | undefined {
        let best: Held | undefined, least = 260;
        for (const held of this.held.values()) {
            const far = Math.hypot(held.place.x - x, held.place.y - y, held.place.z - z);
            if (!held.isTaken && far < least) {
                least = far;
                best = held;
            }
        }
        if (best) {
            best.isTaken = true;
        }
        return best;
    }
    update({ dt, time, realDt }: VfxFrame): void {
        const { world, jumpers, others, fresh, planes } = this;
        if (!world || !this.prepare()) {
            fresh.clear();
            return;
        }
        for (const unit of world.scan.infantry) {
            if (unit.stance === StanceType.Paradrop && unit.isSpawned && !unit.isDestroyed && !jumpers.has(unit)) {
                this.greet(unit, world, dt);
            }
        }
        // Looked up four times a second only: somebody who has just jumped must not wait for that.
        fresh.forEach((age, unit) => {
            if (jumpers.has(unit) || age > 1 || !unit.isSpawned || unit.stance !== StanceType.Paradrop) {
                fresh.delete(unit);
            }
            else if (!this.greet(unit, world, dt)) {
                fresh.set(unit, age + realDt);
            }
        });
        if (!jumpers.size && !others.length && !this.held.size) {
            this.mesh!.begin();
            this.mesh!.end();
            planes.clear();
            return;
        }
        this.move(dt, time, world);
        this.draw(dt, world);
    }
    rehearse(): void {
        this.prepare();
    }
    dispose(): void {
        this.clear();
        this.ctx.canopies = undefined;
    }
    /** The 3D view can come and go at any time. */
    private prepare(): boolean {
        const { stage } = viewFrame, isWanted = viewFrame.isSolid && !!stage && this.ctx.models.isShown;
        if (this.mesh && (!isWanted || this.stage !== stage)) {
            this.clear();
        }
        if (isWanted && !this.mesh) {
            this.mesh = new CanopyMesh(stage!);
            this.stage = stage;
            stage!.prepareShaders();
        }
        return isWanted;
    }
    private clear(): void {
        for (const { unit } of this.jumpers.values()) {
            this.hidePicture(unit, false);
        }
        this.jumpers.clear();
        this.held.clear();
        this.others.length = 0;
        this.planes.clear();
        this.places.fill(undefined);
        this.mesh?.dispose();
        this.mesh = undefined;
    }
    /** @returns False as long as he has no model */
    private greet(unit: any, world: VfxWorld, dt: number): boolean {
        const drawn = this.getDrawn(unit), figure = this.ctx.models.find(unit), number = this.findPlace();
        const { x, y, z } = unit.position.worldPosition;
        if (!drawn?.poseObj || !figure || number < 0 || !world.isRevealed(x, z)) {
            return false;
        }
        const isFresh = this.fresh.has(unit), jumper = new Jumper(unit, number, isFresh ? 0 : 60, this.ctx.random.next());
        this.places[number] = jumper;
        this.jumpers.set(unit, jumper);
        if (isFresh) {
            this.leavePlane(jumper, unit, dt);
        }
        const { wayX, wayZ } = this.ctx.weatherPoses.get(unit.id) ?? CALM;
        jumper.cloth.knot.set(x + wayX, y + 112, z + wayZ);
        jumper.cloth.stretch = jumper.cloth.open = isFresh ? 0 : 1;
        jumper.cloth.settle();
        return true;
    }
    private leavePlane(jumper: Jumper, unit: any, dt: number): void {
        const { x, y, z } = unit.position.worldPosition, name = this.world!.game.rules.general.paradrop?.paradropPlane;
        let best: any, least = NEAR_PLANE;
        for (const plane of this.world!.scan.aircraft) {
            const place = plane.position.worldPosition, far = Math.hypot(place.x - x, place.z - z);
            if (plane.name === name && far < least && Math.abs(place.y - y) < 300) {
                least = far;
                best = plane;
            }
        }
        const figure = best && this.ctx.models.find(best);
        if (!figure) {
            return;
        }
        let plane = this.planes.get(best);
        if (!plane) {
            this.planes.set(best, plane = { unit: best, jumps: 0, last: new Vector3().copy(figure.place), speed: new Vector3() });
        }
        plane.jumps++;
        const velocity = best.moveTrait?.velocity, ticks = TICKS_PER_SECOND * this.ctx.source.speed.value;
        speed.set(velocity?.x ?? 0, 0, velocity?.z ?? 0).multiplyScalar(ticks);
        if (!figure.locate("hatch", door)) {
            door.copy(figure.place);
        }
        door.x += speed.x * dt - x;
        door.y -= y;
        door.z += speed.z * dt - z;
        jumper.leave(door, speed);
        this.ctx.signals.energy.emit({ x: x + door.x, y: y + door.y, z: z + door.z, noise: "chuteOpen", strength: 0.7 });
    }
    private move(dt: number, time: number, world: VfxWorld): void {
        const { ctx, jumpers, held, others, air } = this, { wind, ground, weather } = ctx;
        air.x = wind.x;
        air.z = wind.z;
        const storm = Math.min(1, Math.hypot(wind.x, wind.z) / 700);
        for (const [unit, jumper] of jumpers) {
            const drawn = this.getDrawn(unit), figure = ctx.models.find(unit);
            if (!unit.isSpawned || unit.isDestroyed) {
                this.lose(jumper);
                continue;
            }
            if (unit.stance !== StanceType.Paradrop) {
                this.land(jumper, world);
                continue;
            }
            if (!drawn?.poseObj || !figure) {
                this.drop(jumper);
                continue;
            }
            const { x, y, z } = drawn.getPosition(), pose = ctx.weatherPoses.get(unit.id) ?? CALM;
            jumper.swing(dt, y - ground.floorY(x, z, y), pose, storm);
            this.pose(unit, drawn, jumper);
            const { beside } = jumper, heading = ((drawn.computedDirection ?? unit.direction) + 90) * Math.PI / 180 + jumper.twist;
            jumper.hang(x + beside.x, y + beside.y, z + beside.z, heading, figure.scale);
            jumper.step(dt, time, air);
        }
        for (const hanger of held.values()) {
            const { jumper, place, turn } = hanger;
            if (!hanger.isTaken && (hanger.waits += dt) > WAITING) {
                this.letGo(jumper, false);
                continue;
            }
            const { cloth } = jumper;
            feet.set(0, NECK, 0).applyQuaternion(turn).add(place);
            cloth.knot.set(feet.x, feet.y + 26, feet.z);
            cloth.up.set(0, 1, 0).applyQuaternion(turn);
            for (const shoulder of jumper.shoulders) {
                shoulder.copy(feet);
            }
            jumper.step(dt, time, air);
        }
        for (let i = others.length - 1; i >= 0; i--) {
            const jumper = others[i], wasFree = jumper.stage === Stage.Free;
            jumper.snow = Math.min(1, jumper.snow + dt * weather.snowfall * 0.03);
            const isThere = jumper.step(dt, time, air);
            if (wasFree && (jumper.stage as Stage) === Stage.Fallen) {
                this.touch(jumper);
            }
            if (!isThere) {
                others.splice(i, 1);
                this.remove(jumper);
            }
        }
    }
    /** Moves his figure: where he is on his way from the aeroplane, how he swings, and that he turns on his cords. */
    private pose(unit: any, drawn: any, jumper: Jumper): void {
        const { poseObj } = drawn, { beside, lean, twist } = jumper;
        poseObj.position.set(beside.x, beside.y, beside.z);
        poseObj.quaternion.copy(lean);
        poseObj.updateMatrix();
        drawn.rise = beside.y;
        let movement = this.movements.get(jumper);
        if (!movement) {
            this.movements.set(jumper, movement = {});
        }
        movement.heading = (drawn.computedDirection ?? unit.direction) + twist * 180 / Math.PI;
        drawn.movement ??= movement;
        this.hidePicture(unit, true);
    }
    private hidePicture(unit: any, isHidden: boolean): void {
        const chute = this.getDrawn(unit)?.paradropAnim;
        if (chute) {
            chute.isOnlyHeard = isHidden;
        }
    }
    /** He is dead. His canopy goes on with his body if that is shown, else on its own. */
    private lose(jumper: Jumper): void {
        const hanger = new Held(jumper, (which, isDown) => this.letGo(which, isDown)), { cloth: { knot, up } } = jumper;
        this.jumpers.delete(jumper.unit);
        jumper.stage = Stage.Held;
        hanger.turn.setFromUnitVectors(door.set(0, 1, 0), up);
        hanger.place.set(0, -NECK - 26, 0).applyQuaternion(hanger.turn).add(knot);
        this.held.set(jumper, hanger);
    }
    private letGo(jumper: Jumper, isDown: boolean): void {
        if (this.held.delete(jumper)) {
            jumper.free(isDown, this.ctx.wind);
            this.others.push(jumper);
            if (isDown) {
                this.touch(jumper);
            }
        }
    }
    /** He has solid ground below his feet, and the harness is off in a moment. */
    private land(jumper: Jumper, world: VfxWorld): void {
        const { ctx } = this, { x, y, z } = jumper.unit.position.worldPosition;
        this.jumpers.delete(jumper.unit);
        if (!world.isRevealed(x, z)) {
            this.remove(jumper);
            return;
        }
        jumper.free(true, ctx.wind);
        this.others.push(jumper);
        this.touch(jumper);
        thud(ctx, x, y, z, 0.65);
    }
    private touch(jumper: Jumper): void {
        const { ctx } = this, { x, y, z } = jumper.place;
        jumper.stays *= this.stay;
        if (ctx.ground.isAwash(x, z, y)) {
            jumper.float();
            ctx.signals.ripple.emit({ x, z, radius: 62, height: 11 });
        }
        ctx.signals.energy.emit({ x, y, z, noise: "chuteFall", strength: 0.6 });
    }
    private drop(jumper: Jumper): void {
        this.hidePicture(jumper.unit, false);
        this.jumpers.delete(jumper.unit);
        this.remove(jumper);
    }
    private remove(jumper: Jumper): void {
        this.places[jumper.number] = undefined;
        this.mesh?.clear(jumper.number);
    }
    /** When all are taken, the cloth that has been lying longest makes room. */
    private findPlace(): number {
        const { places, others } = this, free = places.indexOf(undefined);
        if (free >= 0) {
            return free;
        }
        const oldest = others.findIndex(({ stage }) => stage === Stage.Fallen);
        if (oldest < 0) {
            return -1;
        }
        const [jumper] = others.splice(oldest, 1);
        this.remove(jumper);
        return jumper.number;
    }
    private draw(dt: number, world: VfxWorld): void {
        const mesh = this.mesh!, { places } = this;
        mesh.begin();
        for (const jumper of places) {
            if (jumper) {
                this.drawOne(jumper, mesh, dt, world);
            }
        }
        this.drawLines(mesh, dt);
        mesh.end();
    }
    private drawOne(jumper: Jumper, mesh: CanopyMesh, dt: number, world: VfxWorld): void {
        const { cloth, number, unit, share, snow, stage, shoulders, isAsleep } = jumper, { at, knot } = cloth, { owner, ctx } = this;
        const hex = unit.owner.color.asHex(), figure: Figure | undefined = stage === Stage.Hanging ? ctx.models.find(unit) : undefined;
        owner.r = (hex >> 16 & 255) / 255;
        owner.g = (hex >> 8 & 255) / 255;
        owner.b = (hex & 255) / 255;
        const isSeen = figure ? figure.isVisible : world.isRevealed(knot.x, knot.z);
        mesh.paint(number, owner, unit.owner.country?.side === ALLIES ? ALLIED : OTHERS, isSeen ? share : 0, snow);
        mesh.add(number, cloth, !isAsleep || dt <= 0);
        if (!isSeen || share < 0.35) {
            return;
        }
        const step = viewFrame.surfaces!.uFrame.value.z > FAR_AWAY || cloth.stretch < 1 || stage === Stage.Fallen ? 2 : 1, floor = stage === Stage.Fallen ? ctx.ground.floorY(knot.x, knot.z, knot.y + 30) : -1e4;
        for (let cord = 0; cord < CORDS; cord += step) {
            const p = Jumper.hem(cord), slack = jumper.slackOf(at[p], at[p + 1], at[p + 2]);
            mesh.string(knot.x, knot.y, knot.z, at[p], at[p + 1], at[p + 2], 1.1, slack, 0.92 + 0.16 * (cord % 3) / 2, floor);
        }
        if (stage !== Stage.Fallen && stage !== Stage.Free) {
            for (const { x, y, z } of shoulders) {
                mesh.string(x, y, z, knot.x, knot.y, knot.z, 3.2, 0, 0.5, -1e4);
            }
        }
    }
    /** What has pulled out the canopies flutters at the door until the aeroplane is gone. */
    private drawLines(mesh: CanopyMesh, dt: number): void {
        const { planes, ctx } = this;
        for (const [unit, plane] of planes) {
            const figure = ctx.models.find(unit), { last, speed: way } = plane;
            if (!unit.isSpawned || !figure) {
                planes.delete(unit);
                continue;
            }
            // Its figure is moved after this: the door is where that will be.
            const position = this.getDrawn(unit)?.getPosition?.();
            if (!position || !figure.locate("hatch", door)) {
                continue;
            }
            if (dt > 0) {
                way.set(position.x - last.x, position.y - last.y, position.z - last.z);
            }
            last.copy(position);
            if (!figure.isVisible || way.length() > 400 || way.lengthSq() < 0.01) {
                continue;
            }
            door.add(way);
            speed.copy(way).normalize();
            for (let line = Math.min(plane.jumps, STATIC_LINES); line > 0; line--) {
                const beat = ctx.random.spread(1), long = LINE * (0.8 + 0.05 * line);
                mesh.string(door.x, door.y + 20, door.z, door.x - speed.x * long + speed.z * beat * 6, door.y + 12 - line * 2 + beat * 5, door.z - speed.z * long - speed.x * beat * 6, 1.2, beat * 4, 1.1, -1e4);
            }
        }
    }
    private getDrawn(unit: any): any {
        return this.world?.renderableManager.getRenderableByGameObject(unit);
    }
    /** On roofs, on bridges, on water. */
    private floor(x: number, z: number, y: number): number {
        const { ground } = this.ctx, floor = ground.floorY(x, z, y), roof = ground.roofY(x, z);
        return roof > floor && y > roof - 40 ? roof : floor;
    }
}
