import type { Figure } from "@/engine/view3d/model/Figure";
import type { VfxRandom } from "../../core/VfxRandom";
import { FRAME } from "../../gore/doll/Skeleton";
import { multiply, rotate, rotateBack, setAxisAngle } from "../../gore/doll/turns";
import { getLimbs, slerp, type Limb, type Limbs } from "../../hits/people/Limbs";
import { Steps } from "../../hits/people/Steps";
import type { Traits } from "../people/Traits";
import { copyTurn } from "./copyTurn";
import { Ease } from "./Ease";
import { FAINT_GLOW, type Duty, type Feeling, type LivingBody } from "./Feeling";
import { Garments } from "./Garments";
import { Arms, Nerves } from "./Nerves";
import { Shove } from "./Shove";
/** Radians he leans against a wind he expects, and is thrown over by the part that surprises him. */
const LEAN = 0.4;
const THROW = 0.72;
const MOST_LEAN = 0.6;
/** Radians that he leans back from a fire. */
const RECOIL = 0.17;
/** Stiffness and damping of his legs, per second, and how nobody stands still in a storm. */
const STIFFNESS = 78;
const DAMPING = 10.5;
const WOBBLE = 0.035;
/** Share of the lean that comes from his ankles, the rest from his back. */
const ANKLES = 0.55;
/** Units of the model of a soldier: how far he sits down, and how far his feet are apart along the wind and across it. */
const SQUAT = 25;
const SQUAT_BACK = 5;
const STRIDE = 15;
const WIDER = 5;
const SEAT = 38;
const SEAT_BACK = 21;
/** Most radians that a head is turned without the shoulders. */
const MOST_NECK = 1.15;
/** Seconds in which he throws himself down, and gets up again. */
const FALLING = 0.42;
const RISING = 0.85;
/** Seconds in which his feet let go of the movement of the match, or go back to it. */
const GRIP = 0.14;
enum Low { None, Falling, Lying, Rising }
/** Places on the head and in front of the breast that hands go to, for the right hand: ahead, up, right. */
const HAT = [7, 17, 10.5] as const;
const BROW = [16.5, 10, -3] as const;
const CROWN = [-3, 21, 5] as const;
const EYES = [13.5, 6, 3] as const;
const LAP = [11, -17, 7] as const;
/** Where the elbow points then. */
const HAT_ELBOW = [0.45, -0.1, 1] as const;
const BROW_ELBOW = [0.7, -0.45, 0.9] as const;
const CROWN_ELBOW = [1, 0.15, 0.5] as const;
const EYES_ELBOW = [0.5, -0.8, 0.6] as const;
const LAP_ELBOW = [-0.6, -0.1, 0.8] as const;
type Spot = readonly [number, number, number];
/**
 * What moving air does to the body of one person who is shown as a model. He leans on the air, ducks, holds his hat, turns away,
 * staggers a step and comes back, throws himself down and gets up. It works on top of whatever the match has him do, and his feet
 * stay on the ground meanwhile. Asleep as long as nothing blows.
 */
