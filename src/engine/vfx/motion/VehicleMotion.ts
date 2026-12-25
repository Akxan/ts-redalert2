import * as THREE from "three";
import type { BodySprings } from "@/engine/view3d/things/BodySprings";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { viewFrame } from "../core/ViewFrame";
import { Barrel } from "./Barrel";
import { Drive } from "./Drive";
import { Footing } from "./Footing";
import { Glide } from "./Glide";
import { HitFlash } from "./HitFlash";
import { clearPose, hasLowMarks, lowerMarks, setHeight, setLean, type Motion } from "./Motion";
import type { MotionStage } from "./MotionStage";
import { Recoil } from "./Recoil";
import { Medium, type Ride } from "./rides";
import type { Shot } from "./Shot";
import { Stillness } from "./Stillness";
import { Sway } from "./Sway";
import { Swing } from "./Swing";
const RADIANS = Math.PI / 180;
/** Lean of a heavy tank after a shot of its own and after a hit, in radians. */
const SHOT_LEAN = 0.075;
const KNOCK_LEAN = 0.055;
/** World units it is pushed away. */
const SHOT_WAY = 9;
const KNOCK_WAY = 7;
/** Lean and world units that a piece of wreckage below its tracks lifts it, and how near to it the piece must be. */
const TRIP_LEAN = 0.05;
const TRIP_RISE = 9;
const TRIP_HEIGHT = 90;
const TRIP_MARGIN = 20;
const MOST_LEAN = 0.15;
const MOST_WAY = 26;
/** A hull rolls sideways more easily than it pitches. */
const PITCH_SHARE = 0.8;
const ROLL_SHARE = 1.25;
/** Without a barrel of its own the whole turret gives way a little. */
const TURRET_SLIDE = 0.3;
/** Degrees that a hit turns the turret aside, and world units that it throws the hull up. */
const JOLT_TURN = 9;
const MOST_TURN = 16;
const JOLT_LIFT = 11;
const TANK_WEIGHT = 3.5;
const STRENGTH_PER_WEIGHT = 115;
/** World units it goes down on its wheels when it lands. */
const TOUCHDOWN = 9;
/** Moved further than this between two frames: it was put somewhere else. */
const LEAP = 400;
/** Share of the hull that may be below water or snow before it is hard to see. */
const MOST_FLOODED = 0.5;
/** World units that the water reaches around the hull. */
const RIPPLE = 6;
/** Share of its height above the ground that a hover craft keeps in the 3D view. The match has it higher than a man, but its skirt nearly touches the ground. */
const SKIRT_GAP = 0.12;
/** In the 3D view a body rocks on its springs above wheels and tracks that stay on the ground: radians and world units until these are lifted as well. */
const TRAVEL = { wheels: 0.095, tracks: 0.055, up: 5, down: 12 };
const NOTHING = { x: 0, y: 0, z: 0 };
const taken = { x: 0, y: 0, z: 0 };
const scratch = new THREE.Quaternion();
/** Tanks, trucks, ships, hover craft and helicopters made of voxels. */
export class VehicleMotion implements Motion {
    private readonly tilt: Swing;
    private readonly shove: Swing;
    /** Degrees that the turret is thrown aside, in `y`. */
    private readonly twist: Swing;
    private readonly drive: Drive;
    private readonly sway: Sway;
    private readonly footing: Footing;
    private readonly hull = new Glide();
    private readonly gun = new Glide();
    private readonly barrel?: Barrel;
    private readonly recoil = new Recoil();
    private readonly lamp: HitFlash;
    private readonly stillness: Stillness;
    /** How strongly it answers to a push. */
    private readonly give: number;
    private readonly length: number;
    private readonly width: number;
    private readonly height: number;
    private listFront = 0;
    private listRight = 0;
    private depth = 0;
    /** World units that a hover craft is shown lower than the match has it. */
    private low = 0;
    private medium = Medium.Ground;
    private heading = 0;
    /** All that the hull leans to, in radians. */
    private leanX = 0;
    private leanZ = 0;
    /** Degrees between the drawn hull and the direction of the match. */
    private aside = 0;
    /** Way that it slides ahead of its place in the match, to its side, or falls behind it. */
    private slideX = 0;
    private slideZ = 0;
    private x = NaN;
    private z = NaN;
    /** The lean that the match has it in, on a bridge or a ramp. */
    private tiltX = 0;
    private tiltY = 0;
    private posed = false;
    private aimed = false;
    /**
     * @param unit Game object, only read
     * @param drawn Its entity in the scene
     */
    constructor(private readonly unit: any, private readonly drawn: any, private readonly ride: Ride) {
        const { rules } = unit;
        const box = drawn.bodyVxlBuilder?.getLocalBoundingBox?.();
        const length = clamp(box ? (box.max.y - box.min.y) / 2 : 100, 40, 260);
        const width = clamp(box ? (box.max.x - box.min.x) / 2 : 55, 25, 120);
        const height = clamp(box ? box.max.z : 60, 30, 160);
        const weight = Number(rules.weight) || clamp((Number(rules.strength) || 0) / STRENGTH_PER_WEIGHT, 0.6, 4);
        this.length = length;
        this.width = width;
        this.height = height;
        this.give = ride.give * Math.min(2, Math.sqrt(TANK_WEIGHT / weight));
        this.tilt = new Swing(ride.lean, MOST_LEAN);
        this.shove = new Swing(ride.shift, MOST_WAY);
        this.twist = new Swing(ride.lean, MOST_TURN);
        this.drive = new Drive(unit, ride, this.tilt, this.shove);
        this.sway = new Sway(ride, Number(unit.id) || 0, length);
        this.footing = new Footing({
            length: length * 0.8, width: width * 0.8, springs: ride.springs, hasAxles: ride.hasAxles, floats: ride.hovers, draught: height * MOST_FLOODED,
        });
        this.barrel = drawn.barrel && new Barrel(drawn.barrel);
        this.lamp = new HitFlash((amount) => drawn.flash(amount));
        this.stillness = new Stillness(unit, drawn, Math.max(length, height));
    }
    rests(stage: MotionStage): boolean {
        const { velocity } = this.unit.moveTrait ?? {}, { rotation } = this.drawn.tiltObj;
        return !velocity?.x && !velocity?.z && rotation.x === this.tiltX && rotation.y === this.tiltY && this.stillness.holds(stage);
    }
    update(stage: MotionStage): void {
        const { unit, drawn, tilt, shove, footing, hull, sway, drive } = this;
        if (unit.warpedOutTrait?.isActive()) {
            return;
        }
        const { x, y, z } = drawn.getPosition();
        const arrived = !(Math.abs(x - this.x) + Math.abs(z - this.z) < LEAP);
        if (arrived) {
            this.stop();
        }
        this.x = x;
        this.z = z;
        const facing = drawn.lastDirection ?? unit.direction;
        const { ground, traction: tractions } = stage.ctx;
        const traction = tractions.get(unit.id);
        hull.follow(facing, stage);
        this.aside = hull.behind + (traction?.yaw ?? 0) / RADIANS;
        this.heading = (facing + this.aside) * RADIANS;
        const { slide = 0, drift = 0 } = traction ?? {};
        this.slideX = -Math.sin(this.heading) * slide - Math.cos(this.heading) * drift;
        this.slideZ = -Math.cos(this.heading) * slide + Math.sin(this.heading) * drift;
        const { rotation } = drawn.tiltObj;
        this.tiltX = rotation.x;
        this.tiltY = rotation.y;
        const mapX = Math.sin(rotation.y) * rotation.x;
        const mapZ = Math.cos(rotation.y) * rotation.x;
        const medium = unit.zone === ZoneType.Air ? Medium.Air
            : ground.isWater(x, z, y) ? Medium.Water
            : this.ride.hovers ? Medium.Cushion : Medium.Ground;
        const grounded = medium === Medium.Ground || medium === Medium.Cushion;
        if (this.medium === Medium.Air && grounded && !arrived) {
            shove.kick(0, -TOUCHDOWN, 0);
        }
        this.medium = medium;
        this.low = this.ride.hovers && viewFrame.isSolid && medium !== Medium.Air
            ? (1 - SKIRT_GAP) * Math.max(0, y - (unit.onBridge ? ground.floorY(x, z, y) : ground.mapY(x, z))) : 0;
        if (grounded && !unit.onBridge) {
            footing.follow(stage, x + this.slideX, z + this.slideZ, this.heading, ground.mapY(x, z), arrived);
        }
        else {
            footing.release(stage, this.heading, mapX, mapZ, arrived);
        }
        drive.step(stage, this.heading, medium, traction);
        sway.step(stage, x, z, this.heading, medium);
        tilt.step(drive.leanX, 0, drive.leanZ);
        shove.step();
        this.twist.step();
        this.pose(mapX, mapZ, grounded);
        this.wade(stage, x, y, z);
        this.recoil.step(stage.dt);
        // Barrels of the solid models are moved by their skin.
        drawn.recoil = this.recoil.offset;
        this.aim(facing, stage);
        this.lamp.step(stage.dt);
        this.stillness.begin(stage, medium === Medium.Ground && drive.isResting && tilt.resting && shove.resting && this.twist.resting &&
            footing.isSettled && sway.isAground && hull.behind === 0 && this.gun.behind === 0 && this.recoil.isHome && this.barrel?.isSteady !== false &&
            !this.lamp.isBusy && !hasLowMarks(drawn) && (viewFrame.isSolid || !footing.flooded));
    }
    fire(shot: Shot, heading: number): void {
        this.stillness.end();
        const force = shot.push * this.give;
        const x = Math.sin(heading);
        const z = Math.cos(heading);
        this.push(x, z, force * SHOT_LEAN);
        this.shove.kick(x * force * SHOT_WAY, shot.steep ? -force * SHOT_WAY : 0, z * force * SHOT_WAY);
        this.recoil.start(shot.slide, shot.seconds);
    }
    knock(x: number, z: number, force: number): void {
        const share = force * this.give;
        this.push(x, z, share * KNOCK_LEAN);
        this.shove.kick(x * share * KNOCK_WAY, share * KNOCK_WAY * 0.4, z * share * KNOCK_WAY);
    }
    /** Something hard lies at this place. If its tracks are on it, they lift the hull on that side. */
    trip(x: number, y: number, z: number, force: number): void {
        const velocity = this.unit.moveTrait?.velocity;
        const wayX = x - this.x - this.slideX;
        const wayZ = z - this.z - this.slideZ;
        const sin = Math.sin(this.heading);
        const cos = Math.cos(this.heading);
        if (this.medium !== Medium.Ground || !(velocity?.x || velocity?.z) || Math.abs(y - this.drawn.getPosition().y) > TRIP_HEIGHT ||
            Math.abs(wayX * sin + wayZ * cos) > this.length + TRIP_MARGIN || Math.abs(wayX * cos - wayZ * sin) > this.width) {
            return;
        }
        const share = force * this.give;
        const way = Math.hypot(wayX, wayZ) || 1;
        this.push(-wayX / way, -wayZ / way, share * TRIP_LEAN);
        this.shove.kick(0, share * TRIP_RISE, 0);
    }
    flash(heavy: boolean): void {
        this.lamp.start(heavy);
        this.stillness.end();
    }
    shake(turn: number, lift: number): void {
        this.stillness.end();
        this.twist.kick(0, turn * this.give * JOLT_TURN, 0);
        this.shove.kick(0, lift * this.give * JOLT_LIFT, 0);
    }
    list(front: number, right: number, depth: number): void {
        // Whoever is damaged says so in every frame.
        if (front === this.listFront && right === this.listRight && depth === this.depth) {
            return;
        }
        this.stillness.end();
        this.listFront = front;
        this.listRight = right;
        this.depth = depth;
    }
    reset(): void {
        this.stop();
        this.drawn.springs?.set(0, 0, 0);
        this.x = NaN;
        this.recoil.reset();
        this.lamp.reset();
        this.gun.reset();
        this.barrel?.reset();
        this.hull.reset();
        this.release();
        if (this.aimed) {
            this.turn(this.drawn.lastDirection ?? this.unit.direction, 0);
            this.aimed = false;
        }
    }
    leave(): THREE.Object3D | undefined {
        this.lamp.reset();
        return this.posed ? this.drawn.poseObj : undefined;
    }
    private stop(): void {
        this.stillness.end();
        this.tilt.reset();
        this.shove.reset();
        this.twist.reset();
        this.drive.reset();
        this.sway.reset();
    }
    /** Leans the top of the hull over by an angle, more across than along. */
    private push(x: number, z: number, angle: number): void {
        this.stillness.end();
        const sin = Math.sin(this.heading);
        const cos = Math.cos(this.heading);
        const along = (x * sin + z * cos) * PITCH_SHARE * angle;
        const across = (x * cos - z * sin) * ROLL_SHARE * angle;
        this.tilt.kick(along * sin + across * cos, 0, along * cos - across * sin);
    }
    private pose(mapX: number, mapZ: number, grounded: boolean): void {
        const { drawn, tilt, shove, footing, sway, aside } = this;
        const sin = Math.sin(this.heading);
        const cos = Math.cos(this.heading);
        const { x: takenX, y: takenY, z: takenZ } = this.spring(grounded, tilt.x + sway.leanX, shove.y + sway.lift + this.drive.tremble, tilt.z + sway.leanZ);
        const leanX = (this.leanX = footing.leanX + tilt.x + sway.leanX - takenX + this.listRight * cos - this.listFront * sin);
        const leanZ = (this.leanZ = footing.leanZ + tilt.z + sway.leanZ - takenZ - this.listRight * sin - this.listFront * cos);
        const rise = footing.rise + shove.y + sway.lift + this.drive.tremble - takenY - this.low - (this.medium === Medium.Water ? this.depth : 0);
        const wayX = shove.x + sway.wayX + this.slideX;
        const wayZ = shove.z + sway.wayZ + this.slideZ;
        if (leanX === mapX && leanZ === mapZ && rise === 0 && aside === 0 && wayX === 0 && wayZ === 0) {
            this.release();
            return;
        }
        lowerMarks(drawn, -rise, this.low);
        const { position, quaternion } = drawn.poseObj;
        position.set(wayX, 0, wayZ);
        if (grounded) {
            const dipX = leanX - mapX;
            const dipZ = leanZ - mapZ;
            setHeight(position, rise, Math.sqrt(dipX * dipX + dipZ * dipZ) * this.length);
        }
        else {
            position.y = rise;
        }
        const turn = (aside * RADIANS + sway.turn) / 2;
        setLean(quaternion, leanX, leanZ).multiply(scratch.set(0, Math.sin(turn), 0, Math.cos(turn)));
        quaternion.multiply(setLean(scratch, -mapX, -mapZ));
        drawn.poseObj.updateMatrix();
        this.posed = true;
    }
    /** Hands as much of a movement to the body alone as its springs can take. @returns That share of it */
    private spring(grounded: boolean, leanX: number, lift: number, leanZ: number): Readonly<{ x: number; y: number; z: number }> {
        const springs: BodySprings | undefined = this.drawn.springs;
        if (!springs) {
            return NOTHING;
        }
        const size = Math.sqrt(leanX * leanX + leanZ * leanZ), most = this.ride.hasAxles ? TRAVEL.wheels : TRAVEL.tracks, share = !grounded ? 0 : size > most ? most / size : 1;
        taken.x = leanX * share;
        taken.y = grounded ? clamp(lift, -TRAVEL.down, TRAVEL.up) : 0;
        taken.z = leanZ * share;
        springs.set(taken.x, taken.z, taken.y);
        return taken;
    }
    /** Sinks it into the water, snow or ice of a crater. */
    private wade(stage: MotionStage, x: number, y: number, z: number): void {
        const { heading, height, footing: { flooded, surface, rise } } = this;
        if (flooded) {
            const { position } = this.drawn.poseObj;
            const top = y + position.y + Math.min(height * MOST_FLOODED, surface - rise);
            // The roof of a hull that leans hangs over its floor, there it would show through the water.
            const overX = (this.leanX * height) / 2;
            const overZ = (this.leanZ * height) / 2;
            const along = Math.abs(overX * Math.sin(heading) + overZ * Math.cos(heading));
            const across = Math.abs(overX * Math.cos(heading) - overZ * Math.sin(heading));
            stage.waterline.add(x + position.x + overX, top, z + position.z + overZ, y, heading, this.width + RIPPLE + across, this.length + RIPPLE + along);
        }
    }
    private release(): void {
        if (this.posed) {
            this.posed = false;
            lowerMarks(this.drawn, 0);
            clearPose(this.drawn.poseObj);
        }
    }
    private aim(facing: number, stage: MotionStage): void {
        const { drawn, gun, barrel, footing, aside } = this;
        if (!drawn.turret || !this.unit.turretTrait) {
            return;
        }
        const goal = drawn.lastTurretFacing ?? facing;
        gun.follow(goal, stage);
        const angle = (goal + gun.behind) * RADIANS;
        barrel?.level(-footing.leanX * Math.sin(angle) - footing.leanZ * Math.cos(angle), stage.dt);
        if (gun.behind !== 0 || aside !== 0 || this.recoil.offset !== 0 || this.twist.y !== 0 || barrel?.isLevel === false) {
            this.turn(facing + aside, this.recoil.offset);
            this.aimed = true;
        }
        else if (this.aimed) {
            this.turn(facing, 0);
            this.aimed = false;
        }
    }
    /** @param facing Direction of the drawn hull in degrees */
    private turn(facing: number, slide: number): void {
        const { barrel, drawn: { turret, lastTurretFacing } } = this;
        const angle = ((lastTurretFacing ?? facing) + this.gun.behind + this.twist.y - facing) * RADIANS;
        if (barrel) {
            barrel.place(angle, slide);
        }
        else {
            turret.position.set(Math.sin(angle) * slide * TURRET_SLIDE, 0, Math.cos(angle) * slide * TURRET_SLIDE);
        }
        turret.rotation.y = angle;
        turret.updateMatrix();
    }
}
function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}
