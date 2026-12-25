import { GRAVITY } from "@/engine/view3d/things/proportions";
import { WATER_DROP } from "@/engine/view3d/ground/waterShader";
import type { SolidPlace, SolidSize } from "../../core/BodyPool";
import { Surface, type GroundModel } from "../../core/GroundModel";
import { findBed, measureSlope } from "../footing";
import { measureGrasp, type BodyAir } from "./BodyAir";
import { getBones, type Bones, type Joint } from "./bones";
import { closePieces, closeSolids, findClose, isApart, measureWay, PIECE, type Solid } from "./pieces";
import { FRAME, type Skeleton } from "./Skeleton";
import { multiply, normalise, relate, rotate, rotateBack } from "./turns";
/** Steps per second. In every one of them the joints and the ground have the last word, so nothing comes apart: with six of them per frame no joint opens by more than 5 cm, not even over the edge of a crater. */
const RATE = 360;
/** Nobody moves on for longer than this in one frame. */
const LONGEST = 0.05;
/** Share of the movement that the air and the joints take away per second. */
const AIR = 0.12;
const AIR_SPIN = 0.9;
const JOINT_DRAG = 7;
/** What lies on the ground does not roll on for long. */
const ROLLING_DRAG = 5;
/** World units per second at which something comes up that is in the ground: slowly, or it would jump. */
const RISING = 26;
/** Pull towards how joints are when nothing holds them, per radian, in radians per second². Weight is about 20: limbs do not lift themselves. */
const SLACK = 10;
/** Radians per second at which a joint gives back what it was bent too far. */
const RELENTING = 5;
/** What turns faster than this is stronger than the joint, which gives way: a tail does not carry a whole dog. */
const STOP = 22;
/** More than this in one step is no movement: a limb that points straight up can be thought of as bent to either side. */
const FLIP = 0.35;
/** Radians by which a hinge gives to its sides. */
const PLAY = 0.09;
/** A joint is looked at again as soon as it can have come to its end: so much faster than it turns its angles may change. */
const WARY = 1.6;
/** Slower than this he lies still, in world units per second, and for how long he has to. */
const STILL = 9;
const CALM_SECONDS = 0.3;
/** After so many seconds everything slows down more and more. */
const TIRED_SECONDS = 4;
/** Rise of the ground from one frame to the next that is a wall, and rounds in which the place is found where it stands. */
const WALL = 30;
const NARROWING = 4;
/** Friction on what he lies on. */
const GRIP: Partial<Record<Surface, number>> = { [Surface.Snow]: 0.34, [Surface.Hard]: 0.55, [Surface.Rock]: 0.6, [Surface.Sand]: 0.8 };
const USUAL_GRIP = 0.68;
/** Water carries a body better than its weight, and the limbs hardly. It holds back: along, up and down, and in its turns. */
const LIFT = 1.6;
const LIMB_LIFT = 1.04;
const WATER_DRAG = 2.2;
const WATER_BRAKE = 5;
const WATER_SPIN = 3.5;
/** There is no ground below open water. */
const NOWHERE = -1e6;
/** So far above the ground nobody has to look at its slope. */
const HIGH = 90;
/** World units by which a piece may move or turn until somebody looks again at what is below it, and frames until that happens in any case. */
const NEARLY = 1.2;
const LOOKING = 8;
/** Rounds in which a body that was between two poses gets the right length of all limbs. */
const FITTING = 12;
/** Seconds after a push in which he still touches the ground from which it lifts him. */
const TAKE_OFF = 0.12;
/** Push of the air compared with the weight of a piece from which on he does not come to rest in it. */
const RESTLESS = 0.6;
/** Share of the way ahead by which somebody slides off to one side in front of a bow, and the least speed with which he is pushed away. */
const SLIP = 0.75;
const NUDGE = 45;
/** World units per second at which he comes out of a wall or a vehicle that is already where he is, or he would jump. */
const YIELDING = 160;
/** The same for the body of somebody else, how well he lies on it, and the distance from which on it matters. */
const PARTING = 45;
const FLESH_GRIP = 0.7;
const CLOSE = 14;
/** Upwards share of a direction from which on he lies on something, and does not only lean against it. */
const LYING = 0.5;
/** Nothing that hangs over an edge pushes against it in a steeper way than this. */
const STEEPEST = 4;
/** Where he is, for those who follow him. */
interface Point {
    x: number;
    y: number;
    z: number;
}
/** What somebody falls on: the ground, and what may stand on it. */
export interface Floor extends Pick<GroundModel, "floorY" | "groundY" | "isAwash" | "poolDepth" | "roofY" | "slope" | "surfaceAt"> {
    /** Called once per frame, before anything is asked. */
    begin?(): void;
    /** What he lay on is not where it was. */
    readonly hasMoved?: boolean;
}
/** What starts to move, seen from its place. */
export interface Posture extends Point {
    /** Of every part, in units of the model. */
    readonly frames: Float32Array;
    readonly isMissing: Uint8Array;
    readonly scale: number;
}
/**
 * A body that nothing holds: solid pieces that hang together, fall with the gravity of the world, hit the ground, slide
 * and come to rest. All lengths are world units.
 */
