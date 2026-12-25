import { GRAVITY, METER } from "@/engine/view3d/things/proportions";
import type { Flow } from "../../air/AirField";
import type { WeatherPose } from "../../core/WeatherPose";
import { Drive } from "../../traffic/UnitProfile";
/** World units per second of a storm of 115 km/h, and pascals with which it presses against a wall. */
const STORM = 1650;
const STORM_PRESSURE = 0.5 * 1.225 * (STORM / METER) ** 2;
/** What a hull catches of it compared with a flat wall as large as the box around it, and the height at which it does, as a share of its own. */
const CATCH = 0.72;
const MIDDLE = 0.45;
/** So much further than in life it leans: it is seen from far away. */
const SHOWN = 2.2;
/** No wind presses harder than so many storms. */
const MOST_PUSH = 5;
/** Share of the force that comes and goes with the whirls in the air, several times in a second. */
const BUFFET = 0.34;
/** The air below a rotor is nothing but whirls: force with which they pull a hull to and fro, in storms. */
const ROTOR_BUFFET = 0.42;
/** What the tornado of the game does close to its middle, compared with its speed: it stands for a much larger one. */
const WHIRL_FORCE = 3;
/** Rubber and steel on the ground. */
const GRIP = 0.7;
/** World units that something can be pushed over the ground, or a cushion drifts, and seconds in which it is back where the match has it. */
const MOST_SLIDE = 22;
const MOST_DRIFT = 38;
const RETURN_SECONDS = 1.3;
/** Radians to which it stands on the wheels of one side at most, and how hard it comes down on the other ones. */
const MOST_TIP = 0.24;
const BOUNCE = 0.22;
const THUD = 0.45;
/** World units that springs give way at most. */
const MOST_PRESS = 11;
/** How a hovercraft holds its place: radians per second, and share of a swing that is lost. */
const HOLD = 1.25;
const HOLD_DAMPING = 0.5;
/** Radians by which a storm from the side turns it. */
const DRIFT_TURN = 0.1;
/** Below this it lies still, in radians or shares of a world unit. */
const REST = 2e-4;
const LONGEST_STEP = 0.034;
/** How it stands: swings per second to the side, along and up and down, and share of a swing that is lost. */
interface Stand {
    readonly roll: number;
    readonly pitch: number;
    readonly heave: number;
    readonly damping: number;
}
const WHEELS: Stand = { roll: 1.05, pitch: 1.3, heave: 1.4, damping: 0.19 };
const TRACKS: Stand = { roll: 1.3, pitch: 1.05, heave: 1.5, damping: 0.34 };
const CUSHION: Stand = { roll: 0.7, pitch: 0.65, heave: 0.9, damping: 0.26 };
/** The higher something on wheels is, the softer it rolls: height in metres at which it does that as slowly as above, and how much stiffer a low car is at most. */
const TALL = 2.9;
const STIFFEST = 1.75;
/** Size of a vehicle in metres and what decides how heavy it is. */
export interface Build {
    readonly length: number;
    readonly width: number;
    readonly height: number;
    readonly drive: Drive;
    /** Points of the match that it can take. */
    readonly strength: number;
    readonly isArmed: boolean;
}
/** Tons of a vehicle. Tanks are heavy by their armour, everything else by its size. */
export function weigh({ length, width, height, drive, strength, isArmed }: Build): number {
    const volume = length * width * height;
    switch (drive) {
        case Drive.Tracks:
            return Math.min(68, 12 + strength / 13);
        case Drive.Hover:
            return volume * 0.2;
        case Drive.Legs:
            return volume * 0.35;
        default:
            return volume * (isArmed ? 0.26 : 0.1);
    }
}
const clamp = (value: number, most: number) => Math.min(most, Math.max(-most, value));
/** What moving air does to something that stands on wheels, tracks or a cushion of air: it rocks on its springs, is pushed aside, and tips when that is stronger than its weight. */
export class GroundHull {
    /** Radians to its right and to its front, world units up, and all of that per second. */
    private roll = 0;
    private pitch = 0;
    private heave = 0;
    private rolling = 0;
    private pitching = 0;
    private heaving = 0;
    /** Radians it stands on the wheels of one side, and which. */
    private tip = 0;
    private tipping = 0;
    private tipSide = 1;
    private wayX = 0;
    private wayZ = 0;
    private speedX = 0;
    private speedZ = 0;
    private turn = 0;
    private readonly stand: Stand;
    private readonly isAfloat: boolean;
    /** Radians, world units and world units per second squared in a storm. */
    private readonly rollGive: number;
    private readonly pitchGive: number;
    private readonly pressGive: number;
    private readonly driftGive: number;
    /** What a storm does compared with what is needed to tip it, to push it over the ground, and to lift it. */
    private readonly tipGive: number;
    private readonly slideGive: number;
    private readonly liftGive: number;
    /** Radians per second squared with which it falls back on its wheels. */
    private readonly fall: number;
    private readonly halfWidth: number;
    /** @param phase So that neighbours do not rock in step */
    constructor(build: Build, private readonly phase: number) {
        const { length, width, height, drive } = build, kilos = weigh(build) * 1000, weight = kilos * (GRAVITY / METER);
        const usual = drive === Drive.Hover ? CUSHION : drive === Drive.Tracks ? TRACKS : WHEELS;
        const stand = (this.stand = usual === WHEELS ? { ...usual, roll: usual.roll * Math.min(STIFFEST, Math.max(0.85, TALL / height)) } : usual);
        const side = STORM_PRESSURE * CATCH * length * height, front = STORM_PRESSURE * CATCH * width * height, top = STORM_PRESSURE * length * width;
        const inertia = (kilos * 1.4) / 12, stiffness = (across: number, pace: number) => inertia * (across * across + height * height) * (pace * Math.PI * 2) ** 2;
        this.isAfloat = drive === Drive.Hover;
        this.rollGive = (SHOWN * side * height * MIDDLE) / stiffness(width, stand.roll);
        this.pitchGive = (SHOWN * front * height * MIDDLE) / stiffness(length, stand.pitch);
        this.pressGive = (SHOWN * top * METER) / (kilos * (stand.heave * Math.PI * 2) ** 2);
        this.tipGive = (SHOWN * side * height * MIDDLE) / ((weight * width) / 2);
        this.slideGive = (SHOWN * side) / (weight * GRIP);
        this.liftGive = (SHOWN * top) / weight;
        this.driftGive = (SHOWN * side * METER) / kilos;
        this.fall = ((weight * width) / 2) / (kilos * ((width * width + height * height) / 12 + (width * width) / 4 + (height * MIDDLE) ** 2));
        this.halfWidth = (width / 2) * METER;
    }
    get isAtRest(): boolean {
        return !this.roll && !this.pitch && !this.heave && !this.rolling && !this.pitching && !this.heaving && !this.tip && !this.wayX && !this.wayZ && !this.speedX && !this.speedZ && !this.turn;
    }
    /**
     * @param air What blows at its middle, world units per second
     * @param whirl 0 to 1, how close the tornado is
     * @param wash 0 to 1, how much of the air comes from a rotor
     * @param aheadX Unit vector to its front
     * @param isSteady Somebody wants less movement on the screen
     */
    step(dt: number, time: number, air: Readonly<Flow>, whirl: number, wash: number, aheadX: number, aheadZ: number, isSteady: boolean): void {
        const speed = Math.sqrt(air.x * air.x + air.z * air.z) / STORM, share = Math.min(MOST_PUSH, speed) * (1 + WHIRL_FORCE * whirl * whirl);
        const { phase } = this, shaking = isSteady ? 0 : BUFFET * (1 + whirl);
        const beat = 1 + shaking * (Math.sin(time * 6.1 + phase) + 0.8 * Math.sin(time * 9.7 + phase * 3) * Math.sin(time * 2.3 + phase * 2));
        const pushX = (air.x / STORM) * share * beat, pushZ = (air.z / STORM) * share * beat;
        const torn = isSteady ? 0 : ROTOR_BUFFET * wash;
        const along = pushX * aheadX + pushZ * aheadZ + torn * Math.sin(time * 7.3 + phase * 4) * Math.sin(time * 1.9 + phase);
        const across = pushZ * aheadX - pushX * aheadZ + torn * (Math.sin(time * 6.7 + phase * 2) * Math.sin(time * 1.3 + phase * 3) + 0.5 * Math.sin(time * 9.1 + phase));
        const down = Math.max(0, -air.y) / STORM, up = Math.max(0, air.y) / STORM, press = down * down * (beat + (shaking + torn) * Math.sin(time * 8.9 + phase * 5));
        const count = Math.min(6, Math.ceil(dt / LONGEST_STEP)), part = dt / count;
        for (let i = 0; i < count; i++) {
            this.swing(part, across, along, press);
            if (!isSteady && !this.isAfloat) {
                this.lean(part, across, up * up);
            }
            if (this.isAfloat) {
                this.drift(part, pushX, pushZ, across);
            }
            else {
                this.slide(part, pushX, pushZ, up * up);
            }
        }
        this.rest();
    }
    write(pose: WeatherPose, aheadX: number, aheadZ: number): void {
        const { roll, pitch, tip, tipSide, halfWidth } = this, side = roll + tip * tipSide;
        pose.leanX = aheadX * pitch - aheadZ * side;
        pose.leanZ = aheadZ * pitch + aheadX * side;
        pose.wayX = this.wayX;
        pose.wayZ = this.wayZ;
        // Whoever stands on two wheels turns around them, and not around his middle.
        pose.lift = this.heave + Math.sin(tip) * halfWidth;
        pose.turn = this.turn;
    }
    /** Something hits it from below or puts it down. @param speed World units per second */
    kick(speed: number): void {
        this.heaving += speed;
    }
    private swing(dt: number, across: number, along: number, press: number): void {
        const { stand } = this, turn = Math.PI * 2;
        const roll = stand.roll * turn, pitch = stand.pitch * turn, heave = stand.heave * turn, { damping } = stand;
        this.rolling += ((across * this.rollGive - this.roll) * roll * roll - this.rolling * 2 * damping * roll) * dt;
        this.pitching += ((along * this.pitchGive - this.pitch) * pitch * pitch - this.pitching * 2 * damping * pitch) * dt;
        this.heaving += ((-press * this.pressGive - this.heave) * heave * heave - this.heaving * 2 * damping * heave) * dt;
        this.roll += this.rolling * dt;
        this.pitch += this.pitching * dt;
        this.heave = clamp(this.heave + this.heaving * dt, MOST_PRESS);
    }
    /** Two wheels leave the ground when the wind turns it over harder than its weight holds it. */
    private lean(dt: number, across: number, up: number): void {
        const over = Math.abs(across) * this.tipGive, held = 1 - Math.min(0.9, up * this.liftGive);
        if (!this.tip && over <= held) {
            return;
        }
        if (!this.tip) {
            this.tipSide = Math.sign(across);
        }
        const push = across * this.tipSide > 0 ? over : -over;
        this.tipping += (push * (1 - this.tip / MOST_TIP) - held) * this.fall * dt;
        this.tip += this.tipping * dt;
        if (this.tip <= 0) {
            // Down on its springs again.
            this.tip = 0;
            this.rolling += this.tipping * this.tipSide * THUD;
            this.heaving += this.tipping * this.halfWidth * THUD;
            this.tipping = this.tipping < -0.25 ? -this.tipping * BOUNCE : 0;
            this.tip = this.tipping ? 1e-6 : 0;
        }
        else if (this.tip > MOST_TIP) {
            this.tip = MOST_TIP;
            this.tipping = Math.min(0, this.tipping);
        }
    }
    /** Pushed over the ground when that is stronger than its grip. The match has it in its place, so it goes back there. */
    private slide(dt: number, pushX: number, pushZ: number, up: number): void {
        const push = Math.sqrt(pushX * pushX + pushZ * pushZ), force = push * this.slideGive, held = 1 - Math.min(0.9, up * this.liftGive);
        const way = Math.sqrt(this.wayX * this.wayX + this.wayZ * this.wayZ);
        if (force > held) {
            const pull = ((force - held) * GRIP * GRAVITY * Math.max(0, 1 - way / MOST_SLIDE) * dt) / push;
            this.speedX += pushX * pull;
            this.speedZ += pushZ * pull;
        }
        const keep = Math.exp(-dt * 9);
        this.speedX *= keep;
        this.speedZ *= keep;
        const back = force > held ? 1 : Math.exp(-dt / RETURN_SECONDS);
        this.wayX = (this.wayX + this.speedX * dt) * back;
        this.wayZ = (this.wayZ + this.speedZ * dt) * back;
    }
    /** Nothing holds a hovercraft but its own engines. */
    private drift(dt: number, pushX: number, pushZ: number, across: number): void {
        const { driftGive } = this;
        this.speedX += (pushX * driftGive - this.wayX * HOLD * HOLD - this.speedX * 2 * HOLD_DAMPING * HOLD) * dt;
        this.speedZ += (pushZ * driftGive - this.wayZ * HOLD * HOLD - this.speedZ * 2 * HOLD_DAMPING * HOLD) * dt;
        this.wayX = clamp(this.wayX + this.speedX * dt, MOST_DRIFT);
        this.wayZ = clamp(this.wayZ + this.speedZ * dt, MOST_DRIFT);
        this.turn += (clamp(across, 1.5) * DRIFT_TURN - this.turn) * (1 - Math.exp(-dt * 1.4));
    }
    private rest(): void {
        if (Math.abs(this.roll) + Math.abs(this.pitch) + (Math.abs(this.rolling) + Math.abs(this.pitching)) * 0.1 < REST) {
            this.roll = this.pitch = this.rolling = this.pitching = 0;
        }
        if (Math.abs(this.heave) + Math.abs(this.heaving) * 0.1 < REST * 50) {
            this.heave = this.heaving = 0;
        }
        if (Math.abs(this.wayX) + Math.abs(this.wayZ) + Math.abs(this.speedX) + Math.abs(this.speedZ) < REST * 250) {
            this.wayX = this.wayZ = this.speedX = this.speedZ = 0;
        }
        if (Math.abs(this.turn) < REST) {
            this.turn = 0;
        }
    }
}
