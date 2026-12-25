import { HealthLevel } from "@/game/gameobject/unit/HealthLevel";
import { Surface } from "../core/GroundModel";
import type { Traction } from "../traction/Traction";
import type { MotionStage } from "./MotionStage";
import { Medium, type Ride } from "./rides";
import type { Swing } from "./Swing";
/** Usual speed of a tank, in world units per step of the match. */
const TANK_SPEED = 27;
/** Slower than this counts as standing. */
const CREEP = 0.05;
const ROUGHNESS: Record<Surface, number> = {
    [Surface.Soil]: 1, [Surface.Grass]: 0.8, [Surface.Hard]: 0.12, [Surface.Rock]: 1.2,
    [Surface.Sand]: 0.7, [Surface.Snow]: 0.6, [Surface.Water]: 0,
};
/** World units from one bump to the next. */
const BUMP_WAY = [55, 150] as const;
const BUMP_LEAN = 0.02;
const BUMP_LIFT = 4.5;
/** The engine runs on for a while after a drive. */
const ENGINE_SECONDS = 4;
/** World units, less than half a pixel. */
const TREMBLE = 1.5;
/** From this throttle on the engine shakes the hull while it drives, and how much more than when it stands. */
const LABOUR = 0.6;
const LABOUR_TREMBLE = 2.6;
/** What driving does to a hull: it nods, leans in curves, bounces on rough ground, trembles with its engine. */
export class Drive {
    /** Lean that the forces of driving pull the hull to, in radians. */
    leanX = 0;
    leanZ = 0;
    /** Shaking of the engine, world units up or down. */
    tremble = 0;
    /** It stands, and its engine has gone off. */
    isResting = false;
    /** Speed the crew has got used to. */
    private habitX = 0;
    private habitZ = 0;
    private road = 0;
    private engine = 0;
    constructor(private readonly unit: any, private readonly ride: Ride, private readonly tilt: Swing, private readonly shove: Swing) { }
    /**
     * @param heading Direction of the nose in radians
     * @param medium What carries it at the moment
     * @param traction How it gets on with the ground
     */
    step(stage: MotionStage, heading: number, medium: Medium, traction?: Traction): void {
        const { unit, ride } = this;
        const airborne = medium === Medium.Air;
        const velocity = unit.moveTrait?.velocity;
        const sin = Math.sin(heading);
        const cos = Math.cos(heading);
        const slip = (traction?.slideSpeed ?? 0) * stage.tick;
        const speedX = (velocity?.x ?? 0) - sin * slip;
        const speedZ = (velocity?.z ?? 0) - cos * slip;
        const gainX = speedX - this.habitX;
        const gainZ = speedZ - this.habitZ;
        const speed = Math.sqrt(speedX * speedX + speedZ * speedZ);
        this.tremble = 0;
        this.leanX = this.leanZ = 0;
        if (speed === 0 && Math.abs(gainX) + Math.abs(gainZ) < CREEP) {
            this.habitX = this.habitZ = 0;
        }
        else {
            this.habitX += gainX * stage.habit;
            this.habitZ += gainZ * stage.habit;
            // Inertia pulls a hull on wheels backwards when it starts, a rotor blade is tilted to where it wants to go.
            const sign = airborne ? 1 : -1;
            const along = -(gainX * sin + gainZ * cos) * ride.nod * sign;
            const across = (gainX * cos - gainZ * sin) * ride.curve * sign;
            const flight = airborne ? ride.flight : 0;
            this.leanX = across * cos - along * sin + speedX * flight;
            this.leanZ = -across * sin - along * cos + speedZ * flight;
        }
        const hasEngine = medium === Medium.Ground && stage.detailed;
        if (hasEngine) {
            this.shake(stage, speed, traction?.effort ?? 0);
        }
        this.isResting = speed === 0 && this.habitX === 0 && this.habitZ === 0 && !(hasEngine && this.engine > 0);
    }
    reset(): void {
        this.habitX = this.habitZ = this.engine = this.tremble = 0;
    }
    private shake(stage: MotionStage, speed: number, effort: number): void {
        const { unit, ride } = this;
        const { random, ground } = stage.ctx;
        if (speed > CREEP) {
            this.engine = ENGINE_SECONDS;
            this.road -= (speed * stage.realDt) / stage.tick;
            if (this.road <= 0) {
                this.road = random.range(...BUMP_WAY);
                const { x, y, z } = unit.position.worldPosition;
                const force = ride.bumps * ROUGHNESS[ground.surfaceAt(x, z, y)] * Math.min(1.5, speed / TANK_SPEED);
                this.tilt.kick(random.spread(BUMP_LEAN) * force, 0, random.spread(BUMP_LEAN) * force);
                this.shove.kick(0, random.range(0.4, 1) * BUMP_LIFT * force, 0);
            }
            if (effort > LABOUR) {
                this.tremble = Math.sin(stage.time * 83) * Math.sin(stage.time * 31 + this.road) * TREMBLE * LABOUR_TREMBLE * effort;
            }
        }
        else if (this.engine > 0) {
            this.engine -= stage.dt;
            if (this.engine <= 0) {
                // A last shudder when it goes off.
                this.tilt.kick(random.spread(BUMP_LEAN) * 0.5, 0, random.spread(BUMP_LEAN) * 0.5);
                return;
            }
            const rough = unit.healthTrait?.level === HealthLevel.Red ? 1.6 : 1;
            this.tremble = Math.sin(stage.time * 71) * Math.sin(stage.time * 23 + this.road) * TREMBLE * rough;
        }
    }
}