export class Ragdoll {
    /** Seconds since he was let go. */
    age = 0;
    /** He touches the ground with something. */
    isDown = false;
    /** His trunk has hit the ground or the water. */
    hasLanded = false;
    /** At least his trunk is in the water. */
    isAfloat = false;
    /** Where his middle is, and how it moves. */
    readonly middle: Point = { x: 0, y: 0, z: 0 };
    readonly way: Point = { x: 0, y: 0, z: 0 };
    /** What is below it: the ground, or the surface of a pool that carries him. */
    floor = 0;
    /** Drift of the water, world units per second. */
    current = { x: 0, z: 0 };
    /** Those on whom he lies right now. */
    readonly props = new Set<Solid>();
    private readonly solid: Bones;
    private readonly count: number;
    private readonly place: Float64Array;
    private readonly turn: Float64Array;
    private readonly speed: Float64Array;
    private readonly spin: Float64Array;
    private readonly lastPlace: Float64Array;
    private readonly lastTurn: Float64Array;
    /** One divided by mass and by inertia. */
    private readonly ease: Float64Array;
    private readonly easeOfTurn: Float64Array;
    /** Of every bone in its own coordinates: from its middle to the pivot, and from the middle of its parent to it. */
    private readonly pivot: Float64Array;
    private readonly socket: Float64Array;
    /** Of every bone, as in `Bones`: on which one it hangs, whether it is a part of the trunk, and -1 on the right side. */
    private readonly parent: Int8Array;
    private readonly isTrunk: Uint8Array;
    private readonly side: Int8Array;
    private readonly isThere: Uint8Array;
    private readonly isHung: Uint8Array;
    /** He has let go of it. Whatever moves him as a whole does not move it. */
    private readonly isLet: Uint8Array;
    /** Round corners of every bone: x, y, z from its middle, radius. */
    private readonly knobs: Float64Array[];
    private readonly reach: Float64Array;
    private readonly thickness: Float64Array;
    /** The ground below every bone: a place on it, its rise along x and z, and one divided by the length of its normal. */
    private readonly ground: Float64Array;
    /** How much higher it is below every round corner, for the ground is not flat. */
    private readonly bumps: Float64Array[];
    /** Nothing of a bone touches the ground while its middle is this far above it. */
    private readonly highest: Float64Array;
    /** Where every bone was when somebody looked at the ground below it, how far it has turned since then, and how many frames ago that was. */
    private readonly looked: Float64Array;
    private readonly turned: Float64Array;
    private readonly unseen: Uint8Array;
    private readonly grip: Float64Array;
    private readonly surface: Float64Array;
    /** Where it was the last time that no wall was there. */
    private readonly free: Float64Array;
    private readonly wasFree: Uint8Array;
    /**
     * Planes that stop every bone, a wall, the hull of a vehicle and the body of somebody else: the direction out of it,
     * its place along this direction, and its speed. Without a direction there is none.
     */
    private readonly planes: Float64Array;
    /** Bones that any plane stops. */
    private readonly isStopped: Uint8Array;
    /** Whose body that is, by bone. */
    private readonly near: (Solid | undefined)[] = [];
    private readonly touches: Uint8Array;
    /** Of every joint: x from, to, z from, to, twist. A hinge has the direction in which it bends, x and z, then how far, and -1. */
    private readonly limits: Float64Array;
    /** Radians by which it is bent more than it can be, and those that it can still turn before it comes to its end. */
    private readonly excess: Float64Array;
    private readonly slack: Float64Array;
    private readonly goal: Float64Array;
    /** Of parts that move along with a bone: place and turn, seen from it. */
    private readonly rigid: Float64Array;
    /** Something went wrong with him. He stays as he was before. */
    isBroken = false;
    /** Seconds since something lifted him off the ground. */
    private aloft = TAKE_OFF;
    private strength = 0;
    private seconds = 0;
    private calm = 0;
    private hit = 0;
    private readonly slope = { x: 0, y: 0 };
    /** The bone by which something holds him, how easily that moved before, and the speed at which it is taken along. */
    private hooked = -1;
    private easeOfHook = 0;
    private readonly pull = [0, 0, 0];
    private readonly scale: number;
    /** How well the air gets hold of every bone. */
    private grasp?: Float64Array;
    constructor(private readonly skeleton: Skeleton, posture: Posture, private readonly world: Floor) {
        this.scale = posture.scale;
        const solid = this.solid = getBones(skeleton), count = this.count = solid.bones.length;
        this.place = new Float64Array(count * 3);
        this.turn = new Float64Array(count * 4);
        this.speed = new Float64Array(count * 3);
        this.spin = new Float64Array(count * 3);
        this.lastPlace = new Float64Array(count * 3);
        this.lastTurn = new Float64Array(count * 4);
        this.ease = new Float64Array(count);
        this.easeOfTurn = new Float64Array(count);
        this.pivot = new Float64Array(count * 3);
        this.socket = new Float64Array(count * 3);
        this.parent = Int8Array.from(solid.bones, ({ parent }) => parent);
        this.isTrunk = Uint8Array.from(solid.bones, ({ isTrunk }) => isTrunk ? 1 : 0);
        this.side = Int8Array.from(solid.bones, ({ part }) => skeleton.names[part].endsWith("R") ? -1 : 1);
        this.isThere = new Uint8Array(count);
        this.isHung = new Uint8Array(count);
        this.isLet = new Uint8Array(count);
        this.knobs = [];
        this.bumps = [];
        this.reach = new Float64Array(count);
        this.thickness = new Float64Array(count);
        this.ground = new Float64Array(count * 6);
        this.grip = new Float64Array(count).fill(USUAL_GRIP);
        this.surface = new Float64Array(count).fill(NOWHERE);
        this.free = new Float64Array(count * 2);
        this.wasFree = new Uint8Array(count);
        this.highest = new Float64Array(count);
        this.looked = new Float64Array(count * 3);
        this.turned = new Float64Array(count);
        this.unseen = new Uint8Array(count).fill(LOOKING);
        this.planes = new Float64Array(count * PLANES * PLANE);
        this.isStopped = new Uint8Array(count);
        this.touches = new Uint8Array(count);
        this.limits = new Float64Array(count * 5);
        this.excess = new Float64Array(count);
        this.slack = new Float64Array(count);
        this.goal = new Float64Array(count * 3);
        this.rigid = new Float64Array(skeleton.count * FRAME);
        this.read(posture);
        this.fit();
        this.weigh();
    }
    /**
     * Goes on with the movement that he made until now.
     * @param before The frames of `dt` seconds ago, @param way and how far he has moved as a whole since then
     */
    carryOn({ frames, scale }: Posture, before: Float32Array, { x, y, z }: Point, dt: number): void {
        const { solid: { bones }, count, speed, spin, pivot } = this, whole = [x, y, z];
        for (let i = 0; i < count && dt > 0; i++) {
            const at = bones[i].part * FRAME;
            rotate(frames, at + 3, pivot[i * 3], pivot[i * 3 + 1], pivot[i * 3 + 2], arm, 0);
            rotate(before, at + 3, pivot[i * 3], pivot[i * 3 + 1], pivot[i * 3 + 2], other, 0);
            for (let axis = 0; axis < 3; axis++) {
                const way = (frames[at + axis] - before[at + axis]) * scale - arm[axis] + other[axis] + whole[axis];
                speed[i * 3 + axis] += Math.max(-MOST_SPEED, Math.min(MOST_SPEED, way / dt));
            }
            conjugate(before, at + 3, back);
            multiply(frames, at + 3, back, 0, bent, 0);
            const side = bent[3] < 0 ? -2 / dt : 2 / dt;
            for (let axis = 0; axis < 3; axis++) {
                spin[i * 3 + axis] += Math.max(-MOST_SPIN, Math.min(MOST_SPIN, bent[axis] * side));
            }
        }
        this.weigh();
    }
    /** He leaves the ground, or falls from his feet. From now on the next contact counts. */
    takeOff(): void {
        this.hasLanded = false;
        this.aloft = this.hit = 0;
    }
    /** All of him gets faster. */
    push(x: number, y: number, z: number): void {
        const { speed, isLet, count } = this;
        for (let i = 0; i < count; i++) {
            if (!isLet[i]) {
                speed[i * 3] += x;
                speed[i * 3 + 1] += y;
                speed[i * 3 + 2] += z;
            }
        }
        this.calm = 0;
    }
    /** All of him moves along with this speed, whatever his limbs do. Without `y` he goes on to rise or fall as he does. */
    steer(x: number, z: number, y?: number): void {
        const { way } = this;
        this.weigh();
        this.push(x - way.x, y === undefined ? 0 : y - way.y, z - way.z);
        this.weigh();
    }
    /** Turns all of him about a place. @param x, y, z Radians per second about these axes */
    twirl(x: number, y: number, z: number, about: Point): void {
        const { place, speed, spin, isLet, count } = this;
        for (let i = 0; i < count * 3; i += 3) {
            const dx = place[i] - about.x, dy = place[i + 1] - about.y, dz = place[i + 2] - about.z;
            if (isLet[i / 3]) {
                continue;
            }
            speed[i] += y * dz - z * dy;
            speed[i + 1] += z * dx - x * dz;
            speed[i + 2] += x * dy - y * dx;
            spin[i] += x;
            spin[i + 1] += y;
            spin[i + 2] += z;
        }
        this.calm = 0;
    }
    /** Pushes every piece away from a place, those that are close to it harder. @param strength World units per second at this place */
    burst(from: Point, strength: number, reach: number, lift: number): void {
        const { place, speed, spin, count } = this;
        for (let i = 0; i < count * 3; i += 3) {
            const dx = place[i] - from.x, dy = place[i + 1] - from.y, dz = place[i + 2] - from.z, way = Math.hypot(dx, dy, dz) || 1;
            const force = strength * Math.max(0, 1 - way / reach);
            speed[i] += dx / way * force;
            speed[i + 1] += Math.max(0, dy / way) * force + lift * force;
            speed[i + 2] += dz / way * force;
            // What is hit on one side turns.
            spin[i] += dz / way * force / 60;
            spin[i + 2] -= dx / way * force / 60;
        }
        this.calm = 0;
    }
    /** Moving air pulls at every piece of him that is in it: a gust lifts an arm, only a tornado moves the trunk. */
    breathe(air: BodyAir, dt: number): void {
        const { place, speed, ground, surface, thickness, isThere, count, solid: { bones } } = this;
        this.grasp ??= measureGrasp(bones, this.scale);
        let most = 0;
        air.begin();
        for (let i = 0; i < count; i++) {
            if (isThere[i] && surface[i] < place[i * 3 + 1]) {
                most = Math.max(most, air.pull(i, this.grasp[i], place, speed, place[i * 3 + 1] - ground[i * 6 + 1] - thickness[i], thickness[i], bones[i].mass, dt));
            }
        }
        air.even(speed, isThere);
        if (most > RESTLESS) {
            this.calm = 0;
            this.age = Math.min(this.age, TIRED_SECONDS);
        }
    }
    /** Something large comes along and pushes him out of its way in this frame, piece by piece. */
    meet({ x, y, z, dirX, dirZ, vx, vz }: SolidPlace, { front, rear, side, top }: SolidSize): void {
        const { place, planes, thickness, isThere, count } = this;
        for (let i = 0; i < count; i++) {
            const at = i * 3, r = thickness[i], dx = place[at] - x, dz = place[at + 2] - z, height = place[at + 1] - y;
            const along = dx * dirX + dz * dirZ, across = dz * dirX - dx * dirZ, ahead = front + r - along, aside = side + r - Math.abs(across);
            if (!isThere[i] || ahead < 0 || along < -rear - r || aside < 0 || height > top || height < -top) {
                continue;
            }
            const outwards = across < 0 ? -1 : 1, isAhead = ahead < aside, length = isAhead ? Math.hypot(1, SLIP) : 1;
            const forwards = isAhead ? 1 / length : 0, sideways = outwards * (isAhead ? SLIP / length : 1);
            const nx = dirX * forwards - dirZ * sideways, nz = dirZ * forwards + dirX * sideways, way = (isAhead ? ahead : aside) * (isAhead ? forwards : 1);
            planes.set([nx, 0, nz, place[at] * nx + place[at + 2] * nz + way, Math.max(NUDGE, vx * nx + vz * nz)], (i * PLANES + HULL) * PLANE);
            this.calm = 0;
        }
    }
    /** Others lie or fall where he does. In this frame he does not go through them. @param own His pieces */
    crowd(own: Float64Array, others: readonly Solid[]): void {
        const { place, planes, near, isThere, count } = this, found = findClose(own, others, CLOSE);
        this.props.clear();
        for (let i = 0; i < count; i++) {
            const at = i * 3, from = (i * PLANES + FLESH) * PLANE, k = i * PIECE;
            let least = CLOSE, nx = 0, ny = 0, nz = 0;
            near[i] = undefined;
            for (let n = 0; n < found && isThere[i] && own[k + 6]; n++) {
                const { pieces } = closeSolids[n], to = closePieces[n];
                if (isApart(own, k, pieces, to, least)) {
                    continue;
                }
                const way = measureWay(own, k, pieces, to, apart);
                if (way < least) {
                    least = way;
                    near[i] = closeSolids[n];
                    nx = apart[0];
                    ny = apart[1];
                    nz = apart[2];
                }
            }
            if (ny < 0) {
                // Below somebody there is only the ground: the way out is to the side.
                const length = Math.hypot(nx, nz) || 1;
                nx /= length;
                nz /= length;
                ny = 0;
            }
            planes[from] = nx;
            planes[from + 1] = ny;
            planes[from + 2] = nz;
            planes[from + 3] = place[at] * nx + place[at + 1] * ny + place[at + 2] * nz - least;
        }
        closeSolids.length = 0;
    }
    /** Moves one piece of him, by its number. */
    kick(bone: number, x: number, y: number, z: number): void {
        const at = (bone % this.count) * 3;
        this.speed[at] += x;
        this.speed[at + 1] += y;
        this.speed[at + 2] += z;
        this.calm = 0;
    }
    /** His muscles hold him the way he is now, less and less. @param strength Pull per radian, like `SLACK`: 60 gives way, 900 is a board */
    stiffen(strength: number, seconds: number): void {
        this.strength = strength;
        this.seconds = seconds;
    }
    /** A part does not hang on him any more, but it is still there. Without a number that goes for all of them. */
    loosen(part?: number): void {
        this.solid.bones.forEach((bone, i) => {
            if (part === undefined || bone.part === part) {
                this.isHung[i] = 0;
            }
        });
        part !== undefined && this.letGo();
        this.calm = 0;
    }
    /** This part is somewhere else. */
    lose(part: number): void {
        const { solid: { bones }, isThere, isHung } = this;
        bones.forEach((bone, i) => {
            if (bone.part === part) {
                isThere[i] = isHung[i] = 0;
                bones.forEach(({ parent }, child) => parent === i && (isHung[child] = 0));
            }
        });
        this.calm = 0;
    }
    /** He hangs on something by one of his parts, and it takes that part along. Has to be told again in every frame. */
    hook(part: number, { x, y, z }: Point, dt: number): void {
        const { solid: { bones }, place, speed, ease } = this, bone = bones.findIndex((other) => other.part === part), at = bone * 3;
        if (bone < 0 || dt <= 0) {
            return;
        }
        if (this.hooked !== bone) {
            this.unhook();
            this.hooked = bone;
            this.easeOfHook = ease[bone];
            ease[bone] = 0;
        }
        speed[at] = (x - place[at]) / dt;
        speed[at + 1] = (y - place[at + 1]) / dt;
        speed[at + 2] = (z - place[at + 2]) / dt;
        for (let axis = 0; axis < 3; axis++) {
            this.pull[axis] = speed[at + axis];
        }
        this.calm = 0;
    }
    /** It lets go of him. */
    unhook(): void {
        if (this.hooked >= 0) {
            this.ease[this.hooked] = this.easeOfHook;
            this.hooked = -1;
        }
    }
    /** How much he moves, world units per second. */
    get haste(): number {
        return this.fastest();
    }
    /** Speed at which his trunk has hit the ground since somebody asked last. */
    takeHit(): number {
        const { hit } = this;
        this.hit = 0;
        return hit;
    }
    /**
     * @param rate Steps per second. Fewer are enough where many fall at once
     * @returns False as soon as he lies still. If something went wrong with him he stays as he is
     */
    update(dt: number, rate = RATE): boolean {
        dt = Math.min(LONGEST, dt);
        const steps = Math.max(1, Math.ceil(dt * rate - 1e-6)), h = dt / steps, { planes, isStopped, count } = this;
        this.aloft += dt;
        this.feel(dt);
        for (let i = 0; i < count; i++) {
            const at = i * PLANES * PLANE;
            isStopped[i] = 0;
            for (let n = at; n < at + PLANES * PLANE && !isStopped[i]; n += PLANE) {
                isStopped[i] = planes[n] || planes[n + 1] || planes[n + 2] ? 1 : 0;
            }
        }
        // What the joints do by themselves is so weak that once per frame is often enough.
        const strength = this.age < this.seconds ? this.strength * (1 - this.age / this.seconds) : 0, tone = Math.min(0.5, (strength + SLACK) * h * dt);
        for (let i = 0; i < steps; i++) {
            this.age += h;
            this.step(h, i ? 0 : tone);
        }
        for (let i = HULL; i < count * PLANES; i += PLANES) {
            planes[i * PLANE] = planes[i * PLANE + 2] = 0;
        }
        this.relent(dt);
        this.follow();
        // Somewhere it has to end, even if something still pulls at him.
        const still = STILL * (1 + Math.max(0, this.age - TIRED_SECONDS)), haste = this.fastest();
        this.calm = haste < still && (this.isDown || this.isAfloat) ? this.calm + dt : 0;
        this.isBroken = !(haste < ABSURD);
        return !this.isBroken && this.calm < CALM_SECONDS;
    }
    /** Where all parts are, seen from a place. */
    write({ x, y, z }: Point, scale: number, frames: Float32Array): void {
        const { solid: { bones }, skeleton: { parents, pivots, count }, isThere, place, turn, pivot, rigid } = this;
        if (this.isBroken) {
            return;
        }
        written.fill(0);
        for (let i = 0; i < bones.length; i++) {
            if (!isThere[i]) {
                continue;
            }
            const { part, carried } = bones[i], at = part * FRAME, from = i * 3;
            rotate(turn, i * 4, pivot[from], pivot[from + 1], pivot[from + 2], frames, at);
            frames[at] = (frames[at] + place[from] - x) / scale;
            frames[at + 1] = (frames[at + 1] + place[from + 1] - y) / scale;
            frames[at + 2] = (frames[at + 2] + place[from + 2] - z) / scale;
            for (let n = 0; n < 4; n++) {
                frames[at + 3 + n] = turn[i * 4 + n];
            }
            written[part] = 1;
            for (const next of carried) {
                const to = next * FRAME;
                rotate(frames, at + 3, rigid[to], rigid[to + 1], rigid[to + 2], frames, to);
                frames[to] += frames[at];
                frames[to + 1] += frames[at + 1];
                frames[to + 2] += frames[at + 2];
                multiply(frames, at + 3, rigid, to + 3, frames, to + 3);
                written[next] = 1;
            }
        }
        // What is missing is where it would be, for those who ask for the middle of a body.
        for (let part = count - 1; part >= 0; part--) {
            const parent = parents[part];
            if (parent >= 0 && written[part] && !written[parent]) {
                const at = part * FRAME, to = parent * FRAME;
                rotate(frames, at + 3, -pivots[part * 3], -pivots[part * 3 + 1], -pivots[part * 3 + 2], frames, to);
                for (let n = 0; n < FRAME; n++) {
                    frames[to + n] = n < 3 ? frames[to + n] + frames[at + n] : frames[at + n];
                }
                written[parent] = 1;
            }
        }
        for (let part = 0; part < count; part++) {
            const parent = parents[part];
            if (parent >= 0 && !written[part]) {
                const at = parent * FRAME, to = part * FRAME;
                rotate(frames, at + 3, pivots[part * 3], pivots[part * 3 + 1], pivots[part * 3 + 2], frames, to);
                for (let n = 0; n < FRAME; n++) {
                    frames[to + n] = n < 3 ? frames[to + n] + frames[at + n] : frames[at + n];
                }
            }
        }
    }
    /** Takes over how he is. */
    private read({ frames, isMissing, scale, x, y, z }: Posture): void {
        const { solid: { bones, knobs }, skeleton: { pivots }, place, turn, pivot, socket, isThere, isHung, rigid, reach, thickness } = this;
        for (let i = 0; i < bones.length; i++) {
            const { part, carried, parent, middle, mass, swing } = bones[i], at = part * FRAME, to = i * 3;
            isThere[i] = isMissing[part] ? 0 : 1;
            isHung[i] = isThere[i] && parent >= 0 && isThere[parent] ? 1 : 0;
            this.ease[i] = 1 / mass;
            this.easeOfTurn[i] = 1 / (mass * swing * scale * scale);
            for (let n = 0; n < 4; n++) {
                turn[i * 4 + n] = frames[at + 3 + n];
            }
            normalise(turn, i * 4);
            for (let axis = 0; axis < 3; axis++) {
                pivot[to + axis] = -middle[axis] * scale;
                socket[to + axis] = parent < 0 ? 0 : (pivots[part * 3 + axis] - bones[parent].middle[axis]) * scale;
            }
            rotate(turn, i * 4, middle[0] * scale, middle[1] * scale, middle[2] * scale, place, to);
            place[to] += frames[at] * scale + x;
            place[to + 1] += frames[at + 1] * scale + y;
            place[to + 2] += frames[at + 2] * scale + z;
            rigid[at] = rigid[at + 1] = rigid[at + 2] = rigid[at + 3] = rigid[at + 4] = rigid[at + 5] = 0;
            rigid[at + 6] = 1;
            for (const next of carried) {
                const from = next * FRAME;
                rotateBack(frames, at + 3, frames[from] - frames[at], frames[from + 1] - frames[at + 1], frames[from + 2] - frames[at + 2], rigid, from);
                relate(frames, at + 3, frames, from + 3, rigid, from + 3);
            }
            let size = isMissing[part] ? 0 : knobs[part].length;
            for (const other of carried) {
                size += isMissing[other] ? 0 : knobs[other].length;
            }
            const own = new Float64Array(size);
            for (let n = -1, to = 0; n < carried.length; n++) {
                // A part that moves along is where it is right now.
                const other = n < 0 ? part : carried[n], there = other * FRAME, corners = knobs[other];
                for (let k = 0; k < corners.length && !isMissing[other]; k += 4, to += 4) {
                    rotate(rigid, there + 3, corners[k], corners[k + 1], corners[k + 2], arm, 0);
                    for (let axis = 0; axis < 3; axis++) {
                        own[to + axis] = (arm[axis] + rigid[there + axis] - middle[axis]) * scale;
                    }
                    own[to + 3] = corners[k + 3] * scale;
                    reach[i] = Math.max(reach[i], Math.hypot(own[to], own[to + 1], own[to + 2]) + own[to + 3]);
                    thickness[i] = Math.max(thickness[i], own[to + 3]);
                }
            }
            this.knobs.push(own);
            this.bumps.push(new Float64Array(size / 4));
        }
        bones.forEach(({ parent, joint }, i) => {
            if (isHung[i]) {
                // A rifle that he has let go of lies somewhere else.
                isHung[i] = this.measureGap(i, parent) < TORN ? 1 : 0;
                this.readJoint(i, joint);
            }
        });
        this.letGo();
        this.wasFree.fill(0);
    }
    /** Finds out what does not hang on his trunk any more, if he has one: a rifle, or the hand that holds it. */
    private letGo(): void {
        const { solid: { bones }, count, isThere, isHung, isLet, hasTrunk } = this;
        for (let i = 0; i < count; i++) {
            let top = i;
            while (!bones[top].isTrunk && isHung[top]) {
                top = bones[top].parent;
            }
            isLet[i] = isThere[i] && hasTrunk && !bones[top].isTrunk ? 1 : 0;
        }
    }
    /** Where a joint begins. It may be bent further than it should be, and gives that back bit by bit. */
    private readJoint(i: number, { x, z, twist, hinge }: Joint): void {
        const { limits, goal, turn, excess, parent, side: { [i]: side } } = this, at = i * 5;
        relate(turn, parent[i] * 4, turn, i * 4, bent, 0);
        measureBend(bent[0], bent[1], bent[2], bent[3]);
        goal.set(angles, i * 3);
        if (hinge) {
            // Models do not twist their limbs, so a knee may bend to any side. It goes on that way.
            const length = Math.hypot(angles[0], angles[2]), isBent = length > 0.25;
            limits.set([isBent ? angles[0] / length : 0, isBent ? angles[2] / length : Math.sign(hinge), Math.abs(hinge), -1, twist], at);
        }
        else {
            limits.set([Math.min(x[0] * side, x[1] * side), Math.max(x[0] * side, x[1] * side), z[0], z[1], twist], at);
        }
        excess[i] = this.clamp(i);
    }
    /** World units between both sides of a joint. */
    private measureGap(i: number, parent: number): number {
        const { place, turn, pivot, socket } = this, c = i * 3, p = parent * 3;
        rotate(turn, parent * 4, socket[c], socket[c + 1], socket[c + 2], arm, 0);
        rotate(turn, i * 4, pivot[c], pivot[c + 1], pivot[c + 2], other, 0);
        return Math.hypot(place[c] + other[0] - place[p] - arm[0], place[c + 1] + other[1] - place[p + 1] - arm[1], place[c + 2] + other[2] - place[p + 2] - arm[2]);
    }
    /** Joints forget how he held himself. */
    private relent(dt: number): void {
        const { solid: { bones }, limits, goal, side, count } = this, share = this.age > this.seconds ? 1 - Math.exp(-3 * dt) : 0;
        for (let i = 0; i < count && share; i++) {
            const { joint: { hinge, rest } } = bones[i], at = i * 5, to = i * 3;
            goal[to] += ((hinge ? limits[at] * Math.abs(rest[1]) : rest[0] * side[i]) - goal[to]) * share;
            goal[to + 1] -= goal[to + 1] * share;
            goal[to + 2] += ((hinge ? limits[at + 1] * Math.abs(rest[1]) : rest[1]) - goal[to + 2]) * share;
        }
    }
    /** Brings all limbs to their right length without setting them in motion. */
    private fit(): void {
        for (let round = 0; round < FITTING; round++) {
            for (let i = 0; i < this.count; i++) {
                this.isHung[i] && this.hold(i);
            }
        }
    }
    /** Looks at the ground, the water and the walls around every piece, once per frame. What lies still keeps what it has seen for a moment. */
    private feel(dt: number): void {
        const { world, place, spin, count, isThere, ground, grip, surface, free, wasFree, reach, slope, highest, looked, turned, unseen } = this;
        world.begin?.();
        for (let i = 0; i < count; i++) {
            if (!isThere[i]) {
                continue;
            }
            const at = i * 3, y = place[at + 1];
            turned[i] += Math.sqrt(spin[at] * spin[at] + spin[at + 1] * spin[at + 1] + spin[at + 2] * spin[at + 2]) * reach[i] * dt;
            if (!world.begin && unseen[i] < LOOKING && Math.abs(place[at] - looked[at]) + Math.abs(y - looked[at + 1]) + Math.abs(place[at + 2] - looked[at + 2]) + turned[i] < NEARLY) {
                unseen[i]++;
                continue;
            }
            looked[at] = place[at];
            looked[at + 1] = y;
            looked[at + 2] = place[at + 2];
            turned[i] = 0;
            let floor = world.floorY(place[at], place[at + 2], y), isAwash = world.isAwash(place[at], place[at + 2], y);
            // Whoever dives has no wall above him.
            const isWalled = world.roofY(place[at], place[at + 2]) > y + 8 || (floor > y + WALL && !isAwash);
            // Whoever is pushed by a wall looks again in the next frame. The others do not all look in the same one.
            unseen[i] = isWalled ? LOOKING : i % 3;
            if (!isWalled) {
                wasFree[i] = 1;
                free[i * 2] = place[at];
                free[i * 2 + 1] = place[at + 2];
            }
            this.lean(i, isWalled && !!wasFree[i]);
            let x = place[at], z = place[at + 2];
            if (isWalled && wasFree[i]) {
                x = free[i * 2];
                z = free[i * 2 + 1];
                floor = world.floorY(x, z, y);
                isAwash = world.isAwash(x, z, y);
            }
            if (isAwash) {
                surface[i] = floor - WATER_DROP;
                floor = NOWHERE;
            }
            else {
                const depth = world.poolDepth(x, z, y);
                surface[i] = depth > 0 ? floor + depth : NOWHERE;
            }
            slope.x = slope.y = 0;
            highest[i] = reach[i];
            if (y - floor < HIGH + reach[i]) {
                spot.x = x;
                spot.y = floor;
                spot.z = z;
                measureSlope(world, spot, slope);
                grip[i] = GRIP[world.surfaceAt(x, z, y)] ?? USUAL_GRIP;
                this.sound(i, x, floor, z);
                this.hang(i, x, floor, z);
                const { [i]: bumps } = this.bumps;
                for (let k = 0; k < bumps.length; k++) {
                    highest[i] = Math.max(highest[i], reach[i] + bumps[k]);
                }
            }
            ground[i * 6] = x;
            ground[i * 6 + 1] = floor;
            ground[i * 6 + 2] = z;
            ground[i * 6 + 3] = slope.x;
            ground[i * 6 + 4] = slope.y;
            ground[i * 6 + 5] = 1 / Math.sqrt(slope.x * slope.x + 1 + slope.y * slope.y);
        }
    }
    /** Finds the ground below the round corners of a bone, compared to the plane through a place on it. */
    private sound(i: number, x: number, floor: number, z: number): void {
        const { world, place, turn, knobs: { [i]: knobs }, bumps: { [i]: bumps }, slope } = this, at = i * 3;
        for (let k = 0; k < bumps.length; k++) {
            rotate(turn, i * 4, knobs[k * 4], knobs[k * 4 + 1], knobs[k * 4 + 2], arm, 0);
            const kx = place[at] + arm[0], kz = place[at + 2] + arm[2];
            const bump = world.floorY(kx, kz, place[at + 1] + arm[1]) - floor - slope.x * (kx - x) - slope.y * (kz - z);
            // A wall does not lift him.
            bumps[k] = bump < WALL ? bump : 0;
        }
    }
    /** A limb that hangs over an edge slips off: the edge pushes it to the outside, the more the steeper it hangs. */
    private hang(i: number, x: number, floor: number, z: number): void {
        const { place, turn, knobs: { [i]: knobs }, bumps: { [i]: bumps }, slope } = this, at = i * 3;
        let out = 0, outX = 0, outZ = 0, down = 0;
        for (let k = 0; k < bumps.length; k++) {
            if (bumps[k] < -WALL) {
                rotate(turn, i * 4, knobs[k * 4], knobs[k * 4 + 1], knobs[k * 4 + 2], arm, 0);
                outX += arm[0];
                outZ += arm[2];
                down -= arm[1];
                out++;
            }
        }
        const way = Math.hypot(outX, outZ), steepness = Math.min(STEEPEST, down / (way || 1));
        if (out && out < bumps.length && place[at + 1] > floor - WALL && steepness > 0) {
            const { x: wasX, y: wasZ } = slope;
            slope.x -= outX / way * steepness;
            slope.y -= outZ / way * steepness;
            // Only the direction changes, the ground stays where it is.
            for (let k = 0; k < bumps.length; k++) {
                rotate(turn, i * 4, knobs[k * 4], knobs[k * 4 + 1], knobs[k * 4 + 2], arm, 0);
                bumps[k] += (wasX - slope.x) * (place[at] + arm[0] - x) + (wasZ - slope.y) * (place[at + 2] + arm[2] - z);
            }
        }
    }
    private isInWall(x: number, z: number, y: number): boolean {
        const { world } = this;
        // Whoever dives has no wall above him.
        return world.roofY(x, z) > y + 8 || (world.floorY(x, z, y) > y + WALL && !world.isAwash(x, z, y));
    }
    /** @returns The bone next to this one that has no rock around it at the same height, -1 if there is none */
    private findOutside(i: number): number {
        const { place, count, isThere } = this, x = place[i * 3], y = place[i * 3 + 1], z = place[i * 3 + 2];
        let near = -1, least = Infinity;
        for (let n = 0; n < count; n++) {
            const nx = place[n * 3], nz = place[n * 3 + 2], way = Math.hypot(nx - x, nz - z);
            if (isThere[n] && way < least && !this.isInWall(nx, nz, y)) {
                near = n;
                least = way;
            }
        }
        return near;
    }
    /** Puts up a plane where the wall stands that a bone has come into, or takes it away. */
    private lean(i: number, isWalled: boolean): void {
        const { place, planes, free } = this, y = place[i * 3 + 1], at = (i * PLANES + STONE) * PLANE;
        if (!isWalled) {
            planes[at] = planes[at + 2] = 0;
            return;
        }
        if (this.isInWall(free[i * 2], free[i * 2 + 1], y)) {
            // He hangs over an edge, and this went into the rock from above. The way out is where the rest of him is.
            const near = this.findOutside(i);
            if (near < 0) {
                planes[at] = planes[at + 2] = 0;
                return;
            }
            free[i * 2] = place[near * 3];
            free[i * 2 + 1] = place[near * 3 + 2];
        }
        let fx = free[i * 2], fz = free[i * 2 + 1], x = place[i * 3], z = place[i * 3 + 2];
        for (let round = 0; round < NARROWING; round++) {
            const mx = (fx + x) / 2, mz = (fz + z) / 2;
            if (this.isInWall(mx, mz, y)) {
                x = mx;
                z = mz;
            }
            else {
                fx = mx;
                fz = mz;
            }
        }
        // Walls run along the cells most of the time: he slides along them.
        let nx = this.isInWall(fx, place[i * 3 + 2], y) ? 0 : free[i * 2] - place[i * 3], nz = this.isInWall(place[i * 3], fz, y) ? 0 : free[i * 2 + 1] - place[i * 3 + 2];
        if (!nx === !nz) {
            nx = free[i * 2] - place[i * 3];
            nz = free[i * 2 + 1] - place[i * 3 + 2];
        }
        const length = Math.hypot(nx, nz) || 1;
        planes[at] = nx / length;
        planes[at + 2] = nz / length;
        planes[at + 3] = (fx * nx + fz * nz) / length;
        free[i * 2] = fx;
        free[i * 2 + 1] = fz;
    }
    /** @param tone Share of the way that the joints go by themselves to how he holds himself, 0 = not in this step */
    private step(h: number, tone: number): void {
        const { count, place, turn, speed, spin, lastPlace, lastTurn, parent, isTrunk, isThere, isHung, isStopped, touches, surface, thickness, slack, current, easeOfTurn } = this;
        const tired = Math.max(0, this.age - TIRED_SECONDS) * 0.8;
        lastPlace.set(place);
        lastTurn.set(turn);
        for (let i = 0; i < count; i++) {
            if (!isThere[i]) {
                continue;
            }
            const at = i * 3, wet = surface[i] === NOWHERE ? 0 : Math.min(1, Math.max(0, (surface[i] - place[at + 1]) / thickness[i] / 2 + 0.5));
            speed[at + 1] -= GRAVITY * (1 - wet * (isTrunk[i] ? LIFT : LIMB_LIFT)) * h;
            if (wet) {
                const along = 1 - WATER_DRAG * wet * h, turning = 1 - WATER_SPIN * wet * h;
                speed[at] = current.x + (speed[at] - current.x) * along;
                speed[at + 1] *= 1 - WATER_BRAKE * wet * h;
                speed[at + 2] = current.z + (speed[at + 2] - current.z) * along;
                spin[at] *= turning;
                spin[at + 1] *= turning;
                spin[at + 2] *= turning;
            }
            place[at] += speed[at] * h;
            place[at + 1] += speed[at + 1] * h;
            place[at + 2] += speed[at + 2] * h;
            turnBy(turn, i * 4, spin[at] * h, spin[at + 1] * h, spin[at + 2] * h);
        }
        for (let axis = 0; axis < 3 && this.hooked >= 0; axis++) {
            place[this.hooked * 3 + axis] = lastPlace[this.hooked * 3 + axis] + this.pull[axis] * h;
        }
        for (let i = 1; i < count; i++) {
            if (isHung[i]) {
                if (tone || slack[i] <= 0) {
                    this.bend(i, tone, h);
                }
                this.hold(i);
            }
        }
        for (let i = 0; i < count; i++) {
            if (isThere[i]) {
                this.touch(i, h);
                if (isStopped[i]) {
                    this.stop(i, STONE, h);
                    this.stop(i, HULL, h);
                    this.stop(i, FLESH, h);
                }
            }
        }
        // Where the ground pushes against a joint both have to agree, and the ground has the last word.
        for (let i = 1; i < count; i++) {
            if (isHung[i] && (touches[i] || touches[parent[i]])) {
                this.hold(i);
            }
        }
        for (let i = 0; i < count; i++) {
            if (touches[i]) {
                this.touch(i, h);
                touches[i] = 1;
            }
        }
        const slower = 1 - (AIR + tired) * h, calmer = 1 - (AIR_SPIN + tired) * h;
        for (let i = 0; i < count; i++) {
            if (!isThere[i]) {
                continue;
            }
            const at = i * 3, q = i * 4;
            speed[at] = (place[at] - lastPlace[at]) / h * slower;
            speed[at + 1] = (place[at + 1] - lastPlace[at + 1]) / h * slower;
            speed[at + 2] = (place[at + 2] - lastPlace[at + 2]) / h * slower;
            // Many small turns have made it a little longer than 1. Once per step is often enough to mend that.
            const long = (3 - turn[q] * turn[q] - turn[q + 1] * turn[q + 1] - turn[q + 2] * turn[q + 2] - turn[q + 3] * turn[q + 3]) / 2;
            const ax = turn[q] *= long, ay = turn[q + 1] *= long, az = turn[q + 2] *= long, aw = turn[q + 3] *= long;
            const bx = -lastTurn[q], by = -lastTurn[q + 1], bz = -lastTurn[q + 2], bw = lastTurn[q + 3];
            const rate = (aw * bw - ax * bx - ay * by - az * bz < 0 ? -2 : 2) / h * (touches[i] ? calmer - ROLLING_DRAG * h : calmer);
            spin[at] = (aw * bx + ax * bw + ay * bz - az * by) * rate;
            spin[at + 1] = (aw * by - ax * bz + ay * bw + az * bx) * rate;
            spin[at + 2] = (aw * bz + ax * by - ay * bx + az * bw) * rate;
        }
        for (let i = 1; i < count; i++) {
            if (isHung[i]) {
                // Joints are not oiled.
                const a = parent[i], c = i * 3, p = a * 3, share = JOINT_DRAG * h / (easeOfTurn[a] + easeOfTurn[i]), own = share * easeOfTurn[i], others = share * easeOfTurn[a];
                const x = spin[c] - spin[p], y = spin[c + 1] - spin[p + 1], z = spin[c + 2] - spin[p + 2];
                spin[c] -= x * own;
                spin[c + 1] -= y * own;
                spin[c + 2] -= z * own;
                spin[p] += x * others;
                spin[p + 1] += y * others;
                spin[p + 2] += z * others;
                slack[i] -= Math.sqrt(x * x + y * y + z * z) * h * WARY;
            }
        }
    }
    /** Finds how a joint can be bent that is closest to `angles`, and puts it into `allowed`. @returns Radians between them */
    private clamp(i: number): number {
        const { limits, slack } = this, at = i * 5, most = limits[at + 4], x = angles[0], twist = angles[1], z = angles[2];
        let room: number;
        if (limits[at + 3] < 0 && limits[at + 2] > 0) {
            const hx = limits[at], hz = limits[at + 1], bend = x * hx + z * hz, lean = z * hx - x * hz;
            const along = Math.min(limits[at + 2], Math.max(0, bend)), aside = Math.min(PLAY, Math.max(-PLAY, lean));
            allowed[0] = along * hx - aside * hz;
            allowed[2] = along * hz + aside * hx;
            room = Math.min(bend, limits[at + 2] - bend, PLAY - Math.abs(lean));
        }
        else {
            allowed[0] = Math.min(limits[at + 1], Math.max(limits[at], x));
            allowed[2] = Math.min(limits[at + 3], Math.max(limits[at + 2], z));
            room = Math.min(x - limits[at], limits[at + 1] - x, z - limits[at + 2], limits[at + 3] - z);
        }
        allowed[1] = Math.min(most, Math.max(-most, twist));
        slack[i] = Math.min(room, most - Math.abs(twist));
        return Math.abs(allowed[0] - x) + Math.abs(allowed[1] - twist) + Math.abs(allowed[2] - z);
    }
    /** Keeps a joint within what is possible. @param tone Share of the way to how he holds himself */
    private bend(i: number, tone: number, h: number): void {
        const { turn, goal, excess, parent } = this, a = parent[i], p = a * 4, c = i * 4;
        const px = turn[p], py = turn[p + 1], pz = turn[p + 2], pw = turn[p + 3], cx = turn[c], cy = turn[c + 1], cz = turn[c + 2], cw = turn[c + 3];
        // The turn of the limb as the part sees it on which it hangs.
        const bx = pw * cx - px * cw - py * cz + pz * cy, by = pw * cy + px * cz - py * cw - pz * cx;
        const bz = pw * cz - px * cy + py * cx - pz * cw, bw = pw * cw + px * cx + py * cy + pz * cz;
        measureBend(bx, by, bz, bw);
        const over = this.clamp(i), more = over - excess[i], isX = angles[0], isTwist = angles[1], isZ = angles[2];
        // What goes too far right now is stopped, what was too far already comes back, and not faster and faster.
        const share = over > 1e-6 ? Math.min(1, Math.max(0, (more < FLIP ? Math.min(more, STOP * h) : 0) + RELENTING * h) / over) : 0;
        excess[i] = over * (1 - share);
        const x = isX + (allowed[0] - isX) * share + (goal[i * 3] - isX) * tone;
        const twist = isTwist + (allowed[1] - isTwist) * share + (goal[i * 3 + 1] - isTwist) * tone;
        const z = isZ + (allowed[2] - isZ) * share + (goal[i * 3 + 2] - isZ) * tone;
        if (Math.abs(x - isX) + Math.abs(z - isZ) + Math.abs(twist - isTwist) < 1e-6) {
            return;
        }
        // The turn that is wanted, and from it the one that is missing.
        const swing = Math.sqrt(x * x + z * z), sin = swing > 1e-6 ? Math.sin(swing / 2) / swing : 0.5, cos = Math.cos(swing / 2), ts = Math.sin(twist / 2), tc = Math.cos(twist / 2);
        const wx = x * sin * tc - z * sin * ts, wy = cos * ts, wz = z * sin * tc + x * sin * ts, ww = cos * tc;
        const mx = ww * -bx + wx * bw + wy * -bz + wz * by, my = ww * -by + wx * bz + wy * bw + wz * -bx;
        const mz = ww * -bz + wx * -by + wy * bx + wz * bw, mw = ww * bw + wx * bx + wy * by + wz * bz;
        const side = mw < 0 ? -2 : 2, angle = Math.sqrt(mx * mx + my * my + mz * mz) * 2;
        if (angle < 1e-7) {
            return;
        }
        rotate(turn, p, mx * side, my * side, mz * side, axis, 0);
        this.turnBoth(i, a, angle);
    }
    /**
     * Turns both sides of a joint against each other about `axis`, whose length is the angle. The joint stays together,
     * and nothing outside feels it: together they neither move nor turn.
     */
    private turnBoth(i: number, a: number, angle: number): void {
        const { place, turn, pivot, socket, ease, easeOfTurn } = this, p = a * 3, c = i * 3;
        const nx = axis[0] / angle, ny = axis[1] / angle, nz = axis[2] / angle;
        rotate(turn, a * 4, socket[c], socket[c + 1], socket[c + 2], arm, 0);
        rotate(turn, i * 4, pivot[c], pivot[c + 1], pivot[c + 2], other, 0);
        const alongA = arm[0] * nx + arm[1] * ny + arm[2] * nz, alongC = other[0] * nx + other[1] * ny + other[2] * nz;
        const both = arm[0] * other[0] + arm[1] * other[1] + arm[2] * other[2] - alongA * alongC, mass = 1 / (ease[a] + ease[i]);
        const ownA = 1 / easeOfTurn[a] + mass * (arm[0] * arm[0] + arm[1] * arm[1] + arm[2] * arm[2] - alongA * alongA - both);
        const ownC = 1 / easeOfTurn[i] + mass * (other[0] * other[0] + other[1] * other[1] + other[2] * other[2] - alongC * alongC - both);
        const share = ownA / (ownA + ownC), rest = share - 1;
        turnBy(turn, i * 4, axis[0] * share, axis[1] * share, axis[2] * share);
        turnBy(turn, a * 4, axis[0] * rest, axis[1] * rest, axis[2] * rest);
        rotate(turn, a * 4, socket[c], socket[c + 1], socket[c + 2], moved, 0);
        rotate(turn, i * 4, pivot[c], pivot[c + 1], pivot[c + 2], moved, 3);
        const left = ease[a] * mass, right = ease[i] * mass;
        for (let n = 0; n < 3; n++) {
            // How far their middles go away from each other while the joint stays where it is.
            const way = other[n] - moved[n + 3] - arm[n] + moved[n];
            place[p + n] -= way * left;
            place[c + n] += way * right;
        }
    }
    /** Both sides of a joint are at the same place. */
    private hold(i: number): void {
        const { place, turn, pivot, socket, ease, easeOfTurn, parent } = this, a = parent[i], p = a * 3, c = i * 3, pq = a * 4, cq = i * 4;
        const px = turn[pq], py = turn[pq + 1], pz = turn[pq + 2], pw = turn[pq + 3], cx = turn[cq], cy = turn[cq + 1], cz = turn[cq + 2], cw = turn[cq + 3];
        // Both ways from the middles to the joint, turned like the bones.
        const sx = socket[c], sy = socket[c + 1], sz = socket[c + 2], ox = pivot[c], oy = pivot[c + 1], oz = pivot[c + 2];
        const ux = 2 * (py * sz - pz * sy), uy = 2 * (pz * sx - px * sz), uz = 2 * (px * sy - py * sx);
        const vx = 2 * (cy * oz - cz * oy), vy = 2 * (cz * ox - cx * oz), vz = 2 * (cx * oy - cy * ox);
        const armX = sx + pw * ux + py * uz - pz * uy, armY = sy + pw * uy + pz * ux - px * uz, armZ = sz + pw * uz + px * uy - py * ux;
        const otherX = ox + cw * vx + cy * vz - cz * vy, otherY = oy + cw * vy + cz * vx - cx * vz, otherZ = oz + cw * vz + cx * vy - cy * vx;
        let x = place[c] + otherX - place[p] - armX, y = place[c + 1] + otherY - place[p + 1] - armY, z = place[c + 2] + otherZ - place[p + 2] - armZ;
        const gap = Math.sqrt(x * x + y * y + z * z);
        if (gap < 1e-7) {
            return;
        }
        x /= gap;
        y /= gap;
        z /= gap;
        const ax = armY * z - armZ * y, ay = armZ * x - armX * z, az = armX * y - armY * x;
        const bx = otherY * z - otherZ * y, by = otherZ * x - otherX * z, bz = otherX * y - otherY * x;
        const force = gap / (ease[a] + ease[i] + easeOfTurn[a] * (ax * ax + ay * ay + az * az) + easeOfTurn[i] * (bx * bx + by * by + bz * bz));
        const pull = force * ease[a], push = force * ease[i], left = force * easeOfTurn[a] / 2, right = -force * easeOfTurn[i] / 2;
        place[p] += x * pull;
        place[p + 1] += y * pull;
        place[p + 2] += z * pull;
        place[c] -= x * push;
        place[c + 1] -= y * push;
        place[c + 2] -= z * push;
        const lx = ax * left, ly = ay * left, lz = az * left, rx = bx * right, ry = by * right, rz = bz * right;
        turn[pq] = px + lx * pw + ly * pz - lz * py;
        turn[pq + 1] = py + ly * pw + lz * px - lx * pz;
        turn[pq + 2] = pz + lz * pw + lx * py - ly * px;
        turn[pq + 3] = pw - lx * px - ly * py - lz * pz;
        turn[cq] = cx + rx * cw + ry * cz - rz * cy;
        turn[cq + 1] = cy + ry * cw + rz * cx - rx * cz;
        turn[cq + 2] = cz + rz * cw + rx * cy - ry * cx;
        turn[cq + 3] = cw - rx * cx - ry * cy - rz * cz;
    }
    /** Nothing goes through a plane. */
    private stop(i: number, which: number, h: number): void {
        const { place, lastPlace, planes, touches, near } = this, from = (i * PLANES + which) * PLANE, at = i * 3;
        const nx = planes[from], ny = planes[from + 1], nz = planes[from + 2];
        if (!nx && !ny && !nz) {
            return;
        }
        planes[from + 3] += planes[from + 4] * h;
        const depth = planes[from + 3] - place[at] * nx - place[at + 1] * ny - place[at + 2] * nz;
        if (depth <= 0) {
            return;
        }
        const mx = place[at] - lastPlace[at], my = place[at + 1] - lastPlace[at + 1], mz = place[at + 2] - lastPlace[at + 2], out = mx * nx + my * ny + mz * nz;
        const way = Math.min(depth, Math.max(0, planes[from + 4] * h - out + (which === FLESH ? PARTING : YIELDING) * h));
        place[at] += nx * way;
        place[at + 1] += ny * way;
        place[at + 2] += nz * way;
        const other = near[i];
        if (which === FLESH && ny > LYING && other) {
            const sx = mx - nx * out, sy = my - ny * out, sz = mz - nz * out, hold = Math.min(1, FLESH_GRIP * way / (Math.sqrt(sx * sx + sy * sy + sz * sz) || 1));
            place[at] -= sx * hold;
            place[at + 1] -= sy * hold;
            place[at + 2] -= sz * hold;
            touches[i] = 1;
            this.props.add(other);
        }
    }
    /** Nothing goes into the ground, and what lies on it does not slide for nothing. */
    private touch(i: number, h: number): void {
        const { place, turn, lastPlace, lastTurn, spin, speed, ground, grip, ease, easeOfTurn, touches, isTrunk } = this;
        const at = i * 3, g = i * 6, q = i * 4;
        const rx = ground[g + 3], rz = ground[g + 4], ny = ground[g + 5], nx = -rx * ny, nz = -rz * ny;
        let height = (place[at + 1] - ground[g + 1] - rx * (place[at] - ground[g]) - rz * (place[at + 2] - ground[g + 2])) * ny;
        touches[i] = 0;
        if (height > this.highest[i]) {
            return;
        }
        const { knobs: { [i]: knobs }, bumps: { [i]: bumps } } = this, free = ease[i], loose = easeOfTurn[i];
        // The way up as the bone sees it. That tells how deep every corner is without turning them all.
        rotateBack(turn, q, nx, ny, nz, up, 0);
        for (let k = 0; k < knobs.length; k += 4) {
            const radius = knobs[k + 3], depth = radius + bumps[k >> 2] * ny - height - knobs[k] * up[0] - knobs[k + 1] * up[1] - knobs[k + 2] * up[2];
            if (depth <= 0) {
                continue;
            }
            touches[i] = 1;
            rotate(turn, q, knobs[k], knobs[k + 1], knobs[k + 2], arm, 0);
            rotate(lastTurn, q, knobs[k], knobs[k + 1], knobs[k + 2], other, 0);
            const mx = place[at] + arm[0] - lastPlace[at] - other[0], my = place[at + 1] + arm[1] - lastPlace[at + 1] - other[1], mz = place[at + 2] + arm[2] - lastPlace[at + 2] - other[2];
            const into = mx * nx + my * ny + mz * nz;
            // From the middle to where it touches.
            const cx = arm[0] - nx * radius, cy = arm[1] - ny * radius, cz = arm[2] - nz * radius;
            const ax = cy * nz - cz * ny, ay = cz * nx - cx * nz, az = cx * ny - cy * nx;
            const force = Math.min(depth, Math.max(0, RISING * h - into)) / (free + loose * (ax * ax + ay * ay + az * az));
            if (!force) {
                continue;
            }
            let px = nx * force, py = ny * force, pz = nz * force, tx = ax * force, ty = ay * force, tz = az * force;
            // How the lowest point of the round corner moves along the ground.
            const wx = spin[at] * h * radius, wy = spin[at + 1] * h * radius, wz = spin[at + 2] * h * radius;
            let sx = mx - nx * into - (wy * nz - wz * ny), sy = my - ny * into - (wz * nx - wx * nz), sz = mz - nz * into - (wx * ny - wy * nx);
            const slip = Math.sqrt(sx * sx + sy * sy + sz * sz);
            if (slip >= 1e-7) {
                sx /= slip;
                sy /= slip;
                sz /= slip;
                const bx = cy * sz - cz * sy, by = cz * sx - cx * sz, bz = cx * sy - cy * sx;
                const hold = -Math.min(slip / (free + loose * (bx * bx + by * by + bz * bz)), grip[i] * force);
                px += sx * hold;
                py += sy * hold;
                pz += sz * hold;
                tx += bx * hold;
                ty += by * hold;
                tz += bz * hold;
            }
            place[at] += px * free;
            place[at + 1] += py * free;
            place[at + 2] += pz * free;
            turnBy(turn, q, tx * loose, ty * loose, tz * loose);
            height = (place[at + 1] - ground[g + 1] - rx * (place[at] - ground[g]) - rz * (place[at + 2] - ground[g + 2])) * ny;
            rotateBack(turn, q, nx, ny, nz, up, 0);
        }
        if (touches[i] && isTrunk[i]) {
            this.hit = Math.max(this.hit, -(speed[at] * nx + speed[at + 1] * ny + speed[at + 2] * nz));
        }
    }
    /** Where he is now, and whether he lies on something. */
    private follow(): void {
        const { isTrunk, isThere, place, count, middle, touches, surface, world } = this;
        let isAfloat = false, isDown = false, isOnTrunk = false;
        this.weigh();
        for (let i = 0; i < count; i++) {
            isDown ||= !!touches[i];
            isOnTrunk ||= !!touches[i] && !!isTrunk[i];
            isAfloat ||= !!isThere[i] && !!isTrunk[i] && surface[i] > place[i * 3 + 1];
        }
        this.isDown = isDown;
        this.isAfloat = isAfloat;
        this.hasLanded ||= this.aloft > TAKE_OFF && (isOnTrunk || isAfloat || (isDown && !this.hasTrunk));
        this.floor = findBed(world, middle.x, middle.z, middle.y);
    }
    /** Of a pair of legs nothing hits the ground with a thud. */
    private get hasTrunk(): boolean {
        return this.solid.bones.some(({ isTrunk }, i) => isTrunk && !!this.isThere[i]);
    }
    /** Where the middle of his trunk is, and how it moves. */
    private weigh(): void {
        const { solid: { bones }, isTrunk, isThere, place, speed, count, middle, way } = this;
        let mass = 0;
        middle.x = middle.y = middle.z = way.x = way.y = way.z = 0;
        // Without a trunk the first piece that is there has to do.
        for (let round = 0; round < 2; round++) {
            for (let i = 0; i < count && (!round || !mass); i++) {
                if (isThere[i] && (round || isTrunk[i])) {
                    const own = bones[i].mass, at = i * 3;
                    mass += own;
                    middle.x += place[at] * own;
                    middle.y += place[at + 1] * own;
                    middle.z += place[at + 2] * own;
                    way.x += speed[at] * own;
                    way.y += speed[at + 1] * own;
                    way.z += speed[at + 2] * own;
                }
            }
        }
        mass ||= 1;
        middle.x /= mass;
        middle.y /= mass;
        middle.z /= mass;
        way.x /= mass;
        way.y /= mass;
        way.z /= mass;
    }
    private fastest(): number {
        const { speed, spin, isThere, count, current, isAfloat } = this;
        let most = 0;
        for (let i = 0; i < count; i++) {
            if (isThere[i]) {
                const at = i * 3, x = speed[at] - (isAfloat ? current.x : 0), y = speed[at + 1], z = speed[at + 2] - (isAfloat ? current.z : 0);
                most = Math.max(most, x * x + y * y + z * z, (spin[at] * spin[at] + spin[at + 1] * spin[at + 1] + spin[at + 2] * spin[at + 2]) * LEVER * LEVER);
            }
        }
        return Math.sqrt(most);
    }
    /** For tests: how far joints are apart, and how deep something is in the ground. */
    get strain(): { gap: number; depth: number } {
        const { count, isHung, isThere, place, turn, solid: { bones }, knobs, world } = this;
        let gap = 0, depth = 0;
        for (let i = 0; i < count; i++) {
            const c = i * 3;
            if (isHung[i]) {
                gap = Math.max(gap, this.measureGap(i, bones[i].parent));
            }
            for (let k = 0; k < knobs[i].length && isThere[i]; k += 4) {
                rotate(turn, i * 4, knobs[i][k], knobs[i][k + 1], knobs[i][k + 2], arm, 0);
                const [x, y, z] = [0, 1, 2].map((axis) => place[c + axis] + arm[axis]);
                depth = Math.max(depth, world.floorY(x, z, y) + knobs[i][k + 3] - y);
            }
        }
        return { gap, depth };
    }
}
/** Numbers of a plane, and which ones a bone has. */
const PLANE = 5;
const PLANES = 3;
const STONE = 0;
const HULL = 1;
const FLESH = 2;
/** World units from the middle of a piece to its ends. */
const LEVER = 12;
/** Radians and world units per second: nobody moves faster than this by himself. */
const MOST_SPIN = 14;
const MOST_SPEED = 700;
/** Nothing is that fast. */
const ABSURD = 20000;
/** World units: what is so far from its joint does not belong to him any more. */
const TORN = 14;
const arm = new Float64Array(3);
const other = new Float64Array(3);
const bent = new Float64Array(4);
const back = new Float64Array(4);
const axis = new Float64Array(3);
const moved = new Float64Array(6);
const apart = new Float64Array(3);
const up = new Float64Array(3);
const spot: Point = { x: 0, y: 0, z: 0 };
/** Of a joint: how far it is bent about x, twisted about y and bent about z, and the closest to it that is possible. */
const angles = new Float64Array(3);
const allowed = new Float64Array(3);
const written = new Uint8Array(64);
function conjugate(q: Float32Array | Float64Array, i: number, out: Float64Array): void {
    out[0] = -q[i];
    out[1] = -q[i + 1];
    out[2] = -q[i + 2];
    out[3] = q[i + 3];
}
/** Turns something a little more. That makes it a little longer than 1, see `step`. @param x, y, z Axis whose length is the angle */
function turnBy(q: Float64Array, i: number, x: number, y: number, z: number): void {
    const qx = q[i], qy = q[i + 1], qz = q[i + 2], qw = q[i + 3];
    q[i] = qx + (x * qw + y * qz - z * qy) / 2;
    q[i + 1] = qy + (y * qw + z * qx - x * qz) / 2;
    q[i + 2] = qz + (z * qw + x * qy - y * qx) / 2;
    q[i + 3] = qw - (x * qx + y * qy + z * qz) / 2;
}
/** Splits a turn into a twist about y and a swing about an axis that is across it. */
function measureBend(x: number, y: number, z: number, w: number): void {
    if (w < 0) {
        x = -x;
        y = -y;
        z = -z;
        w = -w;
    }
    const length = Math.sqrt(y * y + w * w);
    if (length < 1e-6) {
        // Half a turn: one cannot say how it is twisted.
        angles[0] = x * Math.PI;
        angles[1] = 0;
        angles[2] = z * Math.PI;
        return;
    }
    const ty = y / length, tw = w / length, sx = x * tw + z * ty, sz = z * tw - x * ty, sin = Math.sqrt(sx * sx + sz * sz);
    const share = sin > 1e-6 ? 2 * Math.atan2(sin, length) / sin : 2;
    angles[0] = sx * share;
    angles[1] = 2 * Math.atan2(ty, tw);
    angles[2] = sz * share;
}
