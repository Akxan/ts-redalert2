import { VfxRandom } from "../core/VfxRandom";
/** World units that the picture of a unit may be away from its place in the match: a quarter of a tile. */
export const MOST_SLIDE = 64;
/** Seconds in which its whole weight would stop a vehicle at full speed. Real tanks need ten times as long, but these are through a crater in less than a second. */
const REACTION = 0.1;
const STEP = 1 / 90;
/** Seconds that the speed of the match and its changes are evened out over, which come in steps. */
const PACE_SECONDS = 0.06;
const GAIN_SECONDS = 0.12;
/** How a crew gets back to its place: per world unit away from it, and per unit of speed. */
const PULL = 60;
const DAMPING = 12;
/** More than this no crew asks for, in shares of the weight. */
const MOST_WISH = 0.6;
/** A start or stop needs grip as well. */
const MOST_GAIN = 0.35;
/** Slope from which a crew lets the vehicle roll, and the share of its room that it may use up until they brake. */
const DOWNHILL = -0.06;
const ROLLING = 0.25;
/** Throttle that the crew takes back in front of an edge. */
const CAUTION = 0.22;
/** Slower than this it stands, and so many seconds later the crew no longer tries to get on. */
const STANDING = 25;
const PATIENCE = 0.25;
/** Seconds before the limit at which a slide is slowed down. */
const ROOM_SECONDS = 0.09;
/** Slopes count as steep from the reciprocal of this on. */
const HILL = 2.5;
/** Share of the room and of the throttle that a careful crew does without. */
const LESS_ROOM = 0.35;
const LESS_THROTTLE = 0.6;
/** Share of the room for a slide to the side. */
const SIDE_ROOM = 0.5;
/** World units per second at most that the sides turn against each other while it swings around. */
const SWINGING = 40;
/** Pull of the engine at full speed as a share of the weight, of a car and of a heavy tank. */
const LIGHT_POWER = 0.5;
const HEAVY_POWER = 0.3;
/** In the lowest gear it pulls this many times harder. */
const LOW_GEAR = 2.5;
const BURDEN = 0.45;
/** Grip that is left as long as tracks spin or slide. */
const LOOSE = 0.3;
const SPIN_SECONDS = [0.06, 0.17] as const;
const HOLD_SECONDS = [0.08, 0.26] as const;
/** Grip of loose earth from one moment to the next: it gives way by up to this share. */
const CRUMBLING = 0.62;
/** Seconds in which tracks, throttle and lean change. */
const SPIN_UP = 0.05;
const THROTTLE_SECONDS = 0.07;
/** Brakes lock both sides alike, but a track that spins races away from the one that still holds, by this share. */
const UNEVEN = 0.6;
/** Radians that the tail swings out when only one track has grip. */
const SWING = 0.085;
const SWING_SECONDS = 0.12;
/** The ground presses a hull that goes through a hollow and slows it down: share of its speed lost per radian. */
const SCRAPE = 0.32;
/** Radians per second at which a tank at full speed has to bend its way until one feels it, and those of the strongest blow. */
const EDGE = [2, 11] as const;
const BOTTOM = [1.6, 7] as const;
const BLOW_SECONDS = 0.045;
const FAST = 700;
/** World units, and world units per second, that nobody can see. */
const UNSEEN = 0.02;
/** The ground below a unit as far as its drive is concerned. All but the first two are shares of its weight. */
export interface Bed {
    /** Rise per world unit in the direction of the nose, below 0 downhill. */
    slope: number;
    /** The same just ahead of the nose. */
    ahead: number;
    /** What the ground can hold before tracks or wheels break loose. */
    grip: number;
    /** What soft ground and water hold back. */
    drag: number;
    /** Loose earth gives way now and then, 0 to 1. */
    loose: number;
    /** How careful a crew is on it, 0 to 1: it brakes a slide earlier and gives less throttle. */
    care: number;
}
/**
 * How a unit gets on with the ground below it: it hesitates at an edge, slides down faster than it drives, falls behind
 * on the way up while its tracks spin, and catches up on level ground. All of this only exists on the screen: the match
 * knows nothing about it. No drawing in here, so that every view of the match can use it.
 */
