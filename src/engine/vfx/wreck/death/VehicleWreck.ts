import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { PACE } from "@/engine/view3d/things/proportions";
import type { BodyType } from "../../core/BodyPool";
import { Ring } from "../../core/GroundZeros";
import { Fluid } from "../../core/Terrain";
import type { OwnerColor } from "../art/ArtSource";
import type { MachineArt } from "../art/machineArt";
import type { TurretArt, VehicleArt } from "../art/vehicleArt";
import { VOXEL, type VehicleLook } from "../art/WreckArt";
import { WheelKind } from "../pieces/RollingWheels";
import { SEEN_MARGIN, type WreckTools } from "../WreckTools";
import { getRazing, type Blow } from "./blow";
import { Crowding } from "./Crowding";
import { ACTS, type Fate } from "./machine/acts";
import { hurl, rollOver } from "./machine/blastActs";
import { getChances, type Build, type Load } from "./machine/fates";
import { MachineScene, type MachineEnd } from "./machine/MachineScene";
import { getRobotChances, ROBOT_ACTS, type RobotFate } from "./machine/robotActs";
import { RobotScene } from "./machine/RobotScene";
import { plough } from "./plough";
import { Variety } from "./Variety";
/** Higher above the ground than this and only pieces come down. */
const AIR_HEIGHT = 130;
const TURRET_CHANCE = 0.45;
/** Drawn vehicles have no hull, so nobody waits for it forever. */
const HULL_TRIES = 12;
/** How a model can look in the end, the best one first. */
const LEFT_OVER = ["wreck", "damaged"];
/** Share of the snow, the water and the dust on it that is still there after the blast. Mud sticks. */
const LEFT = 0.12;
const AHEAD = new THREE.Vector3();
export type Undercarriage = "tracks" | "wheels" | "none";
export interface VehicleDeath {
    x: number;
    y: number;
    z: number;
    /** Degrees as in the match. */
    direction: number;
    turretDirection?: number;
    /** World units per second it still had. */
    vx?: number;
    vz?: number;
    /** 1 = a tank. */
    size: number;
    /** What it stands on. */
    undercarriage: Undercarriage;
    /** The match throws its wheels as debris of its own, so they are not thrown again. */
    hasOwnWheels?: boolean;
    look?: VehicleLook;
    color?: OwnerColor;
    /** False when its own weapon goes off and makes the explosion. */
    hasBlast: boolean;
    /** Carried ore, 0 to 1. */
    ore?: number;
    /** Part of the ore that is gems, 0 to 1. */
    gems?: number;
    /** Of its rotors. */
    blades?: number;
    /** What hit it. Without that it just blows up. */
    blow?: Blow;
    /** Name of its type, the same one does not end the same way again and again. */
    type?: string;
    build?: Build;
    load?: Load;
    /** An aircraft that fell from the sky. */
    isCrashed?: boolean;
}
/** Blows a vehicle or aircraft to pieces of itself and leaves a burning hull. */
export class VehicleWreck {
    private crowding = new Crowding();
    private fates: Variety<Fate>;
    private robotFates: Variety<RobotFate>;
    constructor(private tools: WreckTools) {
        const { random } = tools.ctx;
        this.fates = new Variety(random);
        this.robotFates = new Variety(random);
    }
    update(dt: number): void {
        this.crowding.update(dt);
    }
    explode(death: VehicleDeath): void {
        const { ctx, art } = this.tools;
        const { x, y, z, size, look } = death;
        const { random, signals, ground } = ctx;
        if (this.play(death)) {
            return;
        }
        const zero = getRazing(death);
        if (death.hasBlast && !zero) {
            signals.blast.emit({ x, y: y + 24, z, power: size, kind: "shell" });
        }
        const pictures = look && art.getVehicle(look);
        const row = look && art.getRow(look, death.color);
        const share = this.crowding.claim(x, z, size);
        const losesTurret = !!pictures?.turret && !look?.figure && random.chance(TURRET_CHANCE * share);
        if (ctx.view.contains(x, y, z, SEEN_MARGIN)) {
            if (pictures && row !== undefined) {
                this.throwChunks(death, pictures, row, losesTurret, share);
                if (losesTurret) {
                    this.throwTurret(death, pictures.turret!, row);
                }
            }
            this.throwParts(death, pictures ? share : share * 2);
            this.throwSparks(death);
        }
        if (y - ground.groundY(x, z) < AIR_HEIGHT && death.blow?.ring !== Ring.Core) {
            this.leaveHull(death, pictures, !losesTurret, share);
        }
    }
    /** Takes the vehicle to pieces step by step. False if that is not possible here, then it simply bursts. */
    private play(death: VehicleDeath): boolean {
        const { ctx, art, solids } = this.tools;
        const { x, y, z, look, blow } = death;
        const isOnGround = y - ctx.ground.floorY(x, z, y + 20) < AIR_HEIGHT && !ctx.ground.isWater(x, z, y);
        if (!look || !blow || death.isCrashed || !isOnGround || !solids.canShowMachines || !ctx.view.contains(x, y, z, SEEN_MARGIN)) {
            return false;
        }
        const machine = art.getMachine(look);
        const row = machine && art.takeRow(solids.palette, look, machine.paints, death.color);
        if (!machine || row === undefined) {
            return false;
        }
        solids.makeRoom(3);
        const { figure } = look;
        // The match counts in tiles, the 3D view shows where it really was.
        const end: MachineEnd = figure?.isVisible ? { ...death, blow, x: figure.place.x, y: figure.place.y, z: figure.place.z } : { ...death, blow };
        const isPlayed = machine.legs.length || !(look.isVoxel || figure) ? this.playRobot(machine, row, end) : this.playMachine(machine, row, end);
        if (isPlayed) {
            this.crowding.claim(x, z, death.size);
        }
        return isPlayed;
    }
    private playMachine(machine: MachineArt, row: number, end: MachineEnd): boolean {
        const scene = MachineScene.create(this.tools, machine, row, end);
        const { blow: { cause, ring }, type = "", build = "tank", load = "none", ore = 0, gems = 0 } = end, zero = getRazing(end);
        if (!scene) {
            return false;
        }
        if (zero) {
            (ring === Ring.Core ? hurl : rollOver)(scene, zero);
            return true;
        }
        const fate = this.fates.choose(type, getChances(cause, build, load)) ?? "burst";
        this.tools.ctx.signals.ruin.emit({
            x: end.x, y: end.y, z: end.z, fate, locate: (front, left, up) => scene.isThere ? scene.locate(front, left, up) : undefined,
            turret: () => scene.thrown,
        });
        ACTS[fate](scene);
        scene.spillOre(ore, gems);
        return true;
    }
    private playRobot(robot: MachineArt, row: number, end: MachineEnd): boolean {
        // A picture already shows it from the right side.
        const scene = RobotScene.create(this.tools, robot, row, end.look?.figure ? end : { ...end, direction: 0 });
        if (!scene) {
            return false;
        }
        const fate = this.robotFates.choose(end.type ?? "", getRobotChances(end.blow.cause, robot.legs.length)) ?? "burst";
        ROBOT_ACTS[fate](scene);
        return true;
    }
    private throwChunks(death: VehicleDeath, pictures: VehicleArt, row: number, losesTurret: boolean, crowdShare: number): void {
        const { ctx } = this.tools;
        const { random, bodies } = ctx;
        const { vx = 0, vz = 0, size } = death;
        const count = losesTurret ? pictures.turretChunks : pictures.centers.length;
        const share = Math.min(1, Math.max(3, ctx.amount(count * crowdShare)) / count);
        for (let i = 0; i < count; i++) {
            if (!random.chance(share)) {
                continue;
            }
            const direction = i < pictures.turretChunks ? death.direction : death.turretDirection ?? death.direction;
            const offset = toWorld(pictures.centers[i], direction);
            const length = Math.hypot(offset.x, offset.z) || 1;
            const speed = random.range(60, 210) * (0.8 + 0.3 * size);
            bodies.spawn(random.chance(0.45) ? pictures.burning : pictures.cold, death.x + offset.x, death.y + offset.y + 12, death.z + offset.z,
                vx + (offset.x / length) * speed + random.spread(35), random.range(245, 520) + (i < pictures.turretChunks ? 0 : 85),
                vz + (offset.z / length) * speed + random.spread(35), i, row);
        }
    }
    private throwTurret({ x, y, z, vx = 0, vz = 0, direction, turretDirection }: VehicleDeath, art: TurretArt, row: number): void {
        const { ctx: { random }, turrets } = this.tools;
        const angle = random.next() * Math.PI * 2;
        const speed = PACE * random.range(70, 230);
        turrets.throwOff({
            art, row, x, y: y + art.middle * VOXEL, z, vx: vx + Math.cos(angle) * speed, vy: PACE * random.range(820, 1250), vz: vz + Math.sin(angle) * speed,
            direction: turretDirection ?? direction,
        });
    }
    /** A few bits of metal, all that is left of a missile. */
    scatter(x: number, y: number, z: number, count: number): void {
        const { ctx, debris } = this.tools;
        if (ctx.view.contains(x, y, z, SEEN_MARGIN)) {
            for (let n = ctx.amount(count); n > 0; n--) {
                this.fling(ctx.random.pick(debris.metal), { x, y, z }, 150, 280);
            }
        }
    }
    /** Parts that are not visible on the model, thrown from inside. */
    private throwParts(death: VehicleDeath, share: number): void {
        const { ctx, debris, wheels } = this.tools;
        const { random } = ctx;
        const { x, y, z, vx = 0, vz = 0, size, undercarriage, hasOwnWheels, direction, blades = 0, look } = death;
        for (let n = ctx.amount(5 * size * share); n > 0; n--) {
            this.fling(random.pick(random.chance(0.35) ? debris.burningMetal : debris.metal), death, 300, 610);
        }
        for (let n = ctx.amount(blades); n > 0; n--) {
            this.fling(debris.blade, death, 440, 475);
        }
        const isTracked = undercarriage === "tracks";
        for (let n = isTracked ? ctx.amount(3 * size * share) : 0; n > 0; n--) {
            this.fling(debris.links, death, 190, 405);
        }
        const angle = (direction * Math.PI) / 180;
        for (let n = undercarriage === "none" || hasOwnWheels ? 0 : ctx.amount((isTracked ? 2 : 3.6) * Math.min(1, share)); n > 0; n--) {
            // They leave to the sides, where they sat.
            const side = (n % 2 ? 1 : -1) * PACE * random.range(170, 420);
            const along = PACE * random.spread(220);
            wheels.add(isTracked ? WheelKind.Road : WheelKind.Tyre, x, y + 20, z,
                vx - Math.cos(angle) * side - Math.sin(angle) * along, PACE * random.range(240, 620), vz + Math.sin(angle) * side - Math.cos(angle) * along,
                { mud: look?.figure?.mud });
        }
    }
    private fling(type: BodyType, { x, y, z, vx = 0, vz = 0, color }: Pick<VehicleDeath, "x" | "y" | "z" | "vx" | "vz" | "color">,
        reach: number, rise: number): void {
        const { ctx: { random, bodies }, art } = this.tools;
        const angle = random.next() * Math.PI * 2;
        const speed = reach * random.range(0.35, 1);
        bodies.spawn(type, x + Math.cos(angle) * 30, y + 40, z + Math.sin(angle) * 30,
            vx + Math.cos(angle) * speed, rise * random.range(0.6, 1), vz + Math.sin(angle) * speed, -1, art.getPaintRow(color));
    }
    private throwSparks({ x, y, z, size, ore = 0 }: VehicleDeath): void {
        const { ctx } = this.tools;
        const { kit, palette } = ctx;
        kit.burst(kit.spark, ctx.amount(16 * size), x, y + 40, z, 620, 760);
        kit.burst(kit.ember, ctx.amount(12 * size), x, y + 50, z, 260, 420);
        kit.burst(kit.chip, ctx.amount(8 * size), x, y + 30, z, 480, 800, 1, palette.row("oil"));
        kit.burst(kit.chip, ctx.amount(26 * ore), x, y + 50, z, 420, 760, 1, palette.row("gold"));
    }
    private leaveHull(death: VehicleDeath, pictures: VehicleArt | undefined, keepsTurret: boolean, share: number): void {
        const { ctx, fires, schedule } = this.tools;
        const { random, ground, terrain, signals } = ctx;
        const { x, y, z, size } = death;
        const floor = ground.floorY(x, z, y + 20);
        if (ground.isWater(x, z, floor)) {
            return;
        }
        const seconds = random.range(18, 30) * (0.6 + 0.4 * size) * (0.4 + 0.6 * share);
        // Marks do not show on the deck of a high bridge.
        if (floor === ground.groundY(x, z) && death.look?.figure) {
            this.placeModel(death.look.figure, death.color, floor, seconds);
        }
        else if (pictures && floor === ground.groundY(x, z)) {
            this.placeHull(death, pictures, keepsTurret && random.chance(0.6), floor, seconds, HULL_TRIES);
        }
        fires.add({ x, y: floor + 14, z, size: 0.35 + 0.6 * size, seconds, isOily: true });
        terrain.scorch(x, z, 130 * (0.5 + size * 0.5), 0.75);
        plough(this.tools, death, floor);
        for (const delay of [0.3, 1, 1.9]) {
            schedule.after(delay, () => terrain.spill(Fluid.Oil, x + random.spread(50), z + random.spread(50), 0.35 * size));
        }
        // Ammunition and fuel that the fire reaches later.
        for (let n = random.int(0, size > 0.8 ? 3 : 1); n > 0; n--) {
            schedule.after(random.range(0.7, 4.5), () => {
                signals.blast.emit({ x: x + random.spread(30), y: floor + 45, z: z + random.spread(30), power: 0.22, kind: "shell" });
            });
        }
    }
    /** What the model looks like when it has burnt out. */
    private placeModel({ model, scale, turn, place: { x, z }, rust, mud, snow, ice, wet, dust }: Figure, color: OwnerColor | undefined, floor: number, burnSeconds: number): void {
        const { ctx: { random, decals, palette }, art, rubble } = this.tools;
        const state = LEFT_OVER.find((name) => model.def.states?.[name]) ?? "", front = AHEAD.set(1, 0, 0).applyQuaternion(turn), row = art.getPaintRow(color);
        decals.add({
            sprite: rubble.heaps.steel, image: 0, palette: row < 0 ? palette.row("master") : row, x, y: floor, z, seconds: burnSeconds + random.range(25, 45),
            models: [{
                model, state, size: scale, isExact: true, rust: Math.min(1, rust + 0.3), soot: state === LEFT_OVER[0] ? 0.35 : 0.85, mud,
                cover: { snow: snow * LEFT, ice: ice * LEFT, wet: wet * LEFT, dust: dust * LEFT },
            }], turn: Math.atan2(-front.z, front.x),
        });
    }
    /** The hull is drawn between the next frames, the blast hides the place until then. */
    private placeHull(death: VehicleDeath, pictures: VehicleArt, hasTurret: boolean, floor: number, burnSeconds: number, tries: number): void {
        const { ctx: { random, decals, palette }, art, schedule } = this.tools;
        const { x, z, direction } = death;
        const hull = art.getHull(death.look!, direction, hasTurret);
        if (hull) {
            const offset = toWorld(pictures.middle, direction);
            decals.add({
                sprite: hull, image: 0, palette: palette.row("master"), x: x + offset.x, y: floor + offset.y, z: z + offset.z,
                seconds: burnSeconds + random.range(25, 45),
            });
        }
        else if (tries > 0) {
            schedule.after(0.06, () => this.placeHull(death, pictures, hasTurret, floor, burnSeconds, tries - 1));
        }
    }
}
/** From the space of a model (front, left, up in voxels) to an offset in the world. */
export function toWorld([front, left, up]: readonly [number, number, number], direction: number): { x: number; y: number; z: number } {
    const angle = (direction * Math.PI) / 180;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    return { x: (-left * cos - front * sin) * VOXEL, y: up * VOXEL, z: (left * sin - front * cos) * VOXEL };
}
