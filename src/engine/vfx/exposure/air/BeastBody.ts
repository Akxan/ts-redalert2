import type { Figure } from "@/engine/view3d/model/Figure";
import type { VfxRandom } from "../../core/VfxRandom";
import { multiply, rotate, setAxisAngle } from "../../gore/doll/turns";
import { getLimbs, slerp, type Limbs } from "../../hits/people/Limbs";
import { Steps } from "../../hits/people/Steps";
import type { Traits } from "../people/Traits";
import { copyTurn } from "./copyTurn";
import { Ease } from "./Ease";
import { FAINT_GLOW, FLASH, LOUD, USED_TO, type Duty, type Feeling, type LivingBody } from "./Feeling";
import { Shove } from "./Shove";
/** How one kind of animal takes the wind. */
interface Nature {
    /** How easily it is pushed and tipped over, 1 = like a person. */
    readonly give: number;
    /** Share of the height of its hips that it goes down when it cowers, and when it lies on its belly. */
    readonly low: number;
    readonly belly: number;
    /** It turns its back to the wind. */
    readonly turns: boolean;
    /** Pressure from which on it lies down until the storm is over. */
    readonly lies: number;
    /** How long it is frightened, and how high it jumps then, 1 = a dog. */
    readonly shy: number;
    readonly hop: number;
    /** How far it tucks its tail in, and how low it holds its head in the wind. */
    readonly tail: number;
    readonly head: number;
}
const DOG: Nature = { give: 0.8, low: 0.42, belly: 0.62, turns: false, lies: 0.85, shy: 1, hop: 1, tail: 1, head: 0.4 };
const NATURES: Readonly<Record<string, Nature>> = {
    COW: { give: 0.22, low: 0.12, belly: 0.56, turns: true, lies: 1.15, shy: 0.7, hop: 0.9, tail: 0.4, head: 0.75 },
    // Camels lie down in a sandstorm and wait.
    CAML: { give: 0.22, low: 0.1, belly: 0.62, turns: true, lies: 0.5, shy: 0.7, hop: 0.7, tail: 0.4, head: 0.55 },
    ALL: { give: 0.06, low: 0.3, belly: 0.34, turns: false, lies: 0.3, shy: 0.8, hop: 0, tail: 0, head: 0.1 },
    POLARB: { give: 0.16, low: 0.2, belly: 0.5, turns: true, lies: 1.05, shy: 0.4, hop: 0.4, tail: 0.6, head: 0.6 },
    JOSH: { give: 0.9, low: 0.4, belly: 0.55, turns: true, lies: 0.75, shy: 1.4, hop: 1.5, tail: 0.7, head: 0.3 },
};
/** Radians a pressure of 1 tips it over, stiffness and damping of its legs per second. */
const TILT = 0.2;
const STIFFNESS = 95;
const DAMPING = 10;
/** A blast weaker than this is only heard. */
const FELT = 0.05;
/** Heat from which on it turns its back to a fire. */
const SCARED_OF_FIRE = 0.16;
/** Seconds of a start, and world units that a dog jumps then. */
const HOP_SECONDS = 0.34;
const HOP = 12;
/** Seconds of a fright. */
const FRIGHT: readonly [number, number] = [1.3, 3.8];
/** Seconds until it makes up its mind where to turn, and until it has turned. */
const MIND: readonly [number, number] = [0.7, 2.6];
const TURNING = 3.4;
const SHYING = 0.9;
/** Radians its neck goes down, and what its tail is tucked in: at the root and further out. */
const NECK = 0.95;
const TAIL = [1.15, 0.6, 0.35] as const;
/** Radians the wind lifts a tail that hangs down. */
const WAFT = 0.85;
/** Seconds in which its feet let go of the movement of the match, or go back to it. */
const GRIP = 0.16;
const FULL_TURN = Math.PI * 2;
const smooth = (from: number, to: number, value: number) => {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
};
/** What moving air does to one animal on four legs that is shown as a model. It cowers, turns its back, tucks its tail in, starts at an explosion and calms down again. */
export class BeastBody implements LivingBody {
    isAsleep = true;
    private readonly nature: Nature;
    private readonly shove: Shove;
    private readonly crouch = new Ease(0.5);
    private readonly nod = new Ease(0.5);
    private readonly tuck = new Ease(0.45);
    private readonly ears = new Ease(0.2);
    private readonly turn = new Ease(TURNING);
    private readonly lie = new Ease(1.5);
    private readonly gazeTurn = new Ease(0.4);
    private readonly gazeLift = new Ease(0.4);
    private readonly fore = new Steps();
    private readonly hind = new Steps();
    private turnTo = 0;
    private mind = 0;
    private strain = 0;
    private readonly endurance: number;
    /** Seconds that it is still frightened, since it has started, and until it has understood what happens. */
    private fright = 0;
    private hopped = 9;
    private wits = 0;
    private lastShock = 0;
    private lastGlow = 0;
    private sinceRoar = USED_TO;
    private force = 0;
    private gazing = 0;
    private gazeX = 0;
    private gazeZ = 0;
    private gazeUp = 0;
    private expectedX = 0;
    private expectedZ = 0;
    private leanX = 0;
    private leanZ = 0;
    private tiltX = 0;
    private tiltZ = 0;
    private windX = 1;
    private windZ = 0;
    private wind = 0;
    private grip = 0;
    private standing = 0;
    private isPlanted = false;
    private time = 0;
    private dt = 0;
    /** Its parts, and the numbers of those that only some have: joints of the tail, left and right ear. */
    private limbs?: Limbs;
    private readonly tails = [-1, -1, -1, -1];
    private readonly earParts = [-1, -1];
    private own?: Float32Array;
    private readonly ownShift = new Float32Array(3);
    private bent?: Figure;
    /** @param name Of its model, @param drawn its entity, whose pose says how far it is moved aside */
    constructor(name: string, private readonly drawn: any, private readonly random: VfxRandom, private readonly traits: Traits) {
        this.nature = NATURES[name] ?? DOG;
        this.shove = new Shove(random);
        this.endurance = random.range(0.6, 3);
        this.time = traits.phase * 50;
    }
    get wayX(): number {
        return this.shove.x;
    }
    get wayZ(): number {
        return this.shove.z;
    }
    look(x: number, z: number, up: number, seconds: number): void {
        this.gazeX = x;
        this.gazeZ = z;
        this.gazeUp = up;
        this.gazing = seconds;
    }
    update(dt: number, feeling: Readonly<Feeling>, duty: Readonly<Duty>, angle: number): void {
        this.release();
        const { x, z, pressure, shock, whirl } = feeling, { nature, traits } = this;
        if (this.isAsleep && pressure < 0.05 && !shock && !feeling.blades && !whirl && !feeling.roar && feeling.glow < FAINT_GLOW && this.gazing <= 0) {
            return;
        }
        this.isAsleep = false;
        this.time += dt;
        this.dt += dt;
        this.gazing -= dt;
        this.windX = x;
        this.windZ = z;
        const cos = Math.cos(angle), sin = Math.sin(angle), ahead = x * cos - z * sin, right = x * sin + z * cos;
        const isFixed = duty.isTaken || duty.isProne || duty.isShooting, isStill = !isFixed && !duty.isMoving;
        this.feelShock(dt, feeling, cos, sin, isStill);
        const wind = smooth(0.08, 0.85, pressure), near = Math.max(feeling.blades, 0.8 * feeling.down * wind, 0.55 * feeling.wash * wind), scared = this.fright > 0 ? 1 : 0;
        this.wind += (wind - this.wind) * (1 - Math.exp(-dt * 5));
        this.decide(dt, feeling, ahead, right, cos, sin, isStill);
        const front = Math.max(0, -ahead * Math.cos(this.turn.value) + right * Math.sin(this.turn.value)), haste = scared ? 0.2 : 0.5, share = isFixed ? 0 : 1;
        const isDown = isStill && this.strain > this.endurance;
        this.lie.step(isDown ? 1 : 0, dt, isDown && nature === DOG ? 0.7 : 1.6);
        this.crouch.step(Math.max(0.45 * wind, 0.8 * near, scared) * share * (duty.isMoving ? 0.5 : 1), dt, haste);
        this.nod.step(this.hopped < HOP_SECONDS ? -0.35 : Math.max((nature.head + 0.4 * front) * wind, 0.75 * near, 0.7 * scared, 0.8 * this.lie.value) * (isFixed ? 0.2 : 1), dt, haste);
        this.tuck.step(Math.max(0.5 * wind, near, scared) * nature.tail, dt, haste);
        this.ears.step(Math.max(Math.min(1, wind * 1.6), near, scared), dt);
        const isGazing = this.gazing > 0 && !scared && !isFixed;
        this.gazeTurn.step(isGazing ? Math.max(-1.3, Math.min(1.3, Math.atan2(-(this.gazeX * sin + this.gazeZ * cos), this.gazeX * cos - this.gazeZ * sin))) : 0, dt);
        this.gazeLift.step(isGazing ? Math.max(-0.2, Math.min(0.8, Math.atan2(this.gazeUp, Math.hypot(this.gazeX, this.gazeZ) || 1))) : 0, dt);
        this.turn.step(isStill ? this.turnTo : 0, dt, scared ? SHYING : isStill ? TURNING : 0.6);
        // What it is used to, and what comes as a surprise.
        const toX = x * pressure, toZ = z * pressure, habit = 1 - Math.exp(-dt / traits.habit);
        this.expectedX += (toX - this.expectedX) * habit;
        this.expectedZ += (toZ - this.expectedZ) * habit;
        const surpriseX = toX - this.expectedX, surpriseZ = toZ - this.expectedZ, give = nature.give * traits.give * (isFixed ? 0.2 : 1);
        this.lean(dt, (surpriseX * 2 - this.expectedX) * TILT * give, (surpriseZ * 2 - this.expectedZ) * TILT * give);
        this.shove.step(dt, isFixed || isDown ? 0 : give, surpriseX * x + surpriseZ * z, x, z, pressure, shock, scared > 0, duty.isMoving);
        this.standing = Math.min(1, Math.max(0, this.standing + (isStill ? dt : -dt) / GRIP));
        if (this.standing <= 0) {
            this.isPlanted = false;
        }
        const canSleep = pressure < 0.05 && feeling.glow < FAINT_GLOW && this.fright <= 0 && this.wits <= 0 && this.gazing <= 0 && this.areEasesAtRest() && this.shove.isAtRest &&
            Math.abs(this.leanX) + Math.abs(this.leanZ) < 2e-3 && Math.abs(this.expectedX) + Math.abs(this.expectedZ) < 0.03 && (!this.isPlanted || this.fore.isAtRest && this.hind.isAtRest);
        this.grip = Math.min(1, Math.max(0, this.grip + (canSleep || isFixed ? -dt : dt) / GRIP));
        if (canSleep && this.grip <= 0) {
            this.isAsleep = true;
            this.isPlanted = false;
            this.expectedX = this.expectedZ = this.leanX = this.leanZ = this.tiltX = this.tiltZ = this.wind = this.standing = this.dt = this.strain = 0;
            this.fore.leave();
            this.hind.leave();
        }
    }
    bend(figure: Figure): void {
        if (this.isAsleep) {
            return;
        }
        const limbs = getLimbs(figure.model), { turns, shift } = figure.pose.bearing, { chest: front, neck, head, legs, skeleton: { pivots } } = limbs, { nature } = this;
        if (limbs.isHuman || front < 0 || head < 0 || legs.length < 4) {
            return;
        }
        if (limbs !== this.limbs) {
            this.limbs = limbs;
            this.tails.forEach((_, i) => this.tails[i] = limbs.skeleton.find("tail" + i));
            this.earParts[0] = limbs.skeleton.find("earL");
            this.earParts[1] = limbs.skeleton.find("earR");
        }
        if (this.own?.length !== turns.length) {
            this.own = new Float32Array(turns.length);
        }
        this.own.set(turns);
        this.ownShift.set(shift);
        this.bent = figure;
        const dt = this.dt, { angle, scale } = figure, cos = Math.cos(angle), sin = Math.sin(angle), yaw = this.turn.value, lie = this.lie.value;
        this.dt = 0;
        limbs.measure(turns, shift);
        for (let i = 0; i < 4; i++) {
            limbs.findEnd(legs[i], ends, i * 3);
        }
        const leanAhead = this.leanX * cos - this.leanZ * sin, leanRight = this.leanX * sin + this.leanZ * cos, lean = Math.hypot(leanAhead, leanRight);
        if (yaw) {
            twist(turns, 0, 0, 1, 0, yaw);
            rotate(added, 0, pivots[0] + shift[0], 0, pivots[2] + shift[2], spot, 0);
            shift[0] = spot[0] - pivots[0];
            shift[2] = spot[2] - pivots[2];
        }
        if (lean > 1e-4) {
            twist(turns, 0, leanRight / lean, 0, -leanAhead / lean, lean);
            shift[0] += leanAhead * limbs.waist * 0.8;
            shift[2] += leanRight * limbs.waist * 0.8;
        }
        const hop = this.hopped < HOP_SECONDS ? Math.sin(this.hopped / HOP_SECONDS * Math.PI) * HOP * nature.hop * this.force : 0;
        shift[1] += hop / scale - limbs.waist * (nature.low * this.crouch.value * (1 - lie) + nature.belly * lie);
        // Hindquarters low, or the forelegs down first.
        const kneel = 4 * lie * (1 - lie) * 0.22 + (this.hopped < HOP_SECONDS ? -0.1 * nature.hop * this.force : 0);
        twist(turns, front * 4, 0, 0, -1, kneel);
        this.moveHead(turns, neck < 0 ? head : neck, head, neck >= 0, yaw, leanAhead);
        this.moveTail(turns, pivots, ahead2(this.windX, this.windZ, cos, sin, yaw), right2(this.windX, this.windZ, cos, sin, yaw));
        this.moveEars(turns);
        if (this.grip > 0) {
            this.plant(turns, shift, limbs, yaw, hop / scale, dt, scale, cos, sin);
        }
    }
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
    /** The front of an explosion lets it start and turn away, and so do its flash and a jet right above. */
    private feelShock(dt: number, { x, z, shock, glow, glowX, glowZ, roar, roarX, roarZ }: Readonly<Feeling>, cos: number, sin: number, isStill: boolean): void {
        this.fright = Math.max(0, this.fright - dt);
        this.hopped += dt;
        this.sinceRoar += dt;
        if (shock > FELT && shock > this.lastShock + 0.02) {
            this.startle(shock, x, z, cos, sin, isStill);
        }
        else if (glow > this.lastGlow + FLASH) {
            this.startle(0.5 * glow, glowX, glowZ, cos, sin, isStill);
        }
        else if (roar > LOUD && this.sinceRoar > USED_TO) {
            this.sinceRoar = 0;
            this.startle(0.3 * roar, -roarX, -roarZ, cos, sin, isStill);
        }
        this.lastShock = shock;
        this.lastGlow = glow;
        const { random, nature } = this;
        if (this.wits > 0) {
            this.wits -= dt;
            if (this.wits <= 0) {
                this.hopped = 0;
                this.fright = random.range(...FRIGHT) * nature.shy * this.force;
                this.mind = this.fright + random.range(...MIND);
                // Later it looks back to see what that was.
                this.gazing = this.fright + random.range(0.8, 2);
                this.gazeUp = 0;
            }
        }
    }
    /** (x, z) is the way that it wants to run, away from what has frightened it. */
    private startle(force: number, x: number, z: number, cos: number, sin: number, isStill: boolean): void {
        const { random } = this;
        if (this.wits <= 0 && (this.fright <= 0 || force > this.force + 0.1)) {
            this.wits = random.range(0.03, 0.16);
            this.force = Math.min(1, 0.35 + force);
            this.gazeX = -x;
            this.gazeZ = -z;
            this.turnTo = isStill ? this.nearest(Math.atan2(-(x * sin + z * cos), x * cos - z * sin) * random.range(0.5, 1)) : 0;
        }
    }
    /** Where to turn, and whether to lie down. */
    private decide(dt: number, { pressure, whirl, shock, wash, glow, glowX, glowZ }: Readonly<Feeling>, ahead: number, right: number, cos: number, sin: number, isStill: boolean): void {
        const { nature, random } = this, isTooMuch = isStill && (whirl > 0.3 || (pressure > nature.lies && shock <= 0 && wash < 0.4));
        this.strain = isTooMuch ? Math.min(this.endurance + 2.5, this.strain + dt) : Math.max(0, this.strain - dt * 0.5);
        this.mind -= dt;
        if (this.mind > 0) {
            return;
        }
        this.mind = random.range(...MIND);
        if (glow > SCARED_OF_FIRE) {
            this.turnTo = this.nearest(Math.atan2(-(glowX * sin + glowZ * cos), glowX * cos - glowZ * sin) * random.range(0.8, 1.05));
        }
        else if (pressure < 0.12) {
            this.turnTo = 0;
        }
        else if (this.lie.value < 0.3) {
            // Dogs only turn away from what blows right into their face.
            const behind = Math.atan2(-right, ahead);
            this.turnTo = nature.turns ? this.nearest(behind * random.range(0.82, 1.05)) : ahead < -0.4 && pressure > 0.4 ? this.nearest(behind * 0.45) : 0;
        }
    }
    /** The same direction with the shortest way from where it looks now. */
    private nearest(angle: number): number {
        const { value } = this.turn, near = angle + FULL_TURN * Math.round((value - angle) / FULL_TURN);
        return Math.abs(near) > FULL_TURN * 0.7 ? angle : near;
    }
    private lean(dt: number, goalX: number, goalZ: number): void {
        for (let left = dt; left > 1e-6; left -= 0.02) {
            const step = Math.min(0.02, left);
            this.tiltX += ((goalX - this.leanX) * STIFFNESS - this.tiltX * DAMPING) * step;
            this.tiltZ += ((goalZ - this.leanZ) * STIFFNESS - this.tiltZ * DAMPING) * step;
            this.leanX += this.tiltX * step;
            this.leanZ += this.tiltZ * step;
        }
    }
    private moveHead(turns: Float32Array, neck: number, head: number, hasNeck: boolean, yaw: number, forward: number): void {
        const nod = this.nod.value, lift = this.gazeLift.value, turn = this.gazeTurn.value && Math.max(-1.3, Math.min(1.3, this.gazeTurn.value - yaw)) * Math.min(1, Math.abs(this.gazeTurn.value) * 8);
        const shiver = Math.sin(this.time * 34) * 0.03 * Math.min(1, this.fright);
        twist(turns, neck * 4, 0, 1, 0, turn * 0.5 + shiver);
        twist(turns, neck * 4, 0, 0, -1, (hasNeck ? NECK : NECK * 0.5) * nod - lift * 0.5 - forward * 0.5);
        twist(turns, head * 4, 0, 1, 0, turn * 0.5);
        // It still looks ahead of itself.
        twist(turns, head * 4, 0, 0, -1, -0.4 * nod - lift * 0.4);
    }
    /** Tucked in between the legs, or carried away by the wind. */
    private moveTail(turns: Float32Array, pivots: Float32Array, ahead: number, right: number): void {
        const { tails } = this, tuck = this.tuck.value, waft = this.wind * WAFT * (1 - tuck * 0.7);
        for (let i = 0; i < TAIL.length && tails[i] >= 0; i++) {
            const part = tails[i], next = tails[i + 1] * 3;
            // Which way it points at rest: that of a cow hangs, that of a dog does not.
            const x = next < 0 ? -1 : pivots[next], y = next < 0 ? 0 : pivots[next + 1], long = Math.hypot(x, y) || 1, hangs = Math.max(0, -y / long);
            twist(turns, part * 4, 0, 0, 1, TAIL[i] * tuck * (1 - hangs) + 0.25 * tuck * hangs);
            if (waft > 0.01) {
                const flap = waft * (0.75 + 0.25 * Math.sin(this.time * (9 + i * 3) - i * 1.1)) * (i ? 0.5 : 1), ax = -right * hangs, ay = right * (x / long) * -1, az = ahead * hangs, size = Math.hypot(ax, ay, az);
                if (size > 0.05) {
                    twist(turns, part * 4, ax / size, ay / size, az / size, flap * Math.min(1, size));
                }
            }
        }
    }
    /** Laid back flat, whichever way they stand at rest: up like those of a dog, or aside like those of a cow. */
    private moveEars(turns: Float32Array): void {
        const flat = this.ears.value, { earParts, limbs } = this;
        for (let i = 0; i < 2 && flat; i++) {
            const ear = earParts[i], side = i ? 1 : -1;
            if (ear >= 0) {
                // From the way it stands to backwards, a little down and outwards.
                const isUp = Math.abs(limbs!.skeleton.pivots[ear * 3 + 1]) > Math.abs(limbs!.skeleton.pivots[ear * 3 + 2]) * 0.6, shake = 0.14 * this.wind * Math.sin(this.time * 23 + side);
                if (isUp) {
                    twist(turns, ear * 4, -0.32 * side, 0, 0.947, 1.3 * flat + shake);
                }
                else {
                    twist(turns, ear * 4, 0, -side, 0, 0.8 * flat + shake);
                    twist(turns, ear * 4, side, 0, 0, 0.35 * flat);
                }
            }
        }
    }
    /** Keeps its feet on the ground, whatever the body does above them. */
    private plant(turns: Float32Array, shift: Float32Array, limbs: Limbs, yaw: number, hop: number, dt: number, size: number, cos: number, sin: number): void {
        const { fore, hind, standing, shove, drawn } = this, { legs, waist } = limbs, { x: asideX, z: asideZ } = drawn.poseObj.position, lie = this.lie.value;
        const faceCos = Math.cos(yaw), faceSin = Math.sin(yaw), stand = soft(standing), hold = soft(this.grip);
        for (let i = 0; i < 4; i++) {
            // When it lies its legs are folded below it.
            const x = ends[i * 3] + (i < 2 ? -0.3 : 0.12) * waist * lie, z = ends[i * 3 + 2] * (1 + 0.35 * lie), mx = x * faceCos + z * faceSin, mz = z * faceCos - x * faceSin;
            goals[i * 2] = asideX + (mx * cos + mz * sin) * size;
            goals[i * 2 + 1] = asideZ + (mz * cos - mx * sin) * size;
        }
        if (standing > 0) {
            if (!this.isPlanted) {
                this.isPlanted = true;
                fore.leave();
                hind.leave();
            }
            fore.update(foreGoals, yaw, shove.speedX, shove.speedZ, dt);
            hind.update(hindGoals, yaw, shove.speedX, shove.speedZ, dt);
        }
        limbs.measure(turns, shift);
        for (let i = 0; i < 4; i++) {
            const leg = legs[i], foot = (i < 2 ? fore : hind).feet[i & 1], wx = (foot.x - asideX) / size, wz = (foot.z - asideZ) / size;
            let x = ends[i * 3], y = ends[i * 3 + 1], z = ends[i * 3 + 2];
            if (stand > 0) {
                x += (wx * cos - wz * sin - x) * stand;
                z += (wx * sin + wz * cos - z) * stand;
                y += (foot.lift / size + hop * 0.7 + 2 * lie) * stand;
            }
            copyTurn(turns, leg.upper * 4, old, 0);
            copyTurn(turns, leg.lower * 4, old, 4);
            limbs.reach(leg, x, y, z, faceCos, 0.1, -faceSin, turns);
            if (hold < 1) {
                slerp(old, 0, turns, leg.upper * 4, hold, turns, leg.upper * 4);
                slerp(old, 4, turns, leg.lower * 4, hold, turns, leg.lower * 4);
            }
        }
    }
    private areEasesAtRest(): boolean {
        return this.crouch.isAtRest && this.nod.isAtRest && this.tuck.isAtRest && this.ears.isAtRest && this.turn.isAtRest && this.lie.isAtRest && this.gazeTurn.isAtRest && this.gazeLift.isAtRest;
    }
}
/** Where the wind goes, seen by an animal that has turned: ahead and to its right. */
const ahead2 = (x: number, z: number, cos: number, sin: number, yaw: number) => (x * cos - z * sin) * Math.cos(yaw) - (x * sin + z * cos) * Math.sin(yaw);
const right2 = (x: number, z: number, cos: number, sin: number, yaw: number) => (x * cos - z * sin) * Math.sin(yaw) + (x * sin + z * cos) * Math.cos(yaw);
const soft = (share: number) => share <= 0 ? 0 : share >= 1 ? 1 : share * share * (3 - 2 * share);
/** Turns a part around an axis of what it hangs on. */
function twist(turns: Float32Array, at: number, x: number, y: number, z: number, angle: number): void {
    setAxisAngle(added, 0, x, y, z, angle);
    multiply(added, 0, turns, at, turns, at);
}
const added = new Float64Array(4), spot = new Float64Array(3), old = new Float64Array(8), ends = new Float64Array(12);
const goals = new Float32Array(8), foreGoals = goals.subarray(0, 4), hindGoals = goals.subarray(4, 8);
