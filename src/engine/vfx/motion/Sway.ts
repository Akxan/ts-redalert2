import { CALM } from "../core/WeatherPose";
import { approach } from "./Motion";
import type { MotionStage } from "./MotionStage";
import { Medium, type Ride } from "./rides";
/** Two trains of waves: direction, radians per world unit, radians per second. */
const SWELL = { x: 0.8, z: 0.6, width: (2 * Math.PI) / 1000, pace: (2 * Math.PI) / 3.6, share: 1 };
const CROSS_SEA = { x: -0.42, z: 0.91, width: (2 * Math.PI) / 610, pace: (2 * Math.PI) / 2.5, share: 0.5 };
const WAVES = [SWELL, CROSS_SEA];
/** Lean and lift of a small ship in a storm, in radians and world units. */
const WAVE_LEAN = 0.095;
const WAVE_LIFT = 12;
/** Hulls up to this half length feel the waves in full, longer ones bridge them. */
const SMALL_HULL = 90;
/** The same for something that hangs in the air, which also drifts about. */
const AIR_LEAN = 0.05;
const AIR_LIFT = 12;
const AIR_WAY = 11;
/** Air is never quite still. */
const CALM_AIR = 0.35;
/** Slow movement of a hull that water or air carries, and what the weather does to any hull. */
export class Sway {
    /** Radians. */
    leanX = 0;
    leanZ = 0;
    turn = 0;
    /** World units. */
    lift = 0;
    wayX = 0;
    wayZ = 0;
    /** Its own share, without the weather. */
    private readonly own = { leanX: 0, leanZ: 0, lift: 0, wayX: 0, wayZ: 0 };
    private toLeanX = 0;
    private toLeanZ = 0;
    private toLift = 0;
    private toWayX = 0;
    private toWayZ = 0;
    private readonly phase: number;
    private readonly pitch: number;
    /**
     * @param id Of the unit. Neighbours do not sway in step
     * @param length Half the length of the hull
     */
    constructor(private readonly ride: Ride, private readonly id: number, length: number) {
        this.phase = (id * 2.399) % (Math.PI * 2);
        this.pitch = Math.min(1, SMALL_HULL / length);
    }
    /** Whether only the weather moves it. */
    get isAground(): boolean {
        const { own } = this;
        return own.leanX === 0 && own.leanZ === 0 && own.lift === 0 && own.wayX === 0 && own.wayZ === 0;
    }
    /**
     * @param heading Direction of the nose in radians
     * @param medium What carries it at the moment
     */
    step(stage: MotionStage, x: number, z: number, heading: number, medium: Medium): void {
        this.toLeanX = this.toLeanZ = this.toLift = this.toWayX = this.toWayZ = 0;
        if (medium === Medium.Water) {
            this.float(stage, x, z, heading);
        }
        else if (medium !== Medium.Ground) {
            this.hang(stage, medium === Medium.Air);
        }
        const { own } = this;
        // Nothing jumps when a unit takes off or leaves the water.
        own.leanX = approach(own.leanX, this.toLeanX, stage.habit, 1e-4);
        own.leanZ = approach(own.leanZ, this.toLeanZ, stage.habit, 1e-4);
        own.lift = approach(own.lift, this.toLift, stage.habit, 0.02);
        own.wayX = approach(own.wayX, this.toWayX, stage.habit, 0.02);
        own.wayZ = approach(own.wayZ, this.toWayZ, stage.habit, 0.02);
        const weather = stage.ctx.weatherPoses.get(this.id) ?? CALM;
        this.leanX = own.leanX + weather.leanX;
        this.leanZ = own.leanZ + weather.leanZ;
        this.turn = weather.turn;
        this.lift = own.lift + weather.lift;
        this.wayX = own.wayX + weather.wayX;
        this.wayZ = own.wayZ + weather.wayZ;
    }
    reset(): void {
        const { own } = this;
        own.leanX = own.leanZ = own.lift = own.wayX = own.wayZ = 0;
        this.leanX = this.leanZ = this.turn = this.lift = this.wayX = this.wayZ = 0;
    }
    private float(stage: MotionStage, x: number, z: number, heading: number): void {
        const force = this.ride.sway * stage.swell;
        let leanX = 0;
        let leanZ = 0;
        for (const wave of WAVES) {
            const phase = (x * wave.x + z * wave.z) * wave.width - stage.time * wave.pace;
            const slope = Math.cos(phase) * wave.share * force * WAVE_LEAN;
            leanX += slope * wave.x;
            leanZ += slope * wave.z;
            this.toLift += Math.sin(phase) * wave.share * force * WAVE_LIFT;
        }
        const sin = Math.sin(heading);
        const cos = Math.cos(heading);
        const less = (leanX * sin + leanZ * cos) * (1 - this.pitch);
        this.toLeanX = leanX - less * sin;
        this.toLeanZ = leanZ - less * cos;
    }
    private hang(stage: MotionStage, adrift: boolean): void {
        const { phase } = this;
        const { time, swell, windX, windZ } = stage;
        const force = this.ride.sway * (CALM_AIR + (1 - CALM_AIR) * swell);
        this.toLeanX = (Math.sin(time * 1.3 + phase) + 0.5 * Math.sin(time * 2.9 + phase * 3)) * AIR_LEAN * force;
        this.toLeanZ = (Math.sin(time * 1.1 + phase * 2) + 0.5 * Math.sin(time * 2.5 + phase * 5)) * AIR_LEAN * force;
        if (adrift) {
            const drift = Math.sin(time * 0.9 + phase) + 0.4 * Math.sin(time * 2.1 + phase * 4);
            this.toWayX = drift * windX * AIR_WAY * force;
            this.toWayZ = drift * windZ * AIR_WAY * force;
            this.toLift = Math.sin(time * 1.7 + phase * 2) * AIR_LIFT * force;
        }
    }
}
