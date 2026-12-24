import { GRAVITY, PACE } from "@/engine/view3d/things/proportions";
import { viewFrame } from "../../../core/ViewFrame";
import { frameHull } from "../../art/airshipArt";
import type { MachineArt, Rotor } from "../../art/machineArt";
import { floorBelow } from "../../pieces/motion";
import { cutSolid, shatterSolid, type Cut } from "../../solid/carve";
import type { Member, Piece } from "../../solid/Piece";
import { fromDirection, fromTurn, multiply, rotateBy, tilt, turnVector, type Rotation } from "../../solid/rotation";
import type { Part, Place } from "../../solid/Solid";
import { sortBlades } from "../../skin/machineSkin";
import { VOXEL } from "../../units";
import type { WreckTools } from "../../WreckTools";
import { buildHull, MachineScene, type MachineEnd, type Throw } from "../machine/MachineScene";
import { plough } from "../plough";
import type { CraftKind } from "./fates";
const TAU = Math.PI * 2;
const DEGREE = Math.PI / 180;
/** Nothing turns faster than this, in degrees per second. */
const MAX_TURN = 720;
/** How fast it takes on an angle, and how fast it is where the match has it, per second. */
const LEAN = 3.2;
const CHASE = 12;
const CHASE_SPEED = 65;
/** The match lets planes fall at a steady speed. Shown is a fall that starts slowly and ends at the same moment: 1 = a straight line. */
const FALL_CURVE = 1.55;
/** Share of its speed along the ground that a craft without wings keeps in a second. */
const DRIFT = 0.5;
/** Turns per second of rotors in the pictures of the match. */
const ROTOR_TURNS = 4.1;
/** Nothing drives them any more, and this is the time constant in seconds with which they run down. */
const RUNNING_DOWN = 1.9;
/** Turns per second from which on one does not see single blades any more. */
const BLUR_FROM = 1;
const BLADES = 4;
/** Chance of a blade to break once more. */
const BROKEN_BLADE = 0.55;
/** The blast that tears a craft to pieces throws it up or down with this speed at the most. */
const BURST_SPEED = 420;
/** Share of its speed along the surface that it keeps when it falls into the water. */
const WATER_SPEED = 0.45;
/** What the fire leaves of an airship, of 255. */
const SKIN_LIMIT = 250;
/** World units of a craft for every tank's worth of fire, and the most of it. */
const BLAST_LENGTH = 1100;
const MOST_BLAST = 2.2;
/** What the match says about an aircraft that was shot down. The place is read again in every frame. */
export interface Craft {
    readonly kind: CraftKind;
    /** Where the match has it now. */
    readonly place: Readonly<Place>;
    /** False once the match has let it hit the ground. */
    readonly isFalling: boolean;
    /** Over ground the player has not seen yet. */
    readonly isHidden: boolean;
    /** How it lies in the air, in degrees: nose down and to its right. */
    readonly pitch: number;
    readonly roll: number;
    /** Takes away the picture of the match, the scene shows it from now on. */
    hide(): void;
    /** Shows the explosion that the game has for this type. */
    explode(place: Place): void;
}
/** How it moves through the air until something else happens to it. */
export interface Flight {
    /** Share of its weight that nothing carries any more. Planes come down as the match wants it. */
    weight: number;
    /** 1 = its nose points to where it flies. */
    nose: number;
    /** Angles that it takes on, in degrees: nose down and to its right. */
    pitch: number;
    roll: number;
    /** Degrees per second that it turns faster every second: to its left, nose down and to its right. */
    turning: number;
    pitching: number;
    rolling: number;
    /** Shakes by so many degrees. */
    wobble: number;
}
/** An aircraft that was shot down, from the hit until its wreck lies on the ground. */
export class CrashScene extends MachineScene {
    /** It has reached the ground or fell to pieces in the air. */
    isDown = false;
    /** Where its smoke comes from, as a share of half its length. */
    smokeFrom = -0.6;
    /**
     * All numbers of a flight are meant for a fall as fast as it was in the old game. Real things take longer for the same way,
     * so whatever happens on it happens slower by this. Planes come down with the match.
     */
    readonly pace: number;
    /** Speed of its rotors, as a share of the full one. */
    rotorPower = 1;
    /** What happens to it on the ground. */
    onLand?: () => void;
    /** Middle of the craft as it was built. */
    private at: Place;
    private speed: Place;
    /** From the place in the match to the middle of the craft. */
    private lift: Place;
    private startHeight: number;
    /** Middle of what is left of it, from the middle it had, in voxels in its own space. */
    private middle: Place = { x: 0, y: 0, z: 0 };
    private attitude: { heading: number; pitch: number; roll: number };
    private rates = { turn: 0, pitch: 0, roll: 0 };
    private flight: Flight = { weight: 1, nose: 0, pitch: 0, roll: 0, turning: 0, pitching: 0, rolling: 0, wobble: 0 };
    private time = 0;
    private rotorAngles: number[];
    constructor(tools: WreckTools, art: MachineArt, row: number, end: MachineEnd, hull: Piece, readonly craft: Craft, private sink: (end: MachineEnd) => void) {
        super(tools, art, row, end, hull);
        const { place } = craft;
        this.pace = craft.kind === "plane" ? 1 : PACE;
        this.rotorAngles = art.rotors.map(() => 0);
        const { x, y, z } = hull.body;
        this.at = { x, y, z };
        this.lift = { x: x - place.x, y: y - place.y, z: z - place.z };
        this.speed = { x: end.vx ?? 0, y: 0, z: end.vz ?? 0 };
        this.startHeight = Math.max(1, place.y - tools.ctx.ground.floorY(place.x, place.z, place.y));
        this.attitude = end.look?.figure ? readAttitude(hull.body.rotation) : { heading: end.direction, pitch: craft.pitch, roll: craft.roll };
        this.hold();
    }
    /** @param sink What to do with a craft that falls into the water */
    static start(tools: WreckTools, art: MachineArt, row: number, end: MachineEnd, craft: Craft, sink: (end: MachineEnd) => void): CrashScene | undefined {
        const figure = end.look?.figure;
        const rotation = figure ? fromTurn(figure.turn) : multiply(fromDirection(end.direction), tilt(craft.pitch, craft.roll));
        const hull = buildHull(tools, art, row, figure ? { ...end, x: figure.place.x, y: figure.place.y, z: figure.place.z } : end, rotation);
        return hull && new CrashScene(tools, art, row, end, hull, craft, sink);
    }
    get heading(): number {
        return this.attitude.heading;
    }
    /** Whether it can be steered. */
    get isFlying(): boolean {
        return !this.isDown && this.isThere;
    }
    get hasRotor(): boolean {
        return this.art.rotors.some((rotor) => this.findMember(rotor.part));
    }
    /** World units above the ground. */
    get height(): number {
        const { x, y, z } = this.hull.body;
        return y - floorBelow(this.tools.ctx.ground, x, y, z);
    }
    steer(change: Partial<Flight>): void {
        Object.assign(this.flight, change);
    }
    /** Runs something later if it is still in the air by then. @param seconds At the old speed, see `pace` */
    inFlight(seconds: number, run: () => void): void {
        this.after(seconds / this.pace, () => this.isFlying && run());
    }
    update(dt: number): void {
        if (!this.isFlying) {
            return;
        }
        this.time += dt * this.pace;
        if (this.craft.kind === "plane") {
            this.follow(dt);
        }
        else {
            this.fall(dt);
        }
        this.turn(dt * this.pace);
        this.turnRotors(dt);
        this.pose();
        if (this.height + this.hull.body.bottom < 0) {
            this.touchDown();
        }
    }
    /** The match has let it hit the ground. Helicopters and airships take longer than that. */
    arrive(): void {
        if (this.craft.kind === "plane" && this.isFlying) {
            this.touchDown();
        }
    }
    override locate(front: number, left: number, up: number): Place {
        const { min, max, hull } = this.art;
        const { middle } = this;
        return this.hull.locate((min[0] + max[0]) / 2 + (front * (max[0] - min[0])) / 2 - hull.center.x - middle.x,
            (min[1] + max[1]) / 2 + (left * (max[1] - min[1])) / 2 - hull.center.y - middle.y, min[2] + up * (max[2] - min[2]) - hull.center.z - middle.z);
    }
    /** In the air the flames are torn away from it, upright ones would stand there like candles. */
    override burnAlong(seconds: number, strength: number, from = -1, to = 1): void {
        if (this.isDown) {
            super.burnAlong(seconds, strength, from, to);
            return;
        }
        const { ctx: { particles, kit, random }, debris } = this.tools;
        this.during(seconds, 46 * strength * this.size, () => {
            if (this.isFlying) {
                const { x, y, z } = this.locate(random.range(from, to), random.spread(0.5), random.range(0.3, 0.9));
                const share = random.range(0.35, 0.75);
                const type = random.chance(0.75) ? debris.fireTrail : random.chance(0.5) ? kit.fireball : kit.blackSmoke;
                particles.spawn(type, x, y, z, this.speed.x * share, this.speed.y * share, this.speed.z * share, 1, -1, random.range(0.3, 0.6));
            }
        });
    }
    /** Breaks something off that falls by itself while the rest flies on. */
    shed(cut: Cut, push: Throw): Piece | undefined {
        const { hull } = this;
        const parts = this.split(cut, push);
        this.hull.inherit(hull);
        stopBlur(parts);
        this.hold();
        return parts.find((part) => part !== this.hull);
    }
    /** Falls to pieces that nobody steers any more. The heaviest one comes down where the match has the crash. */
    burst(pieces: number, reach: number): Piece[] {
        const { hull: { body }, tools: { ctx: { random } } } = this;
        const { height } = this;
        this.explode(this.locate(0, 0, 0.5));
        this.throwRotors(420);
        // Pieces that are blown upwards or downwards like that arrive together with the match, if that does not take too much.
        const seconds = Math.max(0.5, height / 900);
        const most = BURST_SPEED * PACE;
        body.vy = Math.max(-most, Math.min(most, (GRAVITY * seconds) / 2 - height / seconds));
        // Those that take longer shall not come down farther away.
        const share = Math.min(1, (seconds * GRAVITY) / (body.vy + Math.sqrt(body.vy * body.vy + 2 * GRAVITY * Math.max(1, height))));
        body.vx *= share;
        body.vz *= share;
        const parts = this.shatter(pieces, { out: reach, up: 90, turn: 9 }, 220);
        this.isDown = true;
        for (const part of parts) {
            part.burn = random.range(3, 7);
            part.body.flutter = random.chance(0.35) ? 0.35 : 0;
            part.onStrike = () => this.ignite(part);
        }
        Object.assign(this.hull.body, { vx: body.vx, vy: body.vy, vz: body.vz, flutter: 0 });
        return parts;
    }
    /** Lets it break into two that fall by themselves. */
    breakInTwo(cut: Cut, push: Throw): Piece[] {
        this.explode(this.locate(0, 0, 0.5));
        const parts = this.split(cut, push);
        stopBlur(parts);
        this.isDown = parts.length > 0;
        return parts;
    }
    private explode({ x, y, z }: Place): void {
        this.craft.explode({ x, y, z });
        if (viewFrame.isSolid) {
            // The game only makes the noise there.
            const length = this.art.hull.solid.half[0] * 2 * VOXEL;
            this.tools.ctx.signals.blast.emit({ x, y: y + 20, z, power: Math.min(MOST_BLAST, 0.45 + length / BLAST_LENGTH), kind: "shell" });
        }
    }
    /** Fire and soot where a burning part of it hits the ground. */
    ignite({ body: { x, y, z }, reach }: Piece): void {
        const { ctx: { ground, random, signals, terrain }, fires } = this.tools;
        const floor = floorBelow(ground, x, y, z);
        const size = Math.min(1, reach / 24);
        signals.blast.emit({ x, y: floor + 20, z, power: 0.25 + 0.35 * size, kind: "fire" });
        fires.add({ x, y: floor + 8, z, size: 0.3 + 0.4 * size, seconds: random.range(6, 13), isOily: true });
        terrain.scorch(x, z, 50 + 60 * size, 0.6);
    }
    /** Leaves a furrow with burning fuel in front of the place where it hits the ground. */
    plough(): void {
        const { x, y, z, vx, vz } = this.hull.body;
        const { ground } = this.tools.ctx;
        const floor = floorBelow(ground, x, y, z);
        // Marks do not show on roofs and bridges.
        if (floor === ground.groundY(x, z)) {
            plough(this.tools, { x, z, vx, vz, size: this.size }, floor);
        }
    }
    /** The main rotor comes off as a whole and sails away. */
    loseRotor(): Piece | undefined {
        const { tools: { solids, ctx: { random } }, art: { rotors } } = this;
        const [rotor] = rotors, member = rotor && this.findMember(rotor.part);
        if (!member || !this.isThere) {
            return undefined;
        }
        const blades = this.findMember(rotor.blades?.part);
        const options = this.takeOff(member, blades ? [blades] : []);
        options.members.forEach((one) => one.blur = undefined);
        const angle = random.next() * TAU;
        const kick = 420 * PACE;
        solids.palette.share(this.row);
        return solids.add({
            ...options, row: this.row, vx: this.speed.x * 0.6 + Math.cos(angle) * kick, vy: PACE * random.range(520, 760), vz: this.speed.z * 0.6 + Math.sin(angle) * kick,
            wx: random.spread(0.5), wy: this.getTurns(rotor) * TAU, wz: random.spread(0.5), flutter: 0.45, soot: 0.3, keep: random.range(18, 30),
        });
    }
    /** All rotors break, their blades fly off to all sides. */
    throwRotors(speed: number): void {
        const { row, art: { rotors }, tools: { solids, ctx: { random } } } = this;
        for (const rotor of rotors) {
            const member = this.isThere && this.findMember(rotor.part);
            if (!member) {
                continue;
            }
            const own = this.findMember(rotor.blades?.part);
            const { members: [{ solid }], rotation, x, y, z, vx = 0, vz = 0, rust, mud, cover, soot } = this.takeOff(own ?? member);
            // The hub stays on its mast, only the blades fly away.
            const blades = own ? this.breakBlades(rotor) : shatterSolid(solid, BLADES, random, 0);
            const turns = this.getTurns(rotor) * TAU;
            solids.makeRoom(blades.length);
            for (const { solid: blade, center } of blades) {
                const out = turnVector(rotation, center.x, center.y, center.z);
                const reach = Math.hypot(out.x, out.z) || 1;
                // Torn off they go on along the circle, and outwards.
                const dirX = (out.x * 0.6 + out.z) / reach;
                const dirZ = (out.z * 0.6 - out.x) / reach;
                const kick = PACE * speed * random.range(0.6, 1.2);
                solids.palette.share(row);
                solids.add({
                    members: [{ solid: blade, x: 0, y: 0, z: 0 }], row, rotation: rotation.slice(), x: x + out.x * VOXEL, y: y + out.y * VOXEL, z: z + out.z * VOXEL,
                    vx: vx * 0.5 + dirX * kick, vy: PACE * random.range(160, 520), vz: vz * 0.5 + dirZ * kick, wx: random.spread(3), wy: Math.min(12, turns * 0.7),
                    wz: random.spread(3), flutter: 0.2, bounce: 0.35, keep: random.range(16, 28), rust, mud, cover, soot,
                });
            }
        }
    }
    /** Single blades with their places in the solid that holds all of them, some broken once more. */
    private breakBlades({ blades, axis }: Rotor): Part[] {
        const { random } = this.tools.ctx;
        return sortBlades(blades!, axis).flatMap((part) => {
            if (!random.chance(BROKEN_BLADE)) {
                return [part];
            }
            const { solid, solid: { half } } = part;
            const isAcross = half[1] > half[0], reach = random.spread(0.3);
            const halves = cutSolid(solid, { x: isAcross ? 0 : 1, y: isAcross ? 1 : 0, z: 0, distance: reach * (isAcross ? half[1] : half[0]), ragged: 1.5, glow: 0 }, random);
            return halves.flatMap((piece) => piece ? [{
                solid: piece.solid, center: { x: part.center.x + piece.center.x, y: part.center.y + piece.center.y, z: part.center.z + piece.center.z },
            }] : []);
        });
    }
    /** Shows the frame of an airship wherever its skin is gone. `start` is a share of half its length. */
    openSkin(start: number): void {
        if (!this.hull.isSkinned) {
            this.body.solid = frameHull(this.body.solid, start, this.tools.ctx.random);
            this.hull.isStale = true;
        }
    }
    /** Fire that eats the skin of an airship from its tail to its nose. */
    burnSkin(seconds: number): void {
        const { ctx: { particles, kit, random }, debris } = this.tools;
        eatSkin(this.hull, seconds);
        this.during(seconds, 75, (progress) => {
            const angle = random.next() * TAU;
            const { x, y, z } = this.locate(progress * 2 - 1.06 + random.spread(0.09), Math.cos(angle) * 0.9, 0.55 + Math.sin(angle) * 0.45);
            const type = random.chance(0.45) ? kit.flame : random.chance(0.5) ? debris.fireTrail : random.chance(0.4) ? kit.fireball : kit.blackSmoke;
            particles.spawn(type, x, y, z, random.spread(40), random.range(60, 220), random.spread(40), 1, -1, random.range(0.5, 1.1));
        });
    }
    /** The place of the match, but smoothly and with a fall that gets faster and faster. */
    private follow(dt: number): void {
        const { craft: { place }, tools: { ctx: { ground } }, startHeight, lift, at, speed } = this;
        const floor = ground.floorY(place.x, place.z, place.y);
        const fallen = Math.min(1, Math.max(0, 1 - (place.y - floor) / startHeight));
        const target = { x: place.x + lift.x, y: floor + startHeight * (1 - Math.pow(fallen, FALL_CURVE)) + lift.y, z: place.z + lift.z };
        const share = 1 - Math.exp(-CHASE * dt);
        for (const axis of ["x", "y", "z"] as const) {
            const miss = target[axis] - at[axis] - speed[axis] * dt;
            at[axis] += speed[axis] * dt + miss * share;
            speed[axis] += miss * CHASE_SPEED * dt;
        }
    }
    private fall(dt: number): void {
        const { at, speed, flight } = this;
        const keep = Math.pow(DRIFT, dt);
        speed.x *= keep;
        speed.z *= keep;
        speed.y -= GRAVITY * flight.weight * dt;
        at.x += speed.x * dt;
        at.y += speed.y * dt;
        at.z += speed.z * dt;
    }
    private turn(dt: number): void {
        const { attitude, rates, flight, speed } = this;
        const ease = 1 - Math.exp(-LEAN * dt);
        rates.turn = limitTurn(rates.turn + flight.turning * dt);
        attitude.heading += rates.turn * dt;
        const path = (Math.atan2(-speed.y, Math.hypot(speed.x, speed.z)) / DEGREE) * flight.nose;
        rates.pitch = flight.pitching ? limitTurn(rates.pitch + flight.pitching * dt) : ((flight.pitch + path - attitude.pitch) * ease) / dt;
        attitude.pitch += rates.pitch * dt;
        rates.roll = flight.rolling ? limitTurn(rates.roll + flight.rolling * dt) : ((flight.roll - attitude.roll) * ease) / dt;
        attitude.roll += rates.roll * dt;
        this.hull.turned += (Math.abs(rates.turn) + Math.abs(rates.pitch) + Math.abs(rates.roll)) * dt * DEGREE;
    }
    /** Nothing drives them any more, so they run down while it falls. */
    private turnRotors(dt: number): void {
        this.rotorPower *= Math.exp(-dt / RUNNING_DOWN);
        this.art.rotors.forEach((rotor, i) => {
            const turns = this.getTurns(rotor);
            const angle = (this.rotorAngles[i] += turns * TAU * dt * (i % 2 && !rotor.blades ? -1 : 1));
            const turn = turnAround(rotor.axis, angle);
            for (const part of [rotor.part, rotor.blades?.part]) {
                const member = this.findMember(part);
                if (member) {
                    this.turnMember(member, part!, rotor, turn);
                    member.blur = part !== rotor.part && turns >= BLUR_FROM ? { turns, speed: this.rotorPower } : undefined;
                    this.hull.isStale = true;
                }
            }
        });
    }
    /** Turns something around the hub of its rotor. */
    private turnMember(member: Member, { center }: Part, { hub = center }: Rotor, turn: Rotation): void {
        const { origin } = this;
        const { x, y, z } = turnVector(turn, center.x - hub.x, center.y - hub.y, center.z - hub.z);
        Object.assign(member, { x: hub.x + x - origin.x, y: hub.y + y - origin.y, z: hub.z + z - origin.z, turn });
    }
    /** Turns per second right now. */
    private getTurns({ blades }: Rotor): number {
        return (blades?.turnsPerSecond ?? ROTOR_TURNS) * this.rotorPower;
    }
    /** What stands for a part on what is left of the craft. */
    private findMember(part: Part | undefined): Member | undefined {
        return part && this.attached.find(({ solid }) => solid === part.solid);
    }
    /** Puts the hull where it is by now. */
    private pose(): void {
        const { hull: { body }, at, speed, attitude: { heading, pitch, roll }, flight: { wobble }, middle, time } = this;
        multiply(fromDirection(heading), tilt(pitch + wobble * 0.6 * Math.sin(time * 7.3), roll + wobble * Math.sin(time * 9.1)), body.rotation);
        const offset = turnVector(body.rotation, middle.x, middle.y, middle.z);
        body.x = at.x + offset.x * VOXEL;
        body.y = at.y + offset.y * VOXEL;
        body.z = at.z + offset.z * VOXEL;
        body.vx = speed.x;
        body.vy = speed.y;
        body.vz = speed.z;
    }
    /** Steers what is left of it from now on. */
    private hold(): void {
        const { hull, at } = this;
        const { body } = hull;
        const r = body.rotation;
        const x = (body.x - at.x) / VOXEL;
        const y = (body.y - at.y) / VOXEL;
        const z = (body.z - at.z) / VOXEL;
        this.middle = { x: r[0] * x + r[3] * y + r[6] * z, y: r[1] * x + r[4] * y + r[7] * z, z: r[2] * x + r[5] * y + r[8] * z };
        hull.isHeld = hull.isAloft = true;
        // It does not burn like a piece that was thrown.
        hull.burn = 0;
    }
    private touchDown(): void {
        const { hull, craft, rates, attitude: { heading }, tools: { solids, ctx: { ground } } } = this;
        const { body } = hull;
        const { x, y, z, vx, vz } = body;
        const floor = floorBelow(ground, x, y, z);
        const pace = DEGREE * this.pace;
        this.isDown = true;
        stopBlur([hull]);
        if (craft.isHidden) {
            solids.remove(hull);
            return;
        }
        this.explode({ x, y: floor, z });
        if (ground.isWater(x, z, floor)) {
            this.sink({ ...this.end, x, y: floor, z, vx, vz, direction: heading });
            this.breakOnWater();
            return;
        }
        const left = turnVector(fromDirection(heading), 0, 1, 0);
        const front = turnVector(body.rotation, 1, 0, 0);
        body.wx = (left.x * rates.pitch + front.x * rates.roll) * pace;
        body.wy = (rates.turn + front.y * rates.roll) * pace;
        body.wz = (left.z * rates.pitch + front.z * rates.roll) * pace;
        hull.isAloft = false;
        this.onLand?.();
    }
    /** Water is as hard as the ground at this speed. The parts go under by themselves. */
    private breakOnWater(): void {
        const { hull, tools: { ctx: { random } } } = this;
        const { body } = hull;
        body.vx *= WATER_SPEED;
        body.vz *= WATER_SPEED;
        this.throwRotors(420);
        const distance = random.spread(0.35) * this.body.solid.half[0];
        if (!this.split({ x: 1, y: 0, z: 0, distance, ragged: 2, glow: 90 }, { out: 70, up: 40, turn: 1.2 }).length) {
            hull.release();
        }
    }
}
/** The fire goes on in a part of an airship that has broken off. */
export function eatSkin(piece: Piece, seconds: number): void {
    piece.burnThrough(SKIN_LIMIT, seconds);
    piece.wear.heat = 255;
    piece.cooling = 0.86;
}
/** Blades that nothing turns any more are seen as they are. */
function stopBlur(pieces: readonly Piece[]): void {
    pieces.forEach(({ members }) => members.forEach((member) => member.blur = undefined));
}
/** Angles in degrees that `fromDirection` and `tilt` need to turn something like this. */
function readAttitude(r: Rotation): { heading: number; pitch: number; roll: number } {
    return {
        heading: Math.atan2(-r[0], -r[6]) / DEGREE, pitch: Math.asin(Math.max(-1, Math.min(1, -r[3]))) / DEGREE, roll: Math.atan2(r[4], r[5]) / DEGREE,
    };
}
function limitTurn(rate: number): number {
    return Math.min(MAX_TURN, Math.max(-MAX_TURN, rate));
}
function turnAround([x, y, z]: readonly [number, number, number], angle: number): Rotation {
    const turn = Float32Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
    rotateBy(turn, x * angle, y * angle, z * angle);
    return turn;
}
