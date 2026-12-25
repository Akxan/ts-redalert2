import type * as THREE from "three";
import { viewFrame } from "../core/ViewFrame";
import { CALM, type WeatherPose } from "../core/WeatherPose";
import type { Traction } from "../traction/Traction";
import type { MotionStage } from "./MotionStage";
/** What stands looks for new craters and mud below it this often. A little more than a `Footing` wants, so that it looks every time. */
const LOOK_SECONDS = 0.26;
/** Units that stand next to each other do not look in the same frame. */
const TURNS = 15;
const NOWHERE = { x: NaN, y: NaN, z: NaN };
/**
 * What the picture of a unit was made of the last time it was moved. As long as all of that stays the same and nothing of it
 * swings any more, it would only be put where it is already: most units of a long match just stand there.
 */
export class Stillness {
    private isCalm = false;
    private seconds: number;
    private isSolid = false;
    private x = NaN;
    private y = NaN;
    private z = NaN;
    private direction: number | undefined;
    private turret: number | undefined;
    private stance: unknown;
    private zone: unknown;
    private onBridge: unknown;
    private slide = 0;
    private drift = 0;
    private yaw = 0;
    private slip = 0;
    private effort = 0;
    private slope = 0;
    private readonly weather: WeatherPose = { ...CALM };
    /**
     * @param unit Game object, only read
     * @param drawn Its entity in the scene
     * @param size World units from its middle to its furthest corner
     */
    constructor(private readonly unit: any, private readonly drawn: any, private readonly size: number) {
        this.seconds = (((Number(unit.id) || 0) % TURNS) / TURNS) * LOOK_SECONDS;
    }
    /** Something happens to it, so it has to be moved in the next frame in any case. */
    end(): void {
        this.isCalm = false;
    }
    /**
     * Call after it has been moved.
     * @param isCalm Nothing of it swings, turns or lights up any more
     */
    begin({ ctx: { traction, weatherPoses } }: MotionStage, isCalm: boolean): void {
        this.isCalm = isCalm;
        if (!isCalm) {
            return;
        }
        const { unit, drawn } = this, { x, y, z } = drawn.getPosition() as THREE.Vector3;
        this.isSolid = viewFrame.isSolid;
        this.x = x;
        this.y = y;
        this.z = z;
        this.direction = drawn.lastDirection ?? unit.direction;
        this.turret = drawn.lastTurretFacing;
        this.stance = unit.stance;
        this.zone = unit.zone;
        this.onBridge = unit.onBridge;
        this.follow(traction.get(unit.id));
        Object.assign(this.weather, weatherPoses.get(unit.id) ?? CALM);
    }
    /** Whether another look at it can be left out in this frame. Asked instead of it, once per frame. */
    holds(stage: MotionStage): boolean {
        if (!this.isCalm) {
            return false;
        }
        this.seconds += stage.dt;
        if (this.seconds >= LOOK_SECONDS) {
            this.seconds %= LOOK_SECONDS;
            return false;
        }
        const { unit, drawn } = this, { x, y, z } = (drawn.getPosition() ?? NOWHERE) as THREE.Vector3;
        return x === this.x && z === this.z && y === this.y && (drawn.lastDirection ?? unit.direction) === this.direction &&
            drawn.lastTurretFacing === this.turret && unit.stance === this.stance && unit.zone === this.zone && unit.onBridge === this.onBridge &&
            viewFrame.isSolid === this.isSolid && this.isHeld(stage.ctx.traction.get(unit.id)) && this.isLight(stage);
    }
    private follow(traction: Traction | undefined): void {
        this.slide = traction?.slide ?? 0;
        this.drift = traction?.drift ?? 0;
        this.yaw = traction?.yaw ?? 0;
        this.slip = traction?.slip ?? 0;
        this.effort = traction?.effort ?? 0;
        this.slope = traction?.bed.slope ?? 0;
    }
    private isHeld(traction: Traction | undefined): boolean {
        return traction
            ? traction.slide === this.slide && traction.drift === this.drift && traction.yaw === this.yaw && traction.slip === this.slip &&
                traction.effort === this.effort && traction.bed.slope === this.slope
            : this.slide === 0 && this.drift === 0 && this.yaw === 0 && this.slip === 0 && this.effort === 0 && this.slope === 0;
    }
    /** Whether the wind has moved it by less than one sees. */
    private isLight({ unseen, ctx: { weatherPoses } }: MotionStage): boolean {
        const { weather, size } = this, { leanX, leanZ, wayX, wayZ, lift, turn, duck } = weatherPoses.get(this.unit.id) ?? CALM;
        return (Math.abs(leanX - weather.leanX) + Math.abs(leanZ - weather.leanZ) + Math.abs(turn - weather.turn) + Math.abs(duck - weather.duck)) * size +
            Math.abs(wayX - weather.wayX) + Math.abs(wayZ - weather.wayZ) + Math.abs(lift - weather.lift) <= unseen;
    }
}