export class AirBody implements LivingBody {
    readonly nerves: Nerves;
    /** Nothing of it is left. */
    isAsleep = true;
    private readonly shove: Shove;
    private readonly garments: Garments;
    private limbs!: Limbs;
    /** Pressure that he is used to, and how far he leans: radians in which his head is further that way. */
    private expectedX = 0;
    private expectedZ = 0;
    private leanX = 0;
    private leanZ = 0;
    private tiltX = 0;
    private tiltZ = 0;
    private readonly crouch = new Ease(0.4);
    private readonly bow = new Ease(0.4);
    private readonly nod = new Ease(0.35);
    private readonly away = new Ease(0.45);
    private readonly turn = new Ease(0.6);
    private readonly brace = new Ease(0.5);
    private readonly sit = new Ease(0.45);
    private readonly gazeTurn = new Ease(0.45);
    private readonly gazeLift = new Ease(0.45);
    private readonly held: readonly [Ease, Ease] = [new Ease(0.3), new Ease(0.3)];
    /** What each hand goes to, and goes away from. */
    private readonly goals: [Arms, Arms] = [Arms.None, Arms.None];
    private low = Low.None;
    private lowTime = 0;
    private lying = 0;
    private readonly steps = new Steps();
    private readonly goal = new Float32Array(4);
    private grip = 0;
    private standing = 0;
    private isPlanted = false;
    private lead: 1 | -1;
    private time = 0;
    private dt = 0;
    /** Where the wind goes and how he sees that: 1 ahead = into his back. */
    private windX = 1;
    private windZ = 0;
    private pressure = 0;
    private trembling = 0;
    private angle = 0;
    /** The movement of the match before anything of this. */
    private own?: Float32Array;
    private readonly ownShift = new Float32Array(3);
    private bent?: Figure;
    private hasSkirt = false;
    /** @param drawn The entity of the match, whose pose says how far he is moved aside */
    constructor(private readonly drawn: any, random: VfxRandom, private readonly traits: Traits) {
        this.nerves = new Nerves(random, traits);
        this.shove = new Shove(random);
        this.garments = new Garments(traits.phase);
        this.lead = random.chance(0.6) ? 1 : -1;
    }
    /** World units that the air has pushed him from his place. */
    get wayX(): number {
        return this.shove.x;
    }
    get wayZ(): number {
        return this.shove.z;
    }
    /** Does he lie on the ground? */
    get isLying(): boolean {
        return this.low !== Low.None;
    }
    /** @param angle Radians to which the match lets him look, see `Figure.face` */
    update(dt: number, feeling: Readonly<Feeling>, duty: Readonly<Duty>, angle: number): void {
        this.release();
        const { nerves, traits } = this, { x, z, pressure, shock, glow } = feeling;
        if (this.isAsleep && pressure < 0.05 && !shock && !feeling.blades && !feeling.whirl && !feeling.roar && glow < FAINT_GLOW && feeling.hail < 0.05 && nerves.gazing <= 0) {
            return;
        }
        this.isAsleep = false;
        this.time += dt;
        this.dt += dt;
        this.angle = angle;
        this.hasSkirt = duty.hasSkirt;
        const isFixed = duty.isTaken || !(duty.isFree || duty.isMoving || duty.isShooting), hold = isFixed ? 0.12 : duty.isShooting ? 0.6 : 1;
        // What he is used to, and what comes as a surprise.
        const toX = x * pressure, toZ = z * pressure, habit = 1 - Math.exp(-dt / traits.habit);
        this.expectedX += (toX - this.expectedX) * habit;
        this.expectedZ += (toZ - this.expectedZ) * habit;
        const surpriseX = toX - this.expectedX, surpriseZ = toZ - this.expectedZ, shove = surpriseX * x + surpriseZ * z;
        nerves.step(dt, feeling, duty, angle, shove);
        this.windX = x;
        this.windZ = z;
        this.pressure += (pressure - this.pressure) * (1 - Math.exp(-dt * 6));
        const give = traits.give * hold * (this.low === Low.None ? 1 : 0.1), wobble = WOBBLE * pressure, { phase } = traits;
        const swayX = (Math.sin(this.time * 5.3 + phase * 40) + Math.sin(this.time * 8.9 + phase * 70)) * wobble;
        const swayZ = (Math.sin(this.time * 6.1 + phase * 55) + Math.sin(this.time * 9.7 + phase * 25)) * wobble;
        const recoil = glow > FAINT_GLOW ? RECOIL * glow : 0;
        this.lean(dt, (surpriseX * THROW - this.expectedX * LEAN + swayX + feeling.glowX * recoil) * give,
            (surpriseZ * THROW - this.expectedZ * LEAN + swayZ + feeling.glowZ * recoil) * give);
        this.shove.step(dt, isFixed || this.low !== Low.None ? 0 : traits.give, shove, x, z, pressure, shock, nerves.crouch > 0.5 || nerves.isDown || nerves.isSitting, duty.isMoving);
        this.ease(dt, isFixed, duty);
        this.garments.update(dt, x, z, pressure);
        this.trembling += ((feeling.whirl > 0.2 ? feeling.whirl : Math.max(0, pressure - 0.6)) - this.trembling) * (1 - Math.exp(-dt * 4));
        const wantsRest = pressure < 0.05 && glow < FAINT_GLOW && nerves.isCalm && this.shove.isAtRest && this.garments.isAtRest;
        const isUpright = !isFixed && !duty.isProne && this.low === Low.None;
        const isStanding = isUpright && !duty.isMoving;
        this.standing = Math.min(1, Math.max(0, this.standing + (isStanding ? dt : -dt) / GRIP));
        if (!isStanding && this.standing <= 0) {
            this.isPlanted = false;
        }
        const canSleep = wantsRest && this.areEasesAtRest() && Math.abs(this.leanX) + Math.abs(this.leanZ) < 2e-3 && Math.abs(this.expectedX) + Math.abs(this.expectedZ) < 0.03 &&
            (this.steps.isAtRest || !this.isPlanted);
        this.grip = Math.min(1, Math.max(0, this.grip + (canSleep || !isUpright ? -dt : dt) / GRIP));
        if (canSleep && this.grip <= 0) {
            this.fallAsleep();
        }
    }
    /** Bends the body that the match has just posed. Its matrices are not computed yet. */
    bend(figure: Figure): void {
        if (this.isAsleep) {
            return;
        }
        const limbs = this.limbs = getLimbs(figure.model), { bearing } = figure.pose, { turns, shift } = bearing, { size, chest, head } = limbs;
        if (!limbs.isHuman || chest < 0 || head < 0 || limbs.legs.length < 2 || limbs.arms.length < 2) {
            return;
        }
        this.own ??= new Float32Array(turns.length);
        if (this.own.length !== turns.length) {
            this.own = new Float32Array(turns.length);
        }
        this.own.set(turns);
        this.ownShift.set(shift);
        this.bent = figure;
        const dt = this.dt;
        this.dt = 0;
        limbs.measure(turns, shift);
        this.readFeet();
        const lying = this.lieDown(figure), free = 1 - lying, { scale } = figure, angle = figure.angle, cos = Math.cos(angle), sin = Math.sin(angle);
        const yaw = this.turn.value, sit = this.sit.value, crouch = this.crouch.value * free * (1 - sit), shake = this.trembling * 0.05;
        // The lean as his body sees it: forward and to the right.
        const leanAhead = (this.leanX * cos - this.leanZ * sin) * free, leanRight = (this.leanX * sin + this.leanZ * cos) * free;
        const lean = Math.hypot(leanAhead, leanRight), faceX = Math.cos(yaw), faceZ = -Math.sin(yaw);
        // Hips: the whole body turns, tips over its ankles, and goes down on its knees.
        if (yaw) {
            this.twist(turns, 0, 0, 1, 0, yaw);
            const px = limbs.skeleton.pivots[0] + shift[0], pz = limbs.skeleton.pivots[2] + shift[2];
            shift[0] += px * faceX + pz * -faceZ - px;
            shift[2] += px * faceZ + pz * faceX - pz;
        }
        const tip = lean * ANKLES, seated = Math.sin(Math.min(1, sit) * Math.PI * 0.5);
        if (lean > 1e-4) {
            this.twist(turns, 0, leanRight / lean, 0, -leanAhead / lean, tip);
            const over = limbs.waist * Math.sin(tip) / lean;
            shift[0] += leanAhead * over;
            shift[2] += leanRight * over;
        }
        const back = (crouch * SQUAT_BACK + seated * SEAT_BACK) * size;
        shift[0] -= faceX * back;
        shift[2] -= faceZ * back;
        shift[1] -= (crouch * SQUAT + seated * SEAT) * size + limbs.waist * (1 - Math.cos(tip));
        // Back: the rest of the lean, and as far as he bends forward.
        const bow = this.bow.value * free * (1 - 0.6 * sit) - sit * (this.nerves.isSitting ? 0.42 : -0.25) + shake * Math.sin(this.time * 31 + 1);
        rotateBack(turns, 0, leanRight, 0, -leanAhead, axis, 0);
        const rest = lean * (1 - ANKLES);
        if (rest > 1e-4) {
            setAxisAngle(added, 0, axis[0] / lean, axis[1] / lean, axis[2] / lean, rest);
            multiply(added, 0, turns, chest * 4, turns, chest * 4);
        }
        setAxisAngle(added, 0, 0, 0, -1, bow);
        multiply(added, 0, turns, chest * 4, turns, chest * 4);
        this.turnHead(turns, bow + leanAhead * 0.8, yaw, free, lying);
        limbs.measure(turns, shift);
        if (this.grip > 0) {
            this.plant(turns, yaw, dt, scale, cos, sin);
        }
        this.moveArms(turns, faceX, faceZ, lying, sit);
        this.garments.bend(figure, limbs, turns, cos, sin, dt);
    }
    drape(figure: Figure): void {
        if (!this.isAsleep) {
            const [left, right] = this.held, { goals } = this;
            this.garments.drape(figure, Math.max(goals[0] === Arms.Skirt ? left.value : 0, goals[1] === Arms.Skirt ? right.value : 0));
        }
    }
    look(x: number, z: number, up: number, seconds: number): void {
        this.nerves.look(x, z, up, seconds);
    }
    /** Gives back the movement of the match: the next one flows out of it, and would have all of this twice. */
    release(): void {
        const { bent, own } = this;
        this.bent = undefined;
        if (bent && own) {
            const { turns, shift } = bent.pose.bearing;
            if (turns.length === own.length) {
                turns.set(own);
                shift.set(this.ownShift);
            }
        }
    }
    private fallAsleep(): void {
        this.isAsleep = true;
        this.isPlanted = false;
        this.steps.leave();
        this.garments.fallAsleep();
        this.expectedX = this.expectedZ = this.leanX = this.leanZ = this.tiltX = this.tiltZ = this.pressure = this.trembling = this.standing = this.dt = 0;
    }
    private lean(dt: number, goalX: number, goalZ: number): void {
        // In small steps, or a slow picture would shake him.
        for (let left = dt; left > 1e-6; left -= 0.02) {
            const step = Math.min(0.02, left);
            this.tiltX += ((goalX - this.leanX) * STIFFNESS - this.tiltX * DAMPING) * step;
            this.tiltZ += ((goalZ - this.leanZ) * STIFFNESS - this.tiltZ * DAMPING) * step;
            this.leanX += this.tiltX * step;
            this.leanZ += this.tiltZ * step;
        }
        const lean = Math.hypot(this.leanX, this.leanZ);
        if (lean > MOST_LEAN) {
            const share = MOST_LEAN / lean;
            this.leanX *= share;
            this.leanZ *= share;
            this.tiltX *= 0.5;
            this.tiltZ *= 0.5;
        }
    }
    private ease(dt: number, isFixed: boolean, duty: Readonly<Duty>): void {
        const { nerves, held, goals } = this, { haste } = nerves, share = isFixed ? 0 : 1;
        this.crouch.step(nerves.crouch * share * (duty.isShooting ? 0.4 : 1), dt, haste);
        this.bow.step(nerves.bow * share * (duty.isShooting ? 0.3 : 1), dt, haste);
        this.nod.step(nerves.nod * (duty.isShooting ? 0.2 : 1), dt, haste * 0.8);
        this.away.step(nerves.away * (duty.isShooting ? 0.2 : 1), dt, haste);
        this.turn.step(nerves.turn * share, dt, 0.55);
        this.brace.step(nerves.brace * share, dt, haste);
        this.sit.step(nerves.isSitting && !isFixed ? 1 : 0, dt, nerves.isSitting ? 0.3 : 0.7);
        this.gaze(dt, duty);
        const { arms, hand } = nerves, canUse = !duty.isShooting && !duty.isTaken, holder = this.findHolder(), first = holder ? -holder : hand;
        // Two hands cover a head and hold a skirt, if there is no weapon in one of them.
        const isPair = !holder && (arms === Arms.Cover || arms === Arms.Skirt);
        for (let i = 0; i < 2; i++) {
            const side = i ? 1 : -1, wanted = canUse && arms !== Arms.None && (isPair || side === first) ? arms : Arms.None, ease = held[i];
            // A hand first comes back a part of the way before it goes somewhere else.
            const isBusy = goals[i] !== Arms.None && goals[i] !== wanted;
            ease.step(wanted !== Arms.None && !isBusy ? 1 : 0, dt, isBusy ? 0.18 : wanted === Arms.None ? 0.42 : Math.max(0.17, haste * 0.75));
            if (goals[i] !== wanted && ease.value < (wanted === Arms.None ? 0.004 : 0.35)) {
                goals[i] = wanted;
            }
        }
        this.fallOrRise(dt, isFixed);
    }
    /** Side of the hand that holds the weapon, 0 if there is none. */
    private findHolder(): 1 | -1 | 0 {
        const { limbs } = this;
        if (!limbs || limbs.weapon < 0) {
            return 0;
        }
        const holder = limbs.parents[limbs.weapon], [left, right] = limbs.arms;
        return holder === right?.lower || holder === right?.end ? 1 : holder === left?.lower || holder === left?.end ? -1 : 0;
    }
    private gaze(dt: number, duty: Readonly<Duty>): void {
        const { nerves, angle } = this;
        let turn = 0, lift = 0;
        if (nerves.gazing > 0 && !duty.isShooting && !duty.isTaken && nerves.crouch < 0.6) {
            const { gazeX: x, gazeZ: z, gazeUp } = nerves, cos = Math.cos(angle), sin = Math.sin(angle);
            turn = Math.max(-1.35, Math.min(1.35, Math.atan2(-(x * sin + z * cos), x * cos - z * sin)));
            lift = Math.max(-0.2, Math.min(0.75, Math.atan2(gazeUp, Math.hypot(x, z) || 1)));
        }
        this.gazeTurn.step(turn, dt);
        this.gazeLift.step(lift, dt);
    }
    private fallOrRise(dt: number, isFixed: boolean): void {
        this.lowTime += dt;
        const { isDown } = this.nerves;
        if (isFixed && this.low !== Low.None) {
            this.low = Low.Rising;
            this.lowTime = Math.max(this.lowTime, RISING * 0.8);
        }
        switch (this.low) {
            case Low.None:
                if (isDown && !isFixed) {
                    this.low = Low.Falling;
                    this.lowTime = 0;
                }
                break;
            case Low.Falling:
                if (this.lowTime > FALLING) {
                    this.low = isDown ? Low.Lying : Low.Rising;
                    this.lowTime = 0;
                }
                break;
            case Low.Lying:
                if (!isDown) {
                    this.low = Low.Rising;
                    this.lowTime = 0;
                }
                break;
            case Low.Rising:
                if (isDown && !isFixed && this.lowTime < RISING * 0.4) {
                    // Down again before he is up.
                    this.low = Low.Falling;
                    this.lowTime = FALLING * (1 - this.lowTime / (RISING * 0.4));
                }
                else if (this.lowTime > RISING) {
                    this.low = Low.None;
                    this.isPlanted = false;
                }
        }
    }
    /** Throws him on the ground with the movements that his model has for that. @returns 0 to 1, how much of him they have */
    private lieDown(figure: Figure): number {
        const { low, lowTime, crouch } = this, { model, pose } = figure;
        const goal = low === Low.None ? 0 : low === Low.Rising ? Math.min(1, (1 - lowTime / RISING) * 3.2) : 1;
        this.lying = low === Low.Falling ? Math.min(1, lowTime / (FALLING * 0.4)) : goal;
        if (this.lying <= 0) {
            return 0;
        }
        const clip = model.clip(low === Low.Falling ? "Down" : low === Low.Rising ? "Up" : "Prone");
        if (!clip) {
            return 0;
        }
        const last = clip.frames.length - 1, begin = low === Low.Falling ? Math.min(0.4, crouch.value * 0.45) : 0;
        const share = low === Low.Falling ? begin + (1 - begin) * Math.min(1, lowTime / FALLING) ** 1.25 : low === Low.Rising ? soft(Math.min(1, lowTime / RISING)) : (lowTime / clip.seconds) % 1;
        const place = clip.loop ? share * clip.frames.length : share * last, first = Math.floor(place) % clip.frames.length;
        const next = clip.loop ? (first + 1) % clip.frames.length : Math.min(last, first + 1), weight = soft(this.lying);
        pose.mix(clip.frames[first], weight);
        if (place > Math.floor(place)) {
            pose.mix(clip.frames[next], weight * (place - Math.floor(place)));
        }
        return weight;
    }
    /** The head turns away or to what he looks at, and stays more upright than the back. */
    private turnHead(turns: Float32Array, forward: number, yaw: number, free: number, lying: number): void {
        const { limbs: { head, chest } } = this, gazing = Math.min(1, Math.abs(this.gazeTurn.value) + Math.abs(this.gazeLift.value) > 0.02 ? 1 : 0);
        const away = (this.away.value * free * (1 - gazing) + (this.gazeTurn.value - yaw) * gazing), most = Math.max(-MOST_NECK, Math.min(MOST_NECK, away));
        // The shoulders follow.
        setAxisAngle(added, 0, 0, 1, 0, most * 0.28);
        multiply(added, 0, turns, chest * 4, turns, chest * 4);
        const pitch = this.nod.value * 0.62 * (0.35 + 0.65 * free) - forward * 0.5 * free - this.gazeLift.value * free + lying * this.nod.value * 0.2;
        setAxisAngle(added, 0, 0, 1, 0, most * 0.72);
        setAxisAngle(more, 0, 0, 0, -1, pitch);
        multiply(added, 0, more, 0, added, 0);
        multiply(added, 0, turns, head * 4, turns, head * 4);
    }
    /** Where the movement of the match has the feet, and how they stand there. */
    private readFeet(): void {
        const { limbs, limbs: { legs, frames } } = this;
        for (let i = 0; i < 2; i++) {
            limbs.findEnd(legs[i], ankles, i * 3);
            const from = (legs[i].end >= 0 ? legs[i].end : legs[i].lower) * FRAME + 3;
            for (let n = 0; n < 4; n++) {
                soles[i * 4 + n] = frames[from + n];
            }
        }
    }
    /** Bends the legs so that the feet stay where they are, whatever the body does above them. */
    private plant(turns: Float32Array, yaw: number, dt: number, size: number, cos: number, sin: number): void {
        const { limbs, limbs: { legs }, steps, goal, standing, drawn } = this, { x: asideX, z: asideZ } = drawn.poseObj.position;
        if (standing > 0) {
            this.findStance(yaw, size, cos, sin);
            if (!this.isPlanted) {
                // He stands where the last step has ended.
                this.isPlanted = true;
                steps.leave();
                for (let i = 0; i < 2; i++) {
                    const x = ankles[i * 3], z = ankles[i * 3 + 2];
                    here[i * 2] = asideX + (x * cos + z * sin) * size;
                    here[i * 2 + 1] = asideZ + (z * cos - x * sin) * size;
                }
                steps.update(here, 0, 0, 0, 0);
            }
            for (let i = 0; i < 4; i += 2) {
                goal[i] += asideX;
                goal[i + 1] += asideZ;
            }
            steps.update(goal, yaw, this.shove.speedX, this.shove.speedZ, dt);
        }
        const stand = soft(standing), hold = soft(this.grip);
        for (let i = 0; i < 2; i++) {
            const leg = legs[i], foot = steps.feet[i];
            let x = ankles[i * 3], y = ankles[i * 3 + 1], z = ankles[i * 3 + 2];
            if (stand > 0) {
                const wx = (foot.x - asideX) / size, wz = (foot.z - asideZ) / size;
                x += (wx * cos - wz * sin - x) * stand;
                z += (wx * sin + wz * cos - z) * stand;
                y += (limbs.ankle + foot.lift / size - y) * stand;
            }
            const toes = foot.heading - 0.14 * leg.side * this.brace.value;
            copyTurn(turns, leg.upper * 4, old, 0);
            copyTurn(turns, leg.lower * 4, old, 4);
            // The knee points where the foot does, and a little outwards.
            limbs.reach(leg, x, y, z, Math.cos(yaw), 0.05, -Math.sin(yaw) + (this.hasSkirt ? -0.05 : 0.16 + 0.2 * this.crouch.value) * leg.side, turns);
            if (hold < 1) {
                slerp(old, 0, turns, leg.upper * 4, hold, turns, leg.upper * 4);
                slerp(old, 4, turns, leg.lower * 4, hold, turns, leg.lower * 4);
            }
            limbs.hold(leg, soles, i * 4, hold, turns);
            if (stand > 0) {
                limbs.plant(leg, toes, foot.lift > 0 ? -0.02 * foot.lift : 0, stand * hold, turns);
            }
        }
    }
    /** Where the feet belong when he stands in this wind: apart along the wind, so that it cannot tip him over. In world units from his place. */
    private findStance(yaw: number, size: number, cos: number, sin: number): void {
        const { limbs: { stance, size: tall }, goal, brace, windX, windZ, traits } = this, much = brace.value * (0.8 + 0.4 * traits.phase);
        // Of the way that he looks.
        const faceCos = Math.cos(yaw), faceSin = Math.sin(yaw);
        const ahead = windX * cos - windZ * sin, right = windX * sin + windZ * cos;
        const along = ahead * faceCos - right * faceSin, across = ahead * faceSin + right * faceCos;
        if (Math.abs(along) > 0.8 && much < 0.1) {
            this.lead = traits.phase > 0.4 ? 1 : -1;
        }
        const sit = this.sit.value;
        for (let i = 0; i < 2; i++) {
            const side = i ? 1 : -1, front = side === this.lead ? 1 : -1;
            const x = stance[i * 3] + (front * STRIDE * 0.55 * much * (0.45 + 0.55 * Math.abs(along)) + 6 * sit) * tall;
            const z = stance[i * 3 + 2] + side * (WIDER + 6 * Math.abs(across)) * much * tall;
            const mx = x * faceCos + z * faceSin, mz = z * faceCos - x * faceSin;
            goal[i * 2] = (mx * cos + mz * sin) * size;
            goal[i * 2 + 1] = (mz * cos - mx * sin) * size;
        }
    }
    private moveArms(turns: Float32Array, faceX: number, faceZ: number, lying: number, sit: number): void {
        const { limbs, limbs: { arms, head, hips, frames, size }, held, goals, time } = this, seated = this.nerves.isSitting ? sit : 0;
        for (let i = 0; i < 2; i++) {
            const arm = arms[i], side = arm.side, share = soft(held[i].value);
            if (share > 0) {
                const what = goals[i], isLap = what === Arms.Skirt, from = (isLap ? hips : head) * FRAME;
                const [at, elbow] = what === Arms.Hat ? [HAT, HAT_ELBOW] : what === Arms.Shield ? [BROW, BROW_ELBOW] : what === Arms.Cover ? [CROWN, CROWN_ELBOW]
                    : what === Arms.Wipe ? [EYES, EYES_ELBOW] : [LAP, LAP_ELBOW] as readonly [Spot, Spot];
                const rub = what === Arms.Wipe ? Math.sin(time * 9) * 4.5 : 0;
                rotate(frames, from + 3, at[0] * size, at[1] * size, (at[2] * side + rub) * size, spot, 0);
                rotate(frames, limbs.chest * FRAME + 3, elbow[0], elbow[1] + (lying ? 0.6 : 0), elbow[2] * side, point, 0);
                this.reach(arm, frames[from] + spot[0], frames[from + 1] + spot[1], frames[from + 2] + spot[2], share, turns);
            }
            if (seated > 0.01) {
                // Behind his back he catches himself.
                const x = frames[hips * FRAME] - faceX * 15 * size, z = frames[hips * FRAME + 2] - faceZ * 15 * size;
                point[0] = -faceX;
                point[1] = 0.3;
                point[2] = -faceZ + side * 0.5;
                this.reach(arm, x - faceZ * side * 15 * size, 3 * size, z + faceX * side * 15 * size, soft(seated), turns);
            }
        }
    }
    /** @param share 0 = as the match moves the arm, 1 = the hand is there */
    private reach(arm: Limb, x: number, y: number, z: number, share: number, turns: Float32Array): void {
        const upper = arm.upper * 4, lower = arm.lower * 4;
        copyTurn(turns, upper, old, 0);
        copyTurn(turns, lower, old, 4);
        this.limbs.reach(arm, x, y, z, point[0], point[1], point[2], turns);
        slerp(old, 0, turns, upper, share, turns, upper);
        slerp(old, 4, turns, lower, share, turns, lower);
    }
    /** Turns a part around an axis of the whole figure, in front of what it does already. Only for the hips, which hang on nothing. */
    private twist(turns: Float32Array, part: number, x: number, y: number, z: number, angle: number): void {
        setAxisAngle(added, 0, x, y, z, angle);
        multiply(added, 0, turns, part * 4, turns, part * 4);
    }
    private areEasesAtRest(): boolean {
        return this.crouch.isAtRest && this.bow.isAtRest && this.nod.isAtRest && this.away.isAtRest && this.turn.isAtRest && this.brace.isAtRest && this.sit.isAtRest &&
            this.gazeTurn.isAtRest && this.gazeLift.isAtRest && this.held[0].isAtRest && this.held[1].isAtRest && this.low === Low.None;
    }
}
const soft = (share: number) => share <= 0 ? 0 : share >= 1 ? 1 : share * share * (3 - 2 * share);
const ankles = new Float64Array(6), soles = new Float64Array(8), here = new Float32Array(4), old = new Float64Array(8);
const added = new Float64Array(4), more = new Float64Array(4), axis = new Float64Array(3), spot = new Float64Array(3), point = new Float64Array(3);
