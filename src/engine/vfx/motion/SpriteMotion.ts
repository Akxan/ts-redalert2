import type { CanopySource } from "../drop/CanopySource";
import type { VfxContext } from "../core/VfxContext";
import type * as THREE from "three";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { PIXEL_IN_WORLD, PIXEL_RISE } from "../core/SpriteBatch";
import { viewFrame } from "../core/ViewFrame";
import { CALM, type WeatherPose } from "../core/WeatherPose";
import { HitFlash } from "./HitFlash";
import { clearPose, hasLowMarks, lowerMarks, PIXEL_DOWN, PIXEL_RIGHT, setHeight, setLean, type Motion } from "./Motion";
import type { MotionStage } from "./MotionStage";
import { Scramble } from "./Scramble";
import type { Shot } from "./Shot";
import { Sidestep } from "./Sidestep";
import { Stillness } from "./Stillness";
import { MOST_LEAN, Stoop, UPRIGHT } from "./Stoop";
import { Swing } from "./Swing";
/** Pixels a soldier is moved by the recoil of his weapon, by a hit and at most. */
const SHOT_WAY = [0.9, 2] as const;
const KNOCK_WAY = [0.9, 3.4] as const;
const MOST = 5;
/** Pixels, must be passed before the picture takes the next step. Keeps it from flickering between two. */
const STICKY = 0.65;
const DEEPEST = 26;
/** World units somebody sinks into deep mud. */
const MUD_DEPTH = 9;
/** Pixels that water hides at most: of a soldier, of one who lies down and of a machine. */
const MOST_HIDDEN = { standing: 9, lying: 3, machine: 5 };
/** Pixels a soldier swings below his parachute, which gives way to the other side by a share of it. */
const PENDULUM = 2.3;
/** Share that waves and gusts of a storm add to it. */
const STORM_PENDULUM = 0.6;
const CANOPY_SHARE = 0.45;
const PENDULUM_PACE = 2.3;
/** Pixels from his feet to the middle of the canopy. */
const CANOPY_HEIGHT = 40;
/** Lean of a man and his canopy for every pixel between them. */
const LEAN_PER_PIXEL = ((1 + CANOPY_SHARE) * PIXEL_RIGHT) / (CANOPY_HEIGHT * PIXEL_RISE);
/** Pixels his knees give way when he lands. */
const TOUCHDOWN = 1.7;
/** World units from the soles to the top of a soldier. */
const HEIGHT = 96;
/** Radians by which a body that lies along the ground can point up or down. */
const STEEPEST = 1.2;
/** Soldiers, dogs, drones, squids. In the classic view they are pictures, which move by whole pixels only. */
export class SpriteMotion implements Motion {
    /** x right, y down along the ground, z up. All in pixels. */
    private readonly jolt: Swing;
    private readonly lamp: HitFlash;
    private readonly scramble = new Scramble();
    private readonly sidestep = new Sidestep();
    private readonly phase: number;
    private readonly stoop = new Stoop();
    private readonly stillness: Stillness;
    /** Pixels it stands below the untouched ground. */
    private depth = 0;
    /** Pixels of it that are below water or mud. */
    private hidden = 0;
    private shownX = 0;
    private shownY = 0;
    private shownZ = 0;
    private falling = false;
    /** World units beside and above his place, because a hit has thrown him there. */
    private asideX = 0;
    private asideZ = 0;
    private aloft = 0;
    /**
     * @param unit Game object, only read
     * @param drawn Its entity in the scene
     */
    constructor(private readonly unit: any, private readonly drawn: any, stage: MotionStage) {
        this.jolt = new Swing(stage.rides.sprite, MOST);
        this.lamp = new HitFlash((amount) => drawn.flash(amount));
        this.phase = ((Number(unit.id) || 0) * 2.399) % (Math.PI * 2);
        this.stillness = new Stillness(unit, drawn, HEIGHT);
    }
    rests(stage: MotionStage): boolean {
        return this.stillness.holds(stage);
    }
    update(stage: MotionStage): void {
        const { unit, drawn, jolt } = this;
        if (unit.warpedOutTrait?.isActive()) {
            return;
        }
        const { x, y, z } = drawn.getPosition();
        const airborne = unit.zone === ZoneType.Air;
        const falling = unit.stance === StanceType.Paradrop;
        if (this.falling && !falling) {
            jolt.kick(0, 0, -TOUCHDOWN);
        }
        this.falling = falling;
        jolt.step();
        this.lamp.step(stage.dt);
        let right = jolt.x;
        let up = jolt.z;
        if (falling) {
            // In the 3D view the air swings him, see `Descent`, unless he hangs on real cloth.
            const { ctx } = stage, hasCloth = (ctx as VfxContext & { canopies?: CanopySource }).canopies?.isShown;
            right += viewFrame.isSolid && !hasCloth && ctx.weatherPoses.has(unit.id) ? 0 : this.swing(stage);
        }
        const isAfloat = !falling && (airborne || stage.ctx.ground.isWater(x, z, y));
        if (isAfloat) {
            up += this.bob(stage);
        }
        const isCalm = !falling && !isAfloat && jolt.resting && !this.lamp.isBusy;
        const { ground, terrain, traction, weatherPoses } = stage.ctx;
        const { scramble } = this;
        const isLong = !unit.isInfantry() || unit.stance === StanceType.Prone || unit.rules?.isHuman === false;
        scramble.update(traction.get(unit.id), unit.direction ?? 0, stage.dt, drawn.stride ?? 0, isLong);
        drawn.stepPace = scramble.pace;
        const weather = weatherPoses.get(unit.id) ?? CALM;
        const aloft = airborne || unit.onBridge;
        if (viewFrame.isSolid) {
            if (unit.isInfantry() && !aloft && !falling) {
                this.sidestep.update(terrain, x, z, stage.dt);
            }
            this.pose(stage, weather, right, up, aloft || falling, isLong ? STEEPEST : MOST_LEAN);
            this.stillness.begin(stage, isCalm && scramble.isResting && !hasLowMarks(drawn));
            return;
        }
        this.bend(weather, falling ? this.swing(stage) * LEAN_PER_PIXEL : 0, unit.isInfantry() ? scramble : UPRIGHT);
        const atX = x + scramble.x;
        const atZ = z + scramble.z;
        const relief = aloft ? 0 : Math.max(terrain.reliefAt(atX, atZ), ground.bankY(atX, atZ) - ground.mapY(atX, atZ));
        const depth = Math.min(DEEPEST, ((aloft ? 0 : MUD_DEPTH * terrain.mudAt(atX, atZ)) - relief) / PIXEL_RISE);
        if (Math.abs(depth - this.depth) > STICKY) {
            this.depth = Math.round(depth);
        }
        const { asideX, asideZ } = this;
        this.show(Math.round(right) + Math.round((asideX - asideZ) / (2 * PIXEL_RIGHT)), Math.round(jolt.y) + Math.round((asideX + asideZ) / (2 * PIXEL_DOWN)),
            Math.round(up) + Math.round(this.aloft / PIXEL_RISE) - this.depth);
        this.wade(stage, relief);
        if (falling) {
            this.moveCanopy();
        }
        this.stillness.begin(stage, isCalm && scramble.isResting && this.hidden === 0 && !hasLowMarks(drawn));
    }
    fire(shot: Shot, heading: number): void {
        if (shot.push > 0) {
            this.push(Math.sin(heading), Math.cos(heading), clamp(shot.push * 1.6, SHOT_WAY), 0);
        }
    }
    knock(x: number, z: number, force: number): void {
        const way = clamp(force * 2.4, KNOCK_WAY);
        this.push(x, z, way, force > 0.4 ? way * 0.5 : 0);
    }
    flash(heavy: boolean): void {
        this.lamp.start(heavy);
        this.stillness.end();
    }
    stand(x: number, z: number, up: number): void {
        // Whoever has been hit once says so in every frame.
        if (x === this.asideX && z === this.asideZ && up === this.aloft) {
            return;
        }
        this.stillness.end();
        this.asideX = x;
        this.asideZ = z;
        this.aloft = up;
    }
    reset(): void {
        this.stillness.end();
        this.scramble.reset();
        this.sidestep.reset();
        this.drawn.stepPace = 1;
        this.jolt.reset();
        this.stand(0, 0, 0);
        this.lamp.reset();
        this.depth = 0;
        this.hideFeet(0);
        this.hold(0, 0);
        this.bend(CALM, 0);
        this.show(0, 0, 0);
        this.moveCanopy();
    }
    leave(): THREE.Object3D | undefined {
        const { poseObj } = this.drawn;
        this.lamp.reset();
        if (viewFrame.isSolid) {
            poseObj.quaternion.identity();
            poseObj.updateMatrix();
            return poseObj;
        }
        this.hideFeet(0);
        this.bend(CALM, 0);
        this.show(0, 0, -this.depth);
        return this.shownX || this.shownY || this.shownZ ? poseObj : undefined;
    }
    private push(x: number, z: number, pixels: number, up: number): void {
        this.stillness.end();
        this.jolt.kick((x - z) * 0.707 * pixels, (x + z) * 0.707 * 0.7 * pixels, up);
    }
    /**
     * Stands a model where it really is and leans it as a whole.
     * @param right Pixels, and `up` as well
     * @param mostLean Radians
     */
    private pose({ ctx: { terrain } }: MotionStage, { leanX, leanZ, duck, wayX, wayZ }: Readonly<WeatherPose>, right: number, up: number, isAloft: boolean,
        mostLean: number): void {
        const { unit, drawn, jolt, scramble, sidestep } = this;
        const { poseObj } = drawn;
        const { position } = poseObj;
        const { x, z } = drawn.getPosition();
        position.x = right * PIXEL_RIGHT + jolt.y * PIXEL_DOWN + this.asideX + scramble.x + sidestep.x + wayX;
        position.z = jolt.y * PIXEL_DOWN - right * PIXEL_RIGHT + this.asideZ + scramble.z + sidestep.z + wayZ;
        const jump = up * PIXEL_RISE + this.aloft;
        const floats = isAloft || unit.zone === ZoneType.Water;
        const rise = floats ? jump : Math.max(0, jump) - MUD_DEPTH * terrain.mudAt(x + position.x, z + position.z);
        // Down into a hole and up on its rim, and over the humps of broken ground.
        position.y = rise + (floats ? 0 : terrain.reliefAt(x + position.x, z + position.z));
        const lean = [-mostLean, mostLean] as const;
        setLean(poseObj.quaternion, clamp(leanX + scramble.leanX, lean), clamp(leanZ + scramble.leanZ, lean));
        poseObj.updateMatrix();
        lowerMarks(drawn, -position.y);
        // The ground does not give way, his knees do.
        this.hold(rise, duck + scramble.duck + (floats ? 0 : Math.max(0, -jump) / HEIGHT));
        this.hideFeet(0);
        this.moveCanopy();
        // His picture is due again as soon as it is shown.
        this.shownX = NaN;
    }
    private hold(rise: number, duck: number): void {
        const { unit, drawn } = this;
        if (unit.isInfantry()) {
            drawn.rise = rise;
            drawn.duck = duck;
        }
    }
    /** Sinks it into mud and into the water of a crater. */
    private wade({ ctx: { terrain } }: MotionStage, relief: number): void {
        const { unit, scramble, depth } = this;
        let hidden = 0;
        if (depth > 0) {
            const { x, z } = this.drawn.getPosition();
            const surface = Math.min(0, relief + terrain.waterAt(x + scramble.x, z + scramble.z));
            const most = !unit.isInfantry() ? MOST_HIDDEN.machine : unit.stance === StanceType.Prone ? MOST_HIDDEN.lying : MOST_HIDDEN.standing;
            hidden = Math.min(most, Math.max(0, surface / PIXEL_RISE + depth));
        }
        this.hideFeet(Math.abs(hidden - this.hidden) > STICKY ? Math.round(hidden) : this.hidden);
    }
    private hideFeet(pixels: number): void {
        this.hidden = pixels;
        this.drawn.shpRenderable?.setWaterline(pixels * PIXEL_IN_WORLD);
    }
    private bob(stage: MotionStage): number {
        return stage.detailed ? Math.sin(stage.time * 1.9 + this.phase) * (0.6 + 0.8 * stage.swell) : 0;
    }
    private swing(stage: MotionStage): number {
        return stage.detailed
            ? Math.sin(stage.time * PENDULUM_PACE + this.phase) * PENDULUM * (1 + stage.swell * STORM_PENDULUM) : 0;
    }
    /** It hangs above his hands: both lean as one, around his feet. */
    private moveCanopy(): void {
        const canopy = this.drawn.getParachute?.();
        if (!canopy) {
            return;
        }
        const { position } = canopy;
        if (viewFrame.isSolid) {
            const { x, z } = this.drawn.poseObj.position;
            position.x = x;
            position.z = z;
            canopy.updateMatrix();
            return;
        }
        const right = this.shownX * PIXEL_RIGHT;
        position.x = right;
        position.z = -right;
        this.stoop.apply(canopy, this.feet - position.y);
    }
    /** @param swing Radians to the left */
    private bend(weather: Readonly<WeatherPose>, swing: number, gait = UPRIGHT): void {
        if (this.stoop.follow(weather, swing, gait)) {
            // The picture is due again, wherever it is.
            this.shownX = NaN;
        }
    }
    /** Height of his feet in the pose, in world units. */
    private get feet(): number {
        return this.drawn.mainObject?.position.y ?? 0;
    }
    private show(right: number, down: number, up: number): void {
        right += this.scramble.right;
        down += this.scramble.down;
        up += this.scramble.up;
        if (right === this.shownX && down === this.shownY && up === this.shownZ) {
            return;
        }
        this.shownX = right;
        this.shownY = down;
        this.shownZ = up;
        const { poseObj } = this.drawn;
        if (right === 0 && down === 0 && up === 0 && this.stoop.isUpright) {
            lowerMarks(this.drawn, 0);
            clearPose(poseObj);
            return;
        }
        lowerMarks(this.drawn, -up * PIXEL_RISE);
        // The 3D view may have leant it a moment ago.
        poseObj.quaternion.identity();
        poseObj.position.set(right * PIXEL_RIGHT + down * PIXEL_DOWN, 0, -right * PIXEL_RIGHT + down * PIXEL_DOWN);
        setHeight(poseObj.position, up * PIXEL_RISE, 0);
        poseObj.updateMatrix();
        this.stoop.apply(poseObj, this.feet);
    }
}
function clamp(value: number, [low, high]: readonly [number, number]): number {
    return Math.min(high, Math.max(low, value));
}
