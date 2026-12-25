import { airField, type Flow } from "../../air/AirField";
import { soft } from "../../air/shapes";
import type { VfxContext } from "../../core/VfxContext";
import type { WeatherPose } from "../../core/WeatherPose";
import { Canopy, MIDDLE } from "./Canopy";
import type { FallenCanopies } from "./FallenCanopies";
/** World units of a model of somebody whose model is not there yet. */
const USUAL_SCALE = 0.844;
/** Share of the wind that shows as a way, the longest one, and share of the fall that is left when he begins to steer back. */
const CARRIED = 0.42;
const FURTHEST = 230;
const TURNING_BACK = 2 / 3;
/** How firmly he keeps to that way, per second, and how much gusts push him from it. */
const STEERING = 1.6;
const PUSHED = 0.5;
const MOST_WAY = 300;
/** A front pushes the cloth so many times harder than the air that moves behind it. */
const SHOCK = 14;
/** Seconds until he drifts along with a wind. */
const HABIT = 1.1;
/** Seconds of a swing below the cloth, how slowly it dies down, and radians per second that a gust of 1 unit per second gives it. */
const SWING = 3.4;
const DAMPING = 0.075;
const KICK = 0.0021;
/** Radians: of the swing with which he leaves the plane, of the one that never stops, what a storm adds to it, and at most. */
const FIRST = 0.3;
const IDLE = 0.035;
const STORMY = 0.17;
const MOST_SWING = 0.52;
/** Radians by which he leans into the wind to come back. */
const LEANING = 0.09;
/** World units above the ground where all of that comes to an end: the match says where he lands. */
const LANDING = 190;
/** Seconds in which the cloth opens. */
const OPENING = 0.85;
/** World units per second of a storm. */
const STORM = 900;
const TURN = Math.PI * 2;
const flow: Flow = { x: 0, y: 0, z: 0 };
const clamp = (value: number, most: number) => Math.min(most, Math.max(-most, value));
/**
 * Somebody who comes down on a parachute in the 3D view. The wind carries him off, gusts throw him about, he swings below the cloth and
 * steers back in time, so that he lands exactly where the match has him.
 */
