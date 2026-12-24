import type { Figure } from "@/engine/view3d/model/Figure";
import { FRAME } from "../../gore/doll/Skeleton";
import { multiply, rotate, setAxisAngle } from "../../gore/doll/turns";
import type { GroundModel } from "../../core/GroundModel";
import type { VfxRandom } from "../../core/VfxRandom";
import type { BodySound } from "../../core/VfxSignals";
import type { BodyLayer } from "../body/movement";
import { ActPlayer, Rest, type Act } from "./Act";
import { Harm } from "./Harm";
import { Jolt, Spot } from "./Jolt";
import { getLimbs, slerp, type Limbs } from "./Limbs";
import { LostWeapon } from "./LostWeapon";
import { Mode } from "./Mode";
import { isRising, RISES } from "./risingActs";
import { Steps } from "./Steps";
import { Tumble } from "./Tumble";
/** Seconds in which a new act takes over from whatever he did, and in which the last one lets go of him. */
const ENTER = 0.075;
const LEAVE = 0.28;
/** The same for somebody who gets up from wherever a blast has thrown him, seconds in which he turns to where he looked before, and the share of his way up after which he does. */
const GATHER = 0.3;
const TURNING_BACK = 0.24;
const HALF_UP = 0.35;
/** Seconds after which he lets go of his weapon in the air. */
const SLIPPING = 0.06;
/** Seconds in which his body turns so that the act fits the blow. */
const TURNING = 0.1;
/** Seconds in which his feet let go of the ground or find it. */
const GRIP = 0.12;
/** World units per second at which he goes back to his true place, crawls there, and how it changes per second. */
const RETURN = 95;
const CATCH_UP = 190;
const CRAWL = 42;
const HURRY = 420;
/** World units that blows may bring him away from there, one after the other: whoever looks for him still finds him. */
const MOST_ASTRAY = 220;
/** Push of a blow against the whole body: rounds per second times 2 pi with which he takes it back. */
const YIELD = 7;
const GRAVITY = 420;
/** Share per second of a lost height that he gets back in the air. */
const RECOVER = 2.4;
const FULL_TURN = Math.PI * 2;
/** Share of the falls that somebody could lose his weapon in when he does, and share of the way up after which he picks it up. */
const LOSING = 0.5;
const PICKING = 0.42;
/** Height of the lower end of his trunk when he lies or sits, and the speed downwards at which he falls as hard as he can, in units of a soldier. */
const LAID = 17;
const HARD_FALL = 260;
/** Height of the lower end of his trunk when he kneels, and seconds in which he goes on down if he falls altogether. */
const KNELT = 30;
const GOING_ON = 0.11;
/** Radians to a side that somebody can look without turning his feet. */
const MOST_GAZE = 1.5;
/** How far somebody who looks for whoever has shot goes down on his knees, in units of a soldier, and radians that he bends forward. */
const CROUCH = 8;
const STOOP = 0.24;
/** Everything that one body does because of hits: single jolts, whole acts, steps, and what stays. It works on top of what the match shows. */
export class StruckBody implements BodyLayer {
    readonly limbs: Limbs;
    readonly player: ActPlayer;
    readonly jolt: Jolt;
    /** What stays of the hits. */
    readonly harm: Harm;
    readonly weapon = new LostWeapon();
    mode = Mode.Upright;
    /** World units that he is away from his place in the match. */
    x = 0;
    y = 0;
    z = 0;
    /** Radians to which he looks, like `Figure.face()`. */
    angle = 0;
    /** How he was seen last: turns, shift of the hips, and where his parts were. */
    readonly turns: Float32Array;
    readonly shift = new Float32Array(3);
    readonly frames: Float32Array;
    /** What the match wanted, for the next frame. */
    private readonly own: Float32Array;
    private readonly ownShift = new Float32Array(3);
    /** Where an act took over. */
    private readonly before: Float32Array;
    private readonly beforeShift = new Float32Array(3);
    private entering = 1;
    private enterSeconds = ENTER;
    private leaving = 0;
    /** The last moment of an act that is over. */
    private readonly last: Float32Array;
    private readonly lastShare: Float32Array;
    private readonly lastShift = new Float32Array(3);
    private lastShiftShare = 0;
    private readonly steps = new Steps();
    private grip = 1;
    /** Way of the blow of the act along the ground, and radians that he turns because of it. */
    private wayX = 0;
    private wayZ = 0;
    private bias = 0;
    private biasNow = 0;
    /** Share of the way of the act that he still may go. */
    private reach = 1;
    /** He got up turned that way, and turns back on his knees. */
    private isTurnedBack = false;
    /** He flies, falls and rolls by himself. */
    private tumble?: Tumble;
    private tumbling = 0;
    /** Where he was pushed by acts that are over, and by the blow itself. */
    private restX = 0;
    private restZ = 0;
    private backSpeed = 0;
    private fall = 0;
    private fallSpeed = 0;
    private readonly push = new Float32Array(4);
    private lastX = 0;
    private lastZ = 0;
    /** World units per second that he is seen to move. */
    speedX = 0;
    speedZ = 0;
    private isKnown = false;
    private readonly goals = new Float32Array(4);
    /** Whether the act of the moment has not yet taken his weapon from him, but will. */
    private isLosing = false;
    /** Height of the lower end of his trunk, how fast it goes down, and how hard he has fallen. */
    private height = 0;
    private sinking = 0;
    private fallen = 0;
    /** The same for his knees, and seconds until it is clear that he does not fall any further. */
    private knelt = 0;
    private kneeling = 0;
    /** What is heard of his act when its time has come. */
    private noise?: BodySound;
    private dt = 0;
    private seconds = 0;
    /** 0 to 1, how much he may stagger about. */
    private reeling = 0;
    private isLimping = false;
    /** Place in the world that he looks at, seconds that he still does, and radians by which he has turned his head to the left. */
    private gazeX = 0;
    private gazeZ = 0;
    private gazing = 0;
    private gaze = 0;
    /** Whether he does it because he could be the next one, and 0 to 1, how far he has gone down because of it. */
    private isWary = false;
    private crouch = 0;
    constructor(figure: Figure, private readonly random: VfxRandom) {
        const limbs = this.limbs = getLimbs(figure.model), { count, skeleton } = limbs;
        this.player = new ActPlayer(limbs);
        this.jolt = new Jolt(limbs);
        this.harm = new Harm(limbs, random.next());
        this.turns = new Float32Array(count * 4);
        this.own = new Float32Array(count * 4);
        this.before = new Float32Array(count * 4);
        this.last = new Float32Array(count * 4);
        this.lastShare = new Float32Array(count);
        this.frames = skeleton.createFrames();
        if (figure.isInView) {
            // He goes on from where he is.
            const { bearing } = figure.pose;
            this.turns.set(bearing.turns);
            this.shift.set(bearing.shift);
            this.isKnown = true;
        }
        limbs.measure(this.isKnown ? this.turns : bearingOf(limbs), this.shift);
        this.frames.set(limbs.frames);
    }
    get act(): Act | undefined {
        return this.player.act;
    }
    /** Nothing is left of any blow. */
    get isStill(): boolean {
        return !this.act && !this.tumble && this.leaving <= 0 && !this.weapon.isLost && this.jolt.isStill && this.steps.isAtRest && !this.x && !this.y && !this.z && !this.biasNow && !this.gazing && !this.gaze && !this.crouch && this.harm.isNone;
    }
    /** A blast has taken him off his feet, he can do nothing about it. */
    get isTumbling(): boolean {
        return !!this.tumble;
    }
    /** World units from his place in the match, without what an act does to him right now. */
    get astray(): number {
        return Math.hypot(this.restX, this.restZ);
    }
    /** World units per second at which he goes back there. */
    get pace(): number {
        return this.backSpeed;
    }
    /** How he lies or stands when the act of the moment is over. */
    get rest(): Rest {
        return this.act?.rest ?? Rest.Upright;
    }
    /**
     * @param bias Radians that he turns to the left so that the blow comes from where the act wants it
     * @param dx, dz Way of the blow in the world, along which he is pushed
     */
    start(act: Act, isMirrored: boolean, speed: number, strength = 1, dx = this.wayX, dz = this.wayZ, bias = this.bias): void {
        this.letGo();
        this.player.start(act, isMirrored, speed, strength);
        this.wayX = dx;
        this.wayZ = dz;
        this.bias = bias;
        this.reach = this.getReach(act, dx, dz);
        this.before.set(this.turns);
        this.beforeShift.set(this.shift);
        this.entering = this.isKnown ? 0 : 1;
        this.enterSeconds = ENTER;
        this.isTurnedBack = false;
        this.leaving = 0;
        this.isLosing = !!act.drops && this.limbs.weapon >= 0 && !this.weapon.isLost && (act.drops.length > 1 || this.random.chance(LOSING));
        this.noise = act.noise?.[1];
    }
    /**
     * A blast throws him through the air. Until he lies there and pulls himself together he is a heavy thing like any other.
     * @param dx, dz Way of the blast, a unit vector
     */
    hurl(figure: Figure, dx: number, dz: number, force: number, ground: GroundModel): void {
        this.letGo();
        this.player.stop();
        this.wayX = dx;
        this.wayZ = dz;
        this.leaving = 0;
        this.noise = undefined;
        this.tumble = new Tumble(this.limbs, figure, this.frames, dx, dz, force, ground, this.random);
        this.tumbling = 0;
        this.isLosing = this.limbs.weapon >= 0 && !this.weapon.isLost && !this.random.chance(LOSING / 2);
    }
    /** How hard his body has just come down on the ground, 0 to 1. It is told only once. */
    takeFall(): number {
        const { fallen } = this;
        this.fallen = 0;
        return fallen;
    }
    /** The same for a fall that has ended on his knees. */
    takeKnees(): number {
        if (this.kneeling > 0 || !this.knelt) {
            return 0;
        }
        const { knelt } = this;
        this.knelt = 0;
        return knelt;
    }
    /** What is heard of his act right now, only once. */
    takeNoise(): BodySound | undefined {
        const { noise, player: { act, time } } = this;
        if (!noise || !act?.noise || time < act.noise[0]) {
            return undefined;
        }
        this.noise = undefined;
        return noise;
    }
    /** @param px, pz, py Way of the blow, seen from his place as he stands */
    strike(spot: Spot, side: number, dx: number, dz: number, fall: number, force: number): void {
        const cos = Math.cos(this.angle), sin = Math.sin(this.angle);
        this.jolt.strike(this.frames, spot, side, dx * cos - dz * sin, fall, dx * sin + dz * cos, force);
        const { push } = this, kick = (40 + 170 * force) * Math.max(0.2, 1 - Math.hypot(push[0], push[1]) / 40);
        push[2] += dx * kick;
        push[3] += dz * kick;
    }
    /** Somebody turns his head and his shoulders to a place in the world. @param isWary He makes himself small */
    look(x: number, z: number, seconds: number, isWary = false): void {
        this.gazeX = x;
        this.gazeZ = z;
        this.gazing = seconds;
        this.isWary = isWary;
    }
    /** Time goes on. */
    update(dt: number, mode: Mode): void {
        const { player, push } = this;
        this.mode = mode;
        this.dt += dt;
        this.seconds += dt;
        this.jolt.update(dt);
        this.entering = Math.min(1, this.entering + dt / this.enterSeconds);
        this.leaving = Math.max(0, this.leaving - dt / LEAVE);
        player.step(dt);
        if (player.act && player.isOver) {
            this.finishAct();
        }
        if (this.tumble) {
            this.tumbling += dt;
            if (!this.tumble.update(dt, mode === Mode.Walking)) {
                this.gather(this.tumble);
            }
        }
        if (this.weapon.isLost && !this.tumble && this.canPick()) {
            this.weapon.take();
        }
        const isTurned = player.act && !(this.isTurnedBack && player.time > player.length * HALF_UP);
        this.biasNow += ((isTurned ? this.bias : 0) - this.biasNow) * (1 - Math.exp(-dt / (this.isTurnedBack ? TURNING_BACK : TURNING)));
        if (!player.act && Math.abs(this.biasNow) < 0.01) {
            this.biasNow = 0;
        }
        for (let i = 0; i < 2; i++) {
            push[2 + i] += (-YIELD * YIELD * push[i] - 1.7 * YIELD * push[2 + i]) * Math.min(dt, 0.05);
            push[i] += push[2 + i] * Math.min(dt, 0.05);
        }
        if (Math.hypot(push[0], push[1]) < 0.3 && Math.hypot(push[2], push[3]) < 2) {
            push.fill(0);
        }
        this.gazing = Math.max(0, this.gazing - dt);
        this.goBack(dt);
        if (this.fall > 0) {
            this.fallSpeed += GRAVITY * dt;
            this.fall = Math.max(0, this.fall - this.fallSpeed * dt);
        }
        else if (this.fall < 0) {
            // Sagged in the air or under water: he works his way up again.
            this.fall = this.fall > -0.5 ? 0 : this.fall * Math.exp(-dt * RECOVER);
        }
        const { harm } = this, reel = mode === Mode.Upright && !player.act ? 1 : 0;
        this.reeling += (reel - this.reeling) * (1 - Math.exp(-dt * 6));
        const way = player.way * this.reach;
        this.x = this.restX + push[0] + this.wayX * way + harm.x * this.reeling;
        this.z = this.restZ + push[1] + this.wayZ * way + harm.z * this.reeling;
        this.y = this.fall + player.rise;
    }
    /** When he gets up, or at the time that the act names. */
    private canPick(): boolean {
        const { act, time, length } = this.player;
        return !act || (act.drops?.[1] !== undefined ? time >= act.drops[1] : isRising(act) && time > length * PICKING);
    }
    /** From where the blows have pushed him to his place in the match. */
    private goBack(dt: number): void {
        const { mode, player: { act }, restX, restZ } = this, way = Math.hypot(restX, restZ);
        if (!way || this.tumble) {
            this.backSpeed = 0;
            return;
        }
        const wanted = act && act.rest ? 0 : mode === Mode.Lying ? CRAWL : mode === Mode.Walking ? CATCH_UP : mode === Mode.Upright ? RETURN : RETURN * 0.6;
        this.backSpeed += Math.max(-HURRY * dt, Math.min(HURRY * dt, wanted - this.backSpeed));
        // Slower for the last bit, so that nobody stops dead.
        const step = Math.min(way, Math.max(8, Math.min(this.backSpeed, way * 5)) * dt), left = way - step < 0.4 ? 0 : (way - step) / way;
        this.restX *= left;
        this.restZ *= left;
    }
    private finishAct(): void {
        const { player, random, mode } = this, { rest = Rest.Upright } = player.act!, rises = RISES[rest][mode === Mode.Lying ? 1 : 0];
        if (rises.length) {
            // Hurt people take their time, no two of them the same. Whoever lies on a side gets up from that one.
            this.start(random.pick(rises), rest === Rest.Aside ? player.isMirrored : random.chance(0.5), random.range(0.9, 1.15) - 0.25 * this.harm.weakness);
            return;
        }
        this.last.set(player.turns);
        this.lastShare.set(player.share);
        this.lastShift.set(player.shift);
        this.lastShiftShare = player.shiftShare;
        this.letGo();
        player.stop();
        this.isLosing = false;
        this.leaving = 1;
    }
    /** Lies still after his flight, and gets up from there: the way he lies says how. */
    private gather({ rest, turn, isOnLeft }: Tumble): void {
        const { random, mode } = this;
        this.tumble = undefined;
        this.start(random.pick(RISES[rest][mode === Mode.Lying ? 1 : 0]), rest === Rest.Aside ? isOnLeft : random.chance(0.5), random.range(0.85, 1.1) - 0.2 * this.harm.weakness, 1, this.wayX, this.wayZ, turn);
        this.enterSeconds = GATHER;
        this.biasNow = turn;
        this.isTurnedBack = true;
    }
    /** Nobody is driven farther and farther away by a long fire: how much of the way of an act is left to him. */
    private getReach({ way }: Act, dx: number, dz: number): number {
        let most = 0;
        for (const [, gone] of way ?? []) {
            most = Math.max(most, gone);
        }
        if (!most) {
            return 1;
        }
        const { restX, restZ } = this, along = restX * dx + restZ * dz, inside = MOST_ASTRAY * MOST_ASTRAY - restX * restX - restZ * restZ, root = along * along + inside;
        return root <= 0 ? (along < 0 ? 1 : 0) : Math.max(0, Math.min(1, (Math.sqrt(root) - along) / most));
    }
    /** What an act has moved him stays. */
    private letGo(): void {
        const { player } = this;
        if (player.act) {
            this.restX += this.wayX * player.way * this.reach;
            this.restZ += this.wayZ * player.way * this.reach;
            this.fall += player.rise;
            this.fallSpeed = 0;
            player.way = player.rise = 0;
        }
    }
    bend(figure: Figure): void {
        const { limbs, player, turns, shift, own, ownShift, leaving, jolt, mode } = this, { count, hips, frames, chest, head } = limbs, { bearing } = figure.pose, act = player.act;
        const dt = this.dt;
        this.dt = 0;
        this.angle = figure.angle;
        own.set(bearing.turns);
        ownShift.set(bearing.shift);
        turns.set(own);
        shift.set(ownShift);
        this.measureSpeed(figure.place, dt);
        if (this.tumble) {
            this.fly(figure, this.tumble, dt);
            return;
        }
        const isSteady = mode === Mode.Upright || mode === Mode.Walking || mode === Mode.Dug, isHeld = isSteady || !!act?.isStanding;
        this.grip += Math.max(-dt / GRIP, Math.min(dt / GRIP, (isHeld ? 1 : 0) - this.grip));
        const hasGrip = this.grip > 0 && limbs.legs.length > 0, { harm } = this, isHarmed = !harm.isNone;
        if (hasGrip) {
            this.findFeet(figure, dt, mode);
        }
        if (isHarmed) {
            harm.bend(turns, shift, mode);
        }
        const isAdded = !!act?.isAdded;
        for (let part = 0; part < count; part++) {
            const at = part * 4;
            if (leaving > 0 && !act && this.lastShare[part] > 0) {
                slerp(turns, at, this.last, at, this.lastShare[part] * leaving * leaving * (3 - 2 * leaving), turns, at);
            }
            if (act && player.share[part] > 0) {
                if (isAdded && (part === hips || part === chest || part === head)) {
                    slerp(STRAIGHT, 0, player.turns, at, player.share[part], added, 0);
                    multiply(added, 0, turns, at, turns, at);
                }
                else {
                    slerp(turns, at, player.turns, at, player.share[part], turns, at);
                }
            }
        }
        const shifted = act ? player.shiftShare : this.lastShiftShare * leaving, from = act ? player.shift : this.lastShift;
        for (let i = 0; i < 3; i++) {
            shift[i] = isAdded ? shift[i] + from[i] * shifted : shift[i] + (from[i] - shift[i]) * shifted;
        }
        if (act?.shakes) {
            this.shake(act.shakes);
        }
        this.turnHead(figure, dt);
        if (!jolt.isStill) {
            jolt.apply(turns, 1, mode === Mode.Lying && !isHeld);
        }
        this.turnRound(player.spin + this.biasNow);
        if (hasGrip) {
            this.plant(figure);
        }
        if (this.entering < 1) {
            const s = this.entering * this.entering * (3 - 2 * this.entering);
            for (let part = 0; part < count; part++) {
                slerp(this.before, part * 4, turns, part * 4, s, turns, part * 4);
            }
            for (let i = 0; i < 3; i++) {
                shift[i] = this.beforeShift[i] + (shift[i] - this.beforeShift[i]) * s;
            }
        }
        limbs.measure(turns, shift);
        this.watchFall(figure, dt);
        this.isKnown = true;
        this.frames.set(frames);
        if (this.isLosing && act?.drops && player.time >= act.drops[0]) {
            this.isLosing = false;
            this.weapon.drop(figure, frames, limbs, this.wayX, this.wayZ, this.random);
        }
        if (this.weapon.isLost) {
            this.weapon.show(figure, frames, limbs, turns, dt);
        }
        bearing.turns.set(turns);
        bearing.shift.set(shift);
    }
    /** Shows him as he flies and falls. */
    private fly(figure: Figure, tumble: Tumble, dt: number): void {
        const { limbs, turns, shift, weapon } = this, { frames } = limbs, { place, pose: { bearing } } = figure;
        tumble.read(figure, turns, shift);
        if (dt > 0) {
            // His place follows him, so that he is where he is when he gets up.
            const { x, z } = tumble.middle;
            this.restX += (x - place.x) / 2;
            this.restZ += (z - place.z) / 2;
        }
        limbs.measure(turns, shift);
        this.watchFall(figure, dt);
        this.isKnown = true;
        this.frames.set(frames);
        if (this.isLosing && this.tumbling > SLIPPING) {
            this.isLosing = false;
            weapon.drop(figure, frames, limbs, this.wayX, this.wayZ, this.random);
        }
        if (weapon.isLost) {
            weapon.show(figure, frames, limbs, turns, dt);
        }
        this.steps.leave();
        bearing.turns.set(turns);
        bearing.shift.set(shift);
    }
    finish(figure: Figure): void {
        const { bearing } = figure.pose;
        bearing.turns.set(this.own);
        bearing.shift.set(this.ownShift);
        if (this.weapon.isLost) {
            figure.pose.shift(this.limbs.weapon, 0, 0, 0);
        }
    }
    /** Notices when his trunk meets the ground. */
    private watchFall({ scale }: Figure, dt: number): void {
        const { limbs: { frames, hips, chest, size } } = this, height = Math.min(frames[hips * FRAME + 1], frames[chest * FRAME + 1]) / size + this.y / scale;
        if (dt > 0 && this.isKnown) {
            this.sinking = Math.max((this.height - height) / dt, this.sinking * Math.exp(-dt * 12));
            this.kneeling -= dt;
            if (height < KNELT && this.height >= KNELT) {
                this.knelt = Math.min(1, this.sinking / HARD_FALL);
                this.kneeling = GOING_ON;
            }
            if (height < LAID && this.height >= LAID) {
                this.fallen = Math.min(1, this.sinking / HARD_FALL);
                this.knelt = 0;
            }
        }
        this.height = height;
    }
    recall(figure: Figure): void {
        const { bearing } = figure.pose;
        bearing.turns.set(this.turns);
        bearing.shift.set(this.shift);
    }
    /** Where a part of him is in the world right now. @param side 1 = right, -1 = left, 0 = the middle */
    locate({ place, scale, turn: { x, y, z, w } }: Figure, at: Spot, side: number, out: { x: number; y: number; z: number }): void {
        const { limbs, frames } = this, { size } = limbs, [ahead, up, right] = SURFACE[at], from = Math.max(0, this.findPart(at, side)) * FRAME;
        rotate(frames, from + 3, ahead * size, up * size, right * size * side, spot, 0);
        whole[0] = x;
        whole[1] = y;
        whole[2] = z;
        whole[3] = w;
        rotate(whole, 0, (frames[from] + spot[0]) * scale, (frames[from + 1] + spot[1]) * scale, (frames[from + 2] + spot[2]) * scale, spot, 0);
        out.x = place.x + spot[0];
        out.y = place.y + spot[1];
        out.z = place.z + spot[2];
    }
    /** Number of the part of the model that belongs to a place on him. */
    findPart(at: Spot, side: number): number {
        const { chest, head, hips, arms, legs, isHuman } = this.limbs, i = side > 0 ? 1 : 0;
        switch (at) {
            case Spot.Head:
                return head;
            case Spot.Shoulder:
                return isHuman ? arms[i]?.upper ?? chest : legs[i]?.upper ?? chest;
            case Spot.Arm:
                return arms[i]?.lower ?? chest;
            case Spot.Hip:
                return isHuman ? hips : legs[i + 2]?.upper ?? hips;
            case Spot.Leg:
                return legs[isHuman ? i : i + 2]?.lower ?? hips;
            case Spot.Belly:
                return hips;
            default:
                return chest;
        }
    }
    /** Muscles that pull against each other, each of them at its own pace. @param angle Degrees */
    private shake([angle, speed]: readonly [number, number]): void {
        const { limbs: { count, hips }, turns, seconds, player } = this, much = angle * (Math.PI / 180) * Math.min(1, this.entering);
        for (let part = 0; part < count; part++) {
            if (part !== hips && player.share[part] > 0) {
                const round = seconds * speed * (1 + (part * 0.37) % 0.4) * FULL_TURN + part * 2.1, swing = Math.sin(round) * much * player.share[part];
                setAxisAngle(added, 0, part % 3 ? 0 : 0.6, part % 2 ? 0 : 0.6, part % 3 ? 1 : 0.5, swing);
                multiply(added, 0, turns, part * 4, turns, part * 4);
            }
        }
    }
    /** Follows what he looks at with his head, and with his shoulders where his neck is not enough. */
    private turnHead({ place }: Figure, dt: number): void {
        const { limbs: { chest, head, isHuman, size }, turns } = this, low = this.gazing > 0 && this.isWary && isHuman && !this.act && this.mode === Mode.Upright ? 1 : 0;
        this.crouch += (low - this.crouch) * (1 - Math.exp(-dt * 8));
        if (!low && this.crouch < 0.01) {
            this.crouch = 0;
        }
        if (this.crouch) {
            this.shift[1] -= CROUCH * size * this.crouch;
            setAxisAngle(added, 0, 0, 0, 1, -STOOP * this.crouch);
            multiply(added, 0, turns, chest * 4, turns, chest * 4);
            setAxisAngle(added, 0, 0, 0, 1, STOOP * 0.7 * this.crouch);
            multiply(added, 0, turns, head * 4, turns, head * 4);
        }
        let goal = 0;
        if (this.gazing > 0 && !this.act) {
            const x = this.gazeX - place.x, z = this.gazeZ - place.z, cos = Math.cos(this.angle), sin = Math.sin(this.angle);
            goal = Math.max(-MOST_GAZE, Math.min(MOST_GAZE, Math.atan2(-(x * sin + z * cos), x * cos - z * sin)));
        }
        this.gaze += (goal - this.gaze) * (1 - Math.exp(-dt * 9));
        if (!goal && Math.abs(this.gaze) < 0.01) {
            this.gaze = 0;
        }
        if (this.gaze) {
            setAxisAngle(added, 0, 0, 1, 0, this.gaze * 0.7);
            multiply(added, 0, turns, head * 4, turns, head * 4);
            setAxisAngle(added, 0, 0, 1, 0, this.gaze * 0.3);
            multiply(added, 0, turns, chest * 4, turns, chest * 4);
        }
    }
    /** Turns the whole body to the left around his place. */
    private turnRound(angle: number): void {
        if (Math.abs(angle) < 1e-4) {
            return;
        }
        const { turns, shift, limbs: { skeleton: { pivots } } } = this;
        setAxisAngle(added, 0, 0, 1, 0, angle % FULL_TURN);
        multiply(added, 0, turns, 0, turns, 0);
        rotate(added, 0, pivots[0] + shift[0], 0, pivots[2] + shift[2], spot, 0);
        shift[0] = spot[0] - pivots[0];
        shift[2] = spot[2] - pivots[2];
    }
    private measureSpeed({ x, z }: Figure["place"], dt: number): void {
        const moved = dt > 0 && this.isKnown ? 1 / dt : 0, vx = (x - this.lastX) * moved, vz = (z - this.lastZ) * moved, share = 1 - Math.exp(-dt * 14);
        this.speedX += (vx - this.speedX) * share;
        this.speedZ += (vz - this.speedZ) * share;
        this.lastX = x;
        this.lastZ = z;
    }
    /** Where the feet belong right now: where the match has them, or where they would be if he stood there. */
    private findFeet(figure: Figure, dt: number, mode: Mode): void {
        const { limbs, goals, own, ownShift } = this, { legs, stance, frames } = limbs, { place, scale } = figure;
        limbs.measure(own, ownShift);
        const isOwn = mode === Mode.Upright || mode === Mode.Walking || mode === Mode.Dug;
        for (let i = 0; i < legs.length; i++) {
            if (isOwn) {
                limbs.findEnd(legs[i], ankles, i * 3);
                const from = (legs[i].end >= 0 ? legs[i].end : legs[i].lower) * FRAME + 3;
                for (let n = 0; n < 4; n++) {
                    soles[i * 4 + n] = frames[from + n];
                }
            }
            else {
                ankles.set(stance.subarray(i * 3, i * 3 + 3), i * 3);
                soles.set(STRAIGHT, i * 4);
            }
        }
        this.isLimping = this.harm.limp(ankles, mode);
        if (!this.canStep) {
            this.steps.leave();
            return;
        }
        const angle = this.angle + this.player.spin + this.biasNow, cos = Math.cos(angle) * scale, sin = Math.sin(angle) * scale;
        for (let i = 0; i < 2; i++) {
            const x = ankles[i * 3], z = ankles[i * 3 + 2];
            goals[i * 2] = place.x + x * cos + z * sin;
            goals[i * 2 + 1] = place.z - x * sin + z * cos;
        }
        this.steps.update(goals, angle, Math.abs(this.speedX) > 600 ? 0 : this.speedX, Math.abs(this.speedZ) > 600 ? 0 : this.speedZ, dt);
    }
    /** Bends the legs so that the feet stay on the ground. */
    private plant({ place, scale, angle }: Figure): void {
        const { limbs, turns, shift, player, steps, grip } = this, { legs, hips, frames } = limbs, isStepping = this.canStep;
        if (!isStepping && !this.isLimping && this.isUnmoved()) {
            return;
        }
        limbs.measureHips(turns, shift);
        if (!limbs.isHuman) {
            // The forelegs hang on the front of the body.
            limbs.measure(turns, shift);
        }
        const cos = Math.cos(angle) / scale, sin = Math.sin(angle) / scale;
        for (let i = 0; i < legs.length; i++) {
            const leg = legs[i], share = grip * (1 - player.share[leg.upper]) * (1 - this.harm.kneel);
            if (share <= 0.001) {
                continue;
            }
            let x = ankles[i * 3], y = ankles[i * 3 + 1], z = ankles[i * 3 + 2];
            if (isStepping) {
                const foot = steps.feet[i], wx = foot.x - place.x, wz = foot.z - place.z;
                x = wx * cos - wz * sin;
                z = wx * sin + wz * cos;
                y += foot.lift / scale;
            }
            rotate(frames, hips * FRAME + 3, 1, 0.1, 0.22 * leg.side, spot, 0);
            old.set(turns.subarray(leg.upper * 4, leg.upper * 4 + 4), 0);
            old.set(turns.subarray(leg.lower * 4, leg.lower * 4 + 4), 4);
            limbs.reach(leg, x, y, z, spot[0], spot[1], limbs.isHuman ? spot[2] : 0, turns);
            if (share < 1) {
                slerp(old, 0, turns, leg.upper * 4, share, turns, leg.upper * 4);
                slerp(old, 4, turns, leg.lower * 4, share, turns, leg.lower * 4);
            }
            if (leg.end >= 0) {
                if (isStepping) {
                    const foot = steps.feet[i];
                    limbs.plant(leg, foot.heading - this.angle - 0.17 * leg.side, -foot.lift * 0.05, share, turns);
                }
                else {
                    limbs.hold(leg, soles, i * 4, share, turns);
                }
            }
        }
    }
    /** People on their two feet who do not run anyway. */
    private get canStep(): boolean {
        const { limbs: { isHuman, legs }, mode, act } = this;
        return isHuman && legs.length === 2 && (mode === Mode.Upright || (!!act?.isStanding && mode !== Mode.Walking && mode !== Mode.Dug));
    }
    /** The hips are where the match has them, and so are the legs. */
    private isUnmoved(): boolean {
        const { turns, own, shift, ownShift } = this;
        return turns[0] === own[0] && turns[1] === own[1] && turns[2] === own[2] && turns[3] === own[3] && shift[0] === ownShift[0] && shift[1] === ownShift[1] && shift[2] === ownShift[2];
    }
}
const STRAIGHT = new Float32Array([0, 0, 0, 1]);
/** From the joint of a part to the place on it that is struck: ahead, up, outwards. */
const SURFACE: Record<Spot, readonly [number, number, number]> = {
    [Spot.Head]: [4, 11, 3], [Spot.Shoulder]: [2, 0, 3], [Spot.Arm]: [1, -3, 2], [Spot.Chest]: [9, 17, 6], [Spot.Belly]: [9, 8, 4], [Spot.Hip]: [3, -2, 9],
    [Spot.Leg]: [4, 3, 1], [Spot.Back]: [-9, 17, 5],
};
const whole = new Float64Array(4);
/** Turns of somebody who stands straight, for whom nobody has seen yet. */
function bearingOf({ skeleton }: Limbs): Float32Array {
    return skeleton.createBearing().turns;
}
const added = new Float32Array(4), spot = new Float64Array(3), old = new Float32Array(8);
/** Of the body of the moment: places of up to four feet and how they are turned. */
const ankles = new Float32Array(12), soles = new Float32Array(16);
