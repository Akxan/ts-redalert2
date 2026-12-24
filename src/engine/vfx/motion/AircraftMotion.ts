import * as THREE from "three";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { getTurn, Glide } from "./Glide";
import { HitFlash } from "./HitFlash";
import { clearPose, setLean, type Motion } from "./Motion";
import type { MotionStage } from "./MotionStage";
import { Medium, type Ride } from "./rides";
import type { Shot } from "./Shot";
import { Sway } from "./Sway";
import { Swing } from "./Swing";
const RADIANS = Math.PI / 180;
/** Radians and world units of a hit, and of a missile that leaves its rail. */
const KNOCK_LEAN = 0.09;
const KNOCK_WAY = 8;
const LAUNCH_LIFT = 7;
/** World units it goes down on its wheels when it lands. */
const TOUCHDOWN = 9;
const MOST_LEAN = 0.3;
const MOST_WAY = 30;
const HALF_LENGTH = 90;
/** Radians and world units by which a hit throws it to one side and down. */
const SHAKE_LEAN = 0.16;
const SHAKE_LIFT = 9;
/** Some planes roll in the match, all at once. Steps of the match to spread that over. */
const ROLL_SPREAD = 9;
/** Radians of bank for each degree per second, for the planes the match keeps flat. */
const BANK = 0.0048;
const MOST_BANK = 0.6;
/** World units per step of the match, a slower plane hovers and does not need its wings. */
const CRUISE = 30;
const CLIMB_SHARE = 0.6;
const MOST_CLIMB = 0.28;
const scratch = new THREE.Quaternion();
const angles = new THREE.Euler(0, 0, 0, "YXZ");
/** Jets and transport planes: the match turns them in steps and flat, here they fly in one movement and bank. */
export class AircraftMotion implements Motion {
    private readonly tilt: Swing;
    private readonly shove: Swing;
    private readonly sway: Sway;
    private readonly yaw = new Glide();
    private readonly pitch = new Glide();
    private readonly roll = new Glide();
    private readonly lamp: HitFlash;
    private airborne = false;
    private lastYaw?: number;
    private toX = 0;
    private toZ = 0;
    private listFront = 0;
    private listRight = 0;
    private posed = false;
    /**
     * @param unit Game object, only read
     * @param drawn Its entity in the scene
     */
    constructor(private readonly unit: any, private readonly drawn: any, private readonly ride: Ride) {
        this.tilt = new Swing(ride.lean, MOST_LEAN);
        this.shove = new Swing(ride.shift, MOST_WAY);
        this.sway = new Sway(ride, Number(unit.id) || 0, HALF_LENGTH);
        this.lamp = new HitFlash((amount) => drawn.flash(amount));
    }
    update(stage: MotionStage): void {
        const { unit, drawn, tilt, shove, sway, yaw, pitch, roll } = this;
        if (unit.warpedOutTrait?.isActive()) {
            return;
        }
        const airborne = unit.zone === ZoneType.Air;
        if (this.airborne && !airborne) {
            shove.kick(0, -TOUCHDOWN, 0);
        }
        this.airborne = airborne;
        yaw.follow(unit.yaw, stage);
        pitch.follow(unit.pitch, stage);
        roll.follow(unit.roll, stage, unit.isCrashing ? undefined : ROLL_SPREAD);
        this.fly(stage, airborne && !unit.isCrashing);
        tilt.step(this.toX, 0, this.toZ);
        shove.step();
        const { x, z } = unit.position.worldPosition;
        sway.step(stage, x, z, unit.yaw * RADIANS, airborne ? Medium.Air : Medium.Ground);
        this.lamp.step(stage.dt);
        const sin = Math.sin(unit.yaw * RADIANS);
        const cos = Math.cos(unit.yaw * RADIANS);
        const list = airborne ? 1 : 0;
        const leanX = tilt.x + sway.leanX + (this.listRight * cos - this.listFront * sin) * list;
        const leanZ = tilt.z + sway.leanZ - (this.listRight * sin + this.listFront * cos) * list;
        const turned = yaw.behind !== 0 || pitch.behind !== 0 || roll.behind !== 0;
        if (!turned && leanX === 0 && leanZ === 0 && sway.lift === 0 && shove.resting) {
            this.release();
            return;
        }
        const { position, quaternion } = drawn.poseObj;
        position.set(shove.x + sway.wayX, shove.y + sway.lift, shove.z + sway.wayZ);
        setLean(quaternion, leanX, leanZ);
        if (turned) {
            angles.set((unit.pitch + pitch.behind) * RADIANS, (unit.yaw + yaw.behind) * RADIANS, (unit.roll + roll.behind) * RADIANS);
            quaternion.multiply(scratch.setFromEuler(angles)).multiply(scratch.copy(drawn.tiltObj.quaternion).invert());
        }
        drawn.poseObj.updateMatrix();
        this.posed = true;
    }
    fire(shot: Shot): void {
        this.shove.kick(0, (shot.push + shot.impact) * LAUNCH_LIFT, 0);
    }
    knock(x: number, z: number, force: number): void {
        const share = force * this.ride.give;
        this.tilt.kick(x * share * KNOCK_LEAN, 0, z * share * KNOCK_LEAN);
        this.shove.kick(x * share * KNOCK_WAY, share * KNOCK_WAY * 0.5, z * share * KNOCK_WAY);
    }
    flash(heavy: boolean): void {
        this.lamp.start(heavy);
    }
    shake(turn: number, lift: number): void {
        const heading = this.unit.yaw * RADIANS;
        this.tilt.kick(-Math.cos(heading) * turn * SHAKE_LEAN, 0, Math.sin(heading) * turn * SHAKE_LEAN);
        this.shove.kick(0, -Math.abs(lift) * SHAKE_LIFT, 0);
    }
    list(front: number, right: number): void {
        this.listFront = front;
        this.listRight = right;
    }
    reset(): void {
        this.tilt.reset();
        this.shove.reset();
        this.sway.reset();
        this.lamp.reset();
        this.yaw.reset();
        this.pitch.reset();
        this.roll.reset();
        this.lastYaw = undefined;
        this.airborne = false;
        this.release();
    }
    leave(): undefined {
        this.lamp.reset();
    }
    /** Leans into the curve and up into the climb. */
    private fly(stage: MotionStage, flying: boolean): void {
        const { unit } = this;
        if (stage.realDt === 0) {
            return;
        }
        const heading = unit.yaw + this.yaw.behind;
        const rate = this.lastYaw === undefined ? 0 : getTurn(this.lastYaw, heading) / stage.realDt;
        this.lastYaw = heading;
        this.toX = this.toZ = 0;
        const velocity = unit.moveTrait?.velocity;
        if (flying && velocity) {
            const speed = Math.sqrt(velocity.x * velocity.x + velocity.z * velocity.z);
            const wings = Math.min(1, speed / CRUISE);
            const climb = clamp(Math.atan2(velocity.y, CRUISE) * CLIMB_SHARE * wings, MOST_CLIMB);
            const bank = unit.rules.pitchAngle ? 0 : clamp(rate * BANK * wings, MOST_BANK);
            const sin = Math.sin(heading * RADIANS);
            const cos = Math.cos(heading * RADIANS);
            this.toX = sin * climb - cos * bank;
            this.toZ = cos * climb + sin * bank;
        }
    }
    private release(): void {
        if (this.posed) {
            this.posed = false;
            clearPose(this.drawn.poseObj);
        }
    }
}
function clamp(value: number, most: number): number {
    return Math.min(most, Math.max(-most, value));
}