export class Descent {
    private canopy?: Canopy;
    /** World units above the ground from where it was seen first. */
    private top = 0;
    private wayX = 0;
    private wayZ = 0;
    private speedX = 0;
    private speedZ = 0;
    /** Radians by which the cloth is further that way than he is. */
    private tiltX: number;
    private tiltZ: number;
    private tiltingX = 0;
    private tiltingZ = 0;
    private knownX = NaN;
    private knownZ = 0;
    private age = 0;
    private readonly phase: number;
    private readonly yaw: number;
    /**
     * @param unit Infantry of the match, only read, @param drawn its entity in the scene
     * @param fallen Takes the cloth when he is down
     */
    constructor(private readonly ctx: VfxContext, private readonly unit: any, private readonly drawn: any, private readonly fallen: FallenCanopies) {
        const id = Number(unit.id) || 0;
        this.phase = (id * 2.399) % TURN;
        this.yaw = (id * 1.7) % TURN;
        this.tiltX = FIRST * Math.cos(this.phase);
        this.tiltZ = FIRST * Math.sin(this.phase);
    }
    /** Is there a model of his parachute? Otherwise the picture of the match shows it. */
    get isShown(): boolean {
        return !!this.canopy?.isThere;
    }
    /** @param pose Where his body goes, in the next frame */
    update(dt: number, time: number, pose: WeatherPose, isSteady: boolean): void {
        const { ctx, drawn } = this, { x, y, z } = drawn.getPosition(), height = Math.max(0, y - ctx.ground.floorY(x, z, y));
        const scale = ctx.models.find(this.unit)?.scale ?? USUAL_SCALE, long = MIDDLE * scale;
        this.top = Math.max(this.top, height, 1);
        this.age += dt;
        airField.at(x + this.wayX, y + long, z + this.wayZ, flow);
        if (Number.isNaN(this.knownX)) {
            this.knownX = flow.x;
            this.knownZ = flow.z;
        }
        const near = 1 - Math.exp(-dt / HABIT), shock = airField.isCalm(x, z) ? 0 : airField.shockAt(x + this.wayX, y + long, z + this.wayZ);
        this.knownX += (flow.x - this.knownX) * near;
        this.knownZ += (flow.z - this.knownZ) * near;
        const gustX = (flow.x - this.knownX) * (1 + SHOCK * shock), gustZ = (flow.z - this.knownZ) * (1 + SHOCK * shock);
        const wind = Math.hypot(this.knownX, this.knownZ), toX = wind > 1 ? this.knownX / wind : 0, toZ = wind > 1 ? this.knownZ / wind : 0;
        // Carried off at first, and back again on the last third of his way.
        const left = Math.min(1, height / this.top), bow = (left * left * (1 - left)) / (TURNING_BACK * TURNING_BACK * (1 - TURNING_BACK));
        const reach = Math.min(FURTHEST, CARRIED * wind) * bow, rate = STEERING * STEERING;
        for (let rest = dt; rest > 1e-6; rest -= 0.034) {
            const step = Math.min(0.034, rest);
            this.speedX += ((toX * reach - this.wayX) * rate - this.speedX * 2 * STEERING * 0.8 + gustX * PUSHED) * step;
            this.speedZ += ((toZ * reach - this.wayZ) * rate - this.speedZ * 2 * STEERING * 0.8 + gustZ * PUSHED) * step;
            this.wayX = clamp(this.wayX + this.speedX * step, MOST_WAY);
            this.wayZ = clamp(this.wayZ + this.speedZ * step, MOST_WAY);
            this.swing(step, time, gustX, gustZ, toX, toZ, Math.min(1, wind / STORM), isSteady);
        }
        const free = soft(0, LANDING, height);
        pose.leanX = this.tiltX * free;
        pose.leanZ = this.tiltZ * free;
        // The middle of the cloth goes its way, and he hangs below it.
        pose.wayX = (this.wayX - long * Math.sin(this.tiltX)) * free;
        pose.wayZ = (this.wayZ - long * Math.sin(this.tiltZ)) * free;
        pose.duck = 0;
        this.show(time, scale, Math.hypot(gustX, gustZ));
    }
    /** He is down: the wind takes the cloth. Nothing of his way is left to be shown. */
    land(): undefined {
        const { canopy, drawn, ctx } = this;
        this.canopy = undefined;
        if (canopy?.isThere) {
            const { x, y, z } = drawn.getPosition(), { x: besideX, z: besideZ } = drawn.poseObj.position;
            this.fallen.add(canopy, x + besideX, ctx.ground.floorY(x, z, y), z + besideZ, this.tiltX, this.tiltZ, this.yaw, this.phase);
        }
        return undefined;
    }
    /** He is gone, and somebody else shows what becomes of his parachute. */
    leave(): undefined {
        if (this.canopy?.isThere) {
            this.canopy.remove();
        }
        this.canopy = undefined;
        return undefined;
    }
    private swing(dt: number, time: number, gustX: number, gustZ: number, toX: number, toZ: number, storm: number, isSteady: boolean): void {
        const pace = TURN / SWING, { phase } = this, much = isSteady ? 0 : (IDLE + STORMY * storm) * pace * pace * DAMPING * 2.4;
        const goalX = -toX * LEANING * storm, goalZ = -toZ * LEANING * storm;
        // Pushed a little in its own time it never comes to rest.
        const pushX = much * (Math.sin(time * pace + phase) + 0.5 * Math.sin(time * pace * 1.7 + phase * 3));
        const pushZ = much * (Math.sin(time * pace * 0.93 + phase * 2) + 0.5 * Math.sin(time * pace * 1.9 + phase * 5));
        this.tiltingX += (gustX * KICK - (this.tiltX - goalX) * pace * pace - this.tiltingX * 2 * DAMPING * pace + pushX) * dt;
        this.tiltingZ += (gustZ * KICK - (this.tiltZ - goalZ) * pace * pace - this.tiltingZ * 2 * DAMPING * pace + pushZ) * dt;
        this.tiltX += this.tiltingX * dt;
        this.tiltZ += this.tiltingZ * dt;
        const size = Math.hypot(this.tiltX, this.tiltZ);
        if (size > MOST_SWING) {
            this.tiltX *= MOST_SWING / size;
            this.tiltZ *= MOST_SWING / size;
            this.tiltingX *= 0.4;
            this.tiltingZ *= 0.4;
        }
    }
    /** The cloth above him, where he is shown in this frame. */
    private show(time: number, scale: number, gust: number): void {
        const { ctx, drawn, unit, age, phase } = this;
        if (this.canopy && !this.canopy.isThere) {
            this.canopy = undefined;
        }
        const canopy = (this.canopy ??= ctx.models.isShown && ctx.models.find(unit) ? Canopy.open(ctx, unit.owner?.color?.asHex?.(), scale) : undefined);
        const picture = drawn.getParachute?.();
        if (picture) {
            picture.visible = !canopy;
        }
        if (!canopy) {
            return;
        }
        const { figure } = canopy, { x, y, z } = drawn.getPosition(), { position: { x: besideX, z: besideZ }, quaternion } = drawn.poseObj;
        figure.isVisible = drawn.get3DObject?.().visible ?? true;
        figure.face(this.yaw + 0.25 * Math.sin(time * 0.7 + phase));
        figure.turn.premultiply(quaternion);
        figure.place.set(x + besideX, y + (drawn.rise ?? 0), z + besideZ);
        // It snaps open and swings after that, breathes on its way, and a gust pushes it in on one side.
        const open = age < OPENING ? soft(0, OPENING, age) : 1, snap = 0.16 * Math.exp(-3.2 * Math.max(0, age - OPENING * 0.7)) * Math.sin((age - OPENING * 0.7) * 11);
        const breath = 0.03 * Math.sin(time * 4.7 + phase) + (age > OPENING * 0.7 ? snap : 0), dent = Math.min(0.24, gust / 2600), wide = 0.13 + 0.87 * open + breath;
        const { angle } = figure, wind = Math.hypot(this.knownX, this.knownZ) || 1, dirX = this.knownX / wind, dirZ = this.knownZ / wind, cos = Math.cos(angle), sin = Math.sin(angle);
        canopy.shape(1.3 - 0.3 * open - breath * 0.7, wide * (1 - dent), wide * (1 + dent * 0.3), dirX * cos - dirZ * sin, dirX * sin + dirZ * cos, time, true);
    }
}