export class Traction {
    /** Throttle, 0 to 1. A tank that cruises over dry ground needs about a sixth. */
    effort = 0;
    /**
     * 0 = tracks or wheels roll, 1 = they run twice as fast as they should.
     * Below 0 the brakes are locked and it slides on, -1 = without turning at all.
     */
    slip = 0;
    /** World units that it is ahead of its place in the match along its heading, below 0 behind it. At most `MOST_SLIDE`. */
    slide = 0;
    /** World units per second at which `slide` changes. */
    slideSpeed = 0;
    /** The same to its left, because it had not enough grip for a curve. */
    drift = 0;
    driftSpeed = 0;
    /** Radians that it stands across its heading to the left, because one track has more grip than the other. */
    yaw = 0;
    /** Speed of the left and the right track or wheels in world units per second, below 0 backwards. */
    trackL = 0;
    trackR = 0;
    /** World units per second along its heading in the match, evened out in two steps. */
    pace = 0;
    /** What is below it. */
    readonly bed: Bed = { slope: 0, ahead: 0, grip: 1, drag: 0, loose: 0, care: 0 };
    /** Strength of what happened in this frame, 0 to 1: it tipped over an edge, it hit the bottom, its tracks found hold again. */
    edge = 0;
    impact = 0;
    bite = 0;
    private rough = 0;
    /** What it takes to change that speed, as a share of its weight. */
    private gain = 0;
    /** The highest speed seen. Its engine was built for that. */
    private full = 200;
    /** Seconds since the match stopped it. */
    private still = 0;
    /** Share of the usual grip that the ground gives at the moment, and seconds until that changes. */
    private hold = 1;
    private holding = 0;
    /** Seconds until tracks that spin find hold again. */
    private spinning = 0;
    /** World units per second that the tracks run faster than the vehicle. */
    private spin = 0;
    /** Which side has less grip, -1 to 1. */
    private side = 0;
    /** Share of its way that the tracks roll along, 0 = the brakes are locked. */
    private roll = 1;
    private lean = 0;
    /** Where the crew wants to have it, see `wander`, and how fast its right side runs ahead for that. */
    private goal = 0;
    private aim = 0;
    private swinging = 0;
    /** Radians per second at which its way bends upwards. */
    private bend = 0;
    /** The present blow at its strongest, below 0 for an edge, and whether it has been counted. */
    private blow = 0;
    private isOver = false;
    private readonly power: number;
    private readonly random: VfxRandom;
    /**
     * @param heft 0.2 = a car, 1 = a heavy tank
     * @param seed Start of its own row of random numbers
     * @param widest World units that its picture may be away from its place
     */
    constructor(heft: number, seed?: number, private readonly widest: number = MOST_SLIDE) {
        this.random = new VfxRandom(seed);
        this.power = LIGHT_POWER + (HEAVY_POWER - LIGHT_POWER) * heft;
    }
    /** How hard it labours uphill, 0 to 1. */
    get strain(): number {
        return this.effort * Math.min(1, Math.max(0, this.bed.slope) * HILL);
    }
    /** How much harder its tracks throw things than those of a vehicle that rolls along, 1 to 2. */
    get violence(): number {
        const { slip, strain, bed: { slope } } = this;
        return 1 + Math.min(1, 0.7 * Math.abs(slip) + 0.55 * (slope > 0 ? strain : Math.min(1, -slope * HILL)));
    }
    /**
     * World units that tracks, wheels or feet turn while it is seen to move by `way`. Those that spin turn further, locked ones slide.
     * @param side -1 = on the left, 1 = on the right, 0 = both together
     */
    unroll(way: number, dt: number, side = 0): number {
        const spin = Math.max(0, this.spin);
        return way * this.roll + (spin * (1 + side * this.side * UNEVEN) + side * this.swinging) * dt;
    }
    /**
     * Whoever digs creeps to and fro and swings around while it stands on one place of the match.
     * @param goal World units ahead of its place, below 0 behind it
     * @param aim Radians to the left. Change both only a little from frame to frame
     * @param gauge Distance of a track from the middle
     */
    wander(goal: number, aim: number, gauge = 0, dt = 1): void {
        this.swinging = clamp(((aim - this.aim) * gauge) / dt, SWINGING);
        this.goal = goal;
        this.aim = aim;
    }
    /** It stands at its place, and nothing about it changes before the match moves it. */
    get isAtRest(): boolean {
        return this.still > PATIENCE && Math.abs(this.slide) < UNSEEN && Math.abs(this.slideSpeed) < UNSEEN && Math.abs(this.drift) < UNSEEN &&
            Math.abs(this.driftSpeed) < UNSEEN && Math.abs(this.pace) < UNSEEN && Math.abs(this.spin) < UNSEEN && Math.abs(this.yaw) < 1e-4 && this.effort < 1e-3;
    }
    /** Takes away what is left of the last movement and can no longer be seen. */
    settle(): void {
        this.effort = this.slip = this.slide = this.slideSpeed = this.drift = this.driftSpeed = this.yaw = this.trackL = this.trackR = 0;
        this.edge = this.impact = this.bite = this.rough = this.pace = this.gain = this.spin = this.spinning = this.bend = this.blow = 0;
        this.roll = 1;
    }
    private get room(): number {
        return this.widest * (1 - LESS_ROOM * this.bed.care);
    }
    private get pull(): number {
        return (PULL * MOST_SLIDE) / this.room;
    }
    reset(): void {
        this.effort = this.slip = this.slide = this.slideSpeed = this.drift = this.driftSpeed = this.yaw = this.trackL = this.trackR = 0;
        this.edge = this.impact = this.bite = this.rough = this.pace = this.gain = this.spin = this.spinning = this.holding = 0;
        this.still = this.lean = this.bend = this.blow = this.bed.slope = this.bed.ahead = 0;
        this.goal = this.aim = this.swinging = 0;
        this.hold = this.roll = 1;
    }
    /**
     * Moves on, after `bed` was brought up to date.
     * @param way World units that the match moved it along its heading in this frame
     * @param turning Radians per second to the left
     * @param gauge Distance of a track from the middle
     * @param burden Load that the engine was not built for, 0 to 1
     * @param maySlide False if nobody moves the picture
     */
    update(dt: number, way: number, turning: number, gauge: number, burden: number, maySlide: boolean): void {
        this.edge = this.impact = this.bite = 0;
        const before = this.pace;
        const share = 1 - Math.exp(-dt / PACE_SECONDS);
        this.rough += (way / dt - this.rough) * share;
        this.pace += (this.rough - this.pace) * share;
        this.full = Math.max(this.full, this.pace);
        this.still = Math.abs(this.pace) < STANDING ? this.still + dt : 0;
        this.feel(dt);
        const gain = clamp(((this.pace - before) / dt / this.full) * REACTION, MOST_GAIN);
        this.gain += (gain - this.gain) * (1 - Math.exp(-dt / GAIN_SECONDS));
        const steps = Math.ceil(dt / STEP);
        for (let i = 0; i < steps; i++) {
            if (this.still > PATIENCE) {
                this.park(dt / steps);
            }
            else {
                this.step(dt / steps, 1 - BURDEN * burden);
            }
            this.corner(dt / steps, turning);
        }
        if (!maySlide) {
            this.slide = this.slideSpeed = this.drift = this.driftSpeed = this.yaw = 0;
        }
        const speed = this.pace + this.slideSpeed;
        // Locked tracks stand still, they do not run backwards.
        const own = this.spin < 0 ? Math.max(Math.min(0, speed), speed + this.spin) : speed + this.spin;
        this.roll = this.spin < 0 && speed > STANDING ? own / speed : 1;
        const uneven = Math.max(0, this.spin) * this.side * UNEVEN;
        this.trackL = own - turning * gauge - uneven;
        this.trackR = own + turning * gauge + uneven;
        this.slip = clamp(this.spin / this.full, 1);
    }
    private feel(dt: number): void {
        const lean = Math.atan(this.bed.slope);
        const turn = lean - this.lean;
        const speed = this.pace + this.slideSpeed;
        this.lean = lean;
        this.bend += (turn / dt - this.bend) * (1 - Math.exp(-dt / BLOW_SECONDS));
        if (turn > 0) {
            this.slideSpeed -= Math.max(0, speed) * Math.min(1, turn * SCRAPE);
        }
        this.strike((this.bend * speed) / FAST);
    }
    /** Notices edges and the bottom of a crater. Each of them counts once, when it is at its strongest. */
    private strike(blow: number): void {
        const [least, most] = blow > 0 ? BOTTOM : EDGE;
        const strength = Math.abs(blow);
        if (strength < least || blow * this.blow < 0) {
            this.blow = strength < least ? 0 : blow;
            this.isOver = false;
        }
        else if (strength > Math.abs(this.blow)) {
            this.blow = blow;
        }
        else if (!this.isOver) {
            this.isOver = true;
            const force = Math.min(1, 0.1 + (0.9 * (Math.abs(this.blow) - least)) / (most - least));
            if (blow > 0) {
                this.impact = force;
            }
            else {
                this.edge = force;
            }
        }
    }
    private step(dt: number, health: number): void {
        const { random, full, gain, pull, room, bed: { slope, ahead, grip, drag, loose, care } } = this;
        const rolling = room * ROLLING;
        const weight = full / REACTION;
        const level = 1 / Math.sqrt(1 + slope * slope);
        const speed = this.pace + this.slideSpeed;
        const resistance = drag * clamp(speed / 60, 1);
        const isAtEdge = ahead < -0.3 && slope > -0.12 && this.pace > 100;
        const wish = clamp((-pull * (this.slide - this.goal) - DAMPING * this.slideSpeed) / weight, MOST_WISH) - (isAtEdge ? CAUTION : 0);
        const wanted = gain + wish + slope * level + resistance;
        const load = slope > DOWNHILL ? wanted : this.slide > rolling ? -clamp((pull * (this.slide - rolling)) / weight, MOST_WISH) : Math.max(0, wanted);
        const engine = (this.power * health * full) / Math.max(full / LOW_GEAR, Math.abs(speed));
        this.holding -= dt;
        if (this.holding <= 0) {
            this.holding = random.range(...HOLD_SECONDS);
            // Level ground gives way now and then, the wall of a crater below every track.
            this.hold = 1.1 - loose * CRUMBLING * random.range(Math.min(1, Math.max(0, slope) / 2), 1);
        }
        const hold = grip * level * this.hold;
        let force = Math.min(load, engine);
        let spin = 0;
        if (this.spinning > 0) {
            this.spinning -= dt;
            if (load > 0) {
                force = hold * LOOSE;
                spin = full * Math.min(1, 0.6 + 1.5 * Math.max(0, engine - hold));
            }
            if (this.spinning <= 0) {
                this.bite = Math.max(this.bite, Math.min(1, this.spin / full + 0.2));
                this.hold = 1.15;
                this.holding = random.range(...HOLD_SECONDS);
            }
        }
        else if (force > hold) {
            this.spinning = random.range(...SPIN_SECONDS);
            this.side = random.spread(1);
            force = hold;
        }
        else if (-force > hold * 0.7) {
            // The brakes lock.
            spin = -speed;
            force = Math.max(force, -hold);
        }
        this.slideSpeed += (force - gain - slope * level - resistance) * weight * dt;
        this.slideSpeed = Math.min((room - this.slide) / ROOM_SECONDS, Math.max((-room - this.slide) / ROOM_SECONDS, this.slideSpeed));
        this.slide += this.slideSpeed * dt;
        this.rev(dt, spin, load <= 0 ? 0 : this.spinning > 0 ? 1 - LESS_THROTTLE * care : Math.min(1, load / engine));
    }
    /** It creeps back to its place, and there the brakes hold it on any slope. */
    private park(dt: number): void {
        const weight = this.full / REACTION;
        const wish = clamp((-this.pull * (this.slide - this.goal) - DAMPING * this.slideSpeed) / weight, MOST_WISH);
        this.spinning = 0;
        this.slideSpeed += wish * weight * dt;
        this.slide += this.slideSpeed * dt;
        this.rev(dt, 0, Math.max(0, wish));
    }
    private rev(dt: number, spin: number, throttle: number): void {
        this.spin += (spin - this.spin) * (1 - Math.exp(-dt / SPIN_UP));
        this.effort += (throttle - this.effort) * (1 - Math.exp(-dt / THROTTLE_SECONDS));
        this.yaw += (this.aim + this.side * SWING * Math.max(0, this.spin / this.full) - this.yaw) * (1 - Math.exp(-dt / SWING_SECONDS));
    }
    /** What the ground cannot hold in a curve slides on to the outside. */
    private corner(dt: number, turning: number): void {
        const weight = this.full / REACTION;
        const pull = (this.pace * turning) / weight;
        const hold = this.bed.grip * this.hold * (this.spinning > 0 ? LOOSE : 1);
        const force = clamp(pull - (this.pull * this.drift + DAMPING * this.driftSpeed) / weight, hold);
        const room = this.room * SIDE_ROOM;
        this.driftSpeed += (force - pull) * weight * dt;
        this.driftSpeed = Math.min((room - this.drift) / ROOM_SECONDS, Math.max((-room - this.drift) / ROOM_SECONDS, this.driftSpeed));
        this.drift += this.driftSpeed * dt;
    }
}
function clamp(value: number, most: number): number {
    return Math.min(most, Math.max(-most, value));
}
