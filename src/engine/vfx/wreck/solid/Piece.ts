import { PACE } from "@/engine/view3d/things/proportions";
import type { Cover } from "@/engine/view3d/things/Cover";
import type { Material } from "../../core/VfxSignals";
import type { Fallen } from "../../core/WeatherCover";
import { VOXEL } from "../units";
import type { Slot } from "./PoseAtlas";
import type { Wear } from "./drawSolid";
import { RigidBody, type Shape } from "./RigidBody";
import { invert, multiply, turnVector, type Rotation } from "./rotation";
import type { Descent } from "./Sinking";
import type { Place, Solid } from "./Solid";
const UNTURNED = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** There was a war before. */
const USUAL_RUST = 0.28;
/** A solid within a piece. A tank that is still whole has its hull and its turret in one piece. */
export interface Member {
    solid: Solid;
    /** Its centre from the centre of the piece, in voxels. */
    x: number;
    y: number;
    z: number;
    /** Turned within the piece. */
    turn?: Rotation;
    /** Soot in addition to that of the whole piece, 0 to 1. Only models show that. */
    soot?: number;
    /** Blades that turn too fast to be seen, only of models: turns per second and share of the full speed. */
    blur?: { turns: number; speed: number };
}
export interface PieceOptions {
    members: Member[];
    /** Row of the palette of solids, taken for this piece. */
    row: number;
    rotation: Rotation;
    x: number;
    y: number;
    z: number;
    vx?: number;
    vy?: number;
    vz?: number;
    wx?: number;
    wy?: number;
    wz?: number;
    friction?: number;
    bounce?: number;
    flutter?: number;
    material?: Material;
    /** Nothing moves it before `release`. */
    isHeld?: boolean;
    /** Held high in the air by something that flies. */
    isAloft?: boolean;
    /** 0 to 1. */
    soot?: number;
    heat?: number;
    /** What it had before it broke, 0 to 1. Only models show that. */
    rust?: number;
    mud?: number;
    /** What the weather had left on it. Without that it begins clean. */
    cover?: Readonly<Fallen>;
    /** Seconds in which it burns. */
    burn?: number;
    /** Seconds it lies on the ground before it crumbles. */
    keep?: number;
    /** Lies on the ground from the start and never turns, so its picture needs less room. */
    isFixed?: boolean;
    /** Height of the ground in the world, for something that stands in it or grows out of it. Whatever comes loose lies on top. */
    floor?: number;
    /** Pixels it is behind other things at the same place. */
    behind?: number;
    onRest?: (piece: Piece) => void;
    /** When it hits the ground hard for the first time. */
    onStrike?: (piece: Piece, speed: number) => void;
}
/** Seconds between two looks at something that rests: snow and dust gather slower than that. */
const NAP = 0.25;
/** Something broken in motion: one or more solids that move together, with their own picture. */
export class Piece {
    readonly body: RigidBody;
    readonly members: Member[];
    readonly row: number;
    readonly wear: Wear;
    readonly material: Material;
    /** Soot that the fire will have left in the end, 0 to 255, and how much is added per second. */
    sootLimit = 255;
    sooting = 0;
    /** Share of its heat that is left after one second. */
    cooling = 0.6;
    burn: number;
    keep: number;
    rust: number;
    mud: number;
    /** What the weather leaves on it, only for models. */
    cover?: Cover;
    isHeld: boolean;
    isAloft: boolean;
    readonly isFixed: boolean;
    floor?: number;
    behind: number;
    /** World units it has sunk into the ground. */
    sunk = 0;
    /** Whether it has a dark line around it. If left out only once it no longer stands as it was drawn in the match. */
    isLined?: boolean;
    /** Share of the light that falls on it. */
    shade = 1;
    /** Height it still has, 1 = as it was built. */
    height = 1;
    /** Height it melts down to, and how much of it is lost per second. */
    private slumpHeight = 1;
    private slumping = 0;
    /** Share of it that a fire eats per second, from the lowest grain to the highest, and how much it leaves. */
    private eating = 0;
    private eatLimit = 0;
    /** Moves only the picture, for things that shake. */
    shiftX = 0;
    shiftY = 0;
    slot?: Slot;
    /** Rows below the middle of the picture that are covered. */
    lowest = 0;
    /** Needs a new picture. */
    isStale = true;
    /** Angle since the last picture, in radians. */
    turned = 0;
    drawnAt = -1;
    age = 0;
    restedFor = 0;
    /** Levels of the ground when it came to rest: below its middle, and below some of its corners. */
    base?: number[];
    isLanded = false;
    /** Nothing was done with it in this frame, and its models stay as they are. */
    isResting = false;
    /** Seconds since it was looked at last, and how it looked then. */
    private slept = 0;
    private lastTrace = NaN;
    /** Set while it goes under in the water. */
    descent?: Descent;
    /** Was taken away. */
    isGone = false;
    readonly onRest?: (piece: Piece) => void;
    /** When it hits the ground hard for the first time. */
    onStrike?: (piece: Piece, speed: number) => void;
    constructor(options: PieceOptions) {
        const { members, x, y, z, vx = 0, vy = 0, vz = 0, wx = 0, wy = 0, wz = 0 } = options;
        this.members = members;
        this.row = options.row;
        this.material = options.material ?? "metal";
        this.isHeld = options.isHeld ?? false;
        this.isAloft = options.isAloft ?? false;
        this.burn = options.burn ?? 0;
        this.keep = options.keep ?? 20;
        this.rust = options.rust ?? USUAL_RUST;
        this.mud = options.mud ?? 0;
        this.floor = this.isHeld || options.isFixed ? options.floor : undefined;
        this.behind = options.behind ?? 0;
        this.onRest = options.onRest;
        this.onStrike = options.onStrike;
        this.wear = { soot: (options.soot ?? 0) * 255, heat: (options.heat ?? 0) * 255, snow: 0, gone: 0 };
        this.body = Object.assign(new RigidBody(combine(members), options.rotation), {
            x, y, z, vx, vy, vz, wx, wy, wz, friction: options.friction ?? 0.55, bounce: options.bounce ?? 0.25, flutter: options.flutter ?? 0,
        });
        this.isFixed = this.isLanded = this.body.isAsleep = options.isFixed ?? false;
    }
    /** Pixels from its centre to the farthest voxel. */
    get reach(): number {
        return this.body.radius / VOXEL;
    }
    get voxels(): number {
        return this.members.reduce((sum, { solid }) => sum + solid.size, 0);
    }
    /** Is it shown as a model and not as a picture? */
    get isSkinned(): boolean {
        return !!this.members[0]?.solid.skin;
    }
    /** World units from its lowest to its highest point as it is turned now. */
    get tallness(): number {
        const { support, rotation: r } = this.body;
        let lowest = 0;
        let highest = 0;
        for (let i = 0; i < support.length; i += 3) {
            const y = r[3] * support[i] + r[4] * support[i + 1] + r[5] * support[i + 2];
            lowest = Math.min(lowest, y);
            highest = Math.max(highest, y);
        }
        return highest - lowest;
    }
    /** Place in the world of a point in the space of the piece, in voxels. */
    locate(x: number, y: number, z: number): Place {
        const { body } = this;
        const turned = turnVector(body.rotation, x, y, z);
        return { x: body.x + turned.x * VOXEL, y: body.y + turned.y * VOXEL, z: body.z + turned.z * VOXEL };
    }
    /** Lets go of it with a push, in addition to how it moves already. The numbers are meant as `PACE` says. */
    release(vx = 0, vy = 0, vz = 0, wx = 0, wy = 0, wz = 0): void {
        const { body } = this;
        this.isHeld = this.isAloft = false;
        this.floor = undefined;
        body.vx += vx * PACE;
        body.vy += vy * PACE;
        body.vz += vz * PACE;
        body.wx += wx * PACE;
        body.wy += wy * PACE;
        body.wz += wz * PACE;
        body.wake();
    }
    /** Lets go of it as it is, with everything that is different from now on. What it does not get stays, but for its speed. */
    letGo({ vx = 0, vy = 0, vz = 0, wx = 0, wy = 0, wz = 0, friction, bounce, flutter, burn, keep, onStrike }: Partial<PieceOptions>): void {
        const { body, members: [only, ...others] } = this;
        if (only.turn && !others.length) {
            // It is a thing of its own now, and turns as one.
            body.rotation.set(multiply(body.rotation, only.turn));
            only.turn = undefined;
            this.rearrange();
        }
        this.isHeld = this.isAloft = false;
        this.floor = undefined;
        Object.assign(body, { vx, vy, vz, wx, wy, wz, friction: friction ?? body.friction, bounce: bounce ?? body.bounce, flutter: flutter ?? body.flutter });
        this.burn = burn ?? this.burn;
        this.keep = keep ?? this.keep;
        this.onStrike = onStrike ?? this.onStrike;
        body.wake();
    }
    /** Height of its lowest point in the world. */
    get bottom(): number {
        const { support, rotation: r, y } = this.body;
        let lowest = Infinity;
        for (let i = 0; i < support.length; i += 3) {
            lowest = Math.min(lowest, r[3] * support[i] + r[4] * support[i + 1] + r[5] * support[i + 2]);
        }
        return y + lowest;
    }
    strike(speed: number): void {
        const { onStrike } = this;
        this.onStrike = undefined;
        onStrike?.(this, speed);
    }
    /** Lets it go down into the ground, in world units from where its body is. */
    sinkTo(depth: number): void {
        this.isStale ||= Math.floor(depth / VOXEL) !== Math.floor(this.sunk / VOXEL);
        this.sunk = depth;
    }
    /** Lets it melt down to a share of its height. */
    slumpTo(height: number, seconds: number): void {
        this.slumpHeight = height;
        this.slumping = (this.height - height) / seconds;
    }
    slump(dt: number): void {
        if (this.slumping > 0 && this.height > this.slumpHeight) {
            const height = Math.max(this.slumpHeight, this.height - this.slumping * dt);
            this.isStale ||= Math.floor(height * 24) !== Math.floor(this.height * 24);
            this.height = height;
        }
    }
    /** Lets a fire eat it up to a limit, 255 = all of it. */
    burnThrough(limit: number, seconds: number): void {
        this.eatLimit = limit;
        this.eating = (limit - this.wear.gone) / seconds;
    }
    /** Lies there, cold and whole. Nothing changes but what the weather leaves on it, and that is slow. */
    private get isAtRest(): boolean {
        const { body, wear, members } = this;
        return this.isLanded && body.isAsleep && !this.isHeld && !this.descent && this.burn <= 0 && wear.heat === 0 && this.restedFor < this.keep &&
            (this.slumping <= 0 || this.height <= this.slumpHeight) && (this.sooting <= 0 || wear.soot >= this.sootLimit) && (this.eating <= 0 || wear.gone >= this.eatLimit) &&
            !members.some(({ blur }) => blur);
    }
    /** Another number whenever somebody else has changed how it looks. */
    private get trace(): number {
        const { wear, members, sunk } = this;
        return wear.soot + wear.gone * 3e2 + this.shade * 9e4 + members.length * 2e5 + this.shiftX * 7e6 + this.shiftY * 3e7 + sunk * 11 + this.rust * 13 + this.height * 17;
    }
    /**
     * Has to be asked in every frame before anything is done with it.
     * @param isCarried The ground below it moves in this very frame
     * @returns Seconds for which it has to be moved on now, 0 = it rests, and that is made up for later
     */
    wake(dt: number, isCarried = false): number {
        const { trace } = this, isAtRest = !isCarried && this.isAtRest && trace === this.lastTrace, passed = isAtRest ? this.slept + dt : dt;
        this.lastTrace = trace;
        this.isResting = isAtRest && passed < NAP;
        this.slept = this.isResting ? passed : 0;
        return this.isResting ? 0 : passed;
    }
    /** What the fire has eaten by the end of this frame, 0 to 255. */
    getEaten(dt: number): number {
        const { gone } = this.wear;
        return this.eating > 0 ? Math.max(gone, Math.min(this.eatLimit, gone + this.eating * dt)) : gone;
    }
    /** Goes on burning and sinking like the piece it was a part of. */
    inherit(whole: Piece): void {
        const { sootLimit, sooting, cooling, shade, height, slumpHeight, slumping, eating, eatLimit, rust, mud } = whole;
        Object.assign(this, { sootLimit, sooting, cooling, shade, height, slumpHeight, slumping, eating, eatLimit, rust, mud });
        this.wear.gone = whole.wear.gone;
        whole.cover && this.cover?.take(whole.cover);
    }
    /** After its solids were moved against each other. */
    rearrange(): void {
        this.body.reshape(combine(this.members));
        this.isStale = true;
    }
    /**
     * Takes a solid out of the piece. Returns what is needed to make a piece of its own from it.
     * @param followers Others that are fastened to it
     */
    detach(member: Member, followers: readonly Member[] = []): Pick<PieceOptions, "members" | "rotation" | "x" | "y" | "z" | "vx" | "vy" | "vz" | "soot" | "heat" | "rust" | "mud" | "cover"> {
        for (const one of [member, ...followers]) {
            this.members.splice(this.members.indexOf(one), 1);
        }
        this.rearrange();
        const back = invert(member.turn ?? Float32Array.from(UNTURNED));
        const { body, wear, rust, mud, cover } = this;
        return {
            members: [{ solid: member.solid, x: 0, y: 0, z: 0 }, ...followers.map(({ solid, x, y, z, turn }): Member => ({
                solid, ...turnVector(back, x - member.x, y - member.y, z - member.z), turn: turn ? multiply(back, turn) : back,
            }))], ...this.locate(member.x, member.y, member.z),
            rotation: member.turn ? multiply(body.rotation, member.turn) : body.rotation.slice(),
            vx: body.vx, vy: body.vy, vz: body.vz, soot: wear.soot / 255, heat: wear.heat / 255, rust, mud, cover,
        };
    }
}
function combine(members: readonly Member[]): Shape {
    let radius = 0;
    const support: number[] = [];
    const inertia: [number, number, number] = [0, 0, 0];
    let total = 0;
    for (const { solid, x, y, z, turn } of members) {
        radius = Math.max(radius, Math.hypot(x, y, z) + solid.radius);
        total += solid.size;
        for (let i = 0; i < solid.support.length; i += 3) {
            const point = turnVector(turn ?? UNTURNED, solid.support[i], solid.support[i + 1], solid.support[i + 2]);
            support.push((point.x + x) * VOXEL, (point.y + y) * VOXEL, (point.z + z) * VOXEL);
        }
        inertia[0] += solid.size * (solid.inertia[0] + y * y + z * z);
        inertia[1] += solid.size * (solid.inertia[1] + x * x + z * z);
        inertia[2] += solid.size * (solid.inertia[2] + x * x + y * y);
    }
    return {
        support: Float32Array.from(support), radius: radius * VOXEL,
        inertia: [0, 1, 2].map((axis) => (inertia[axis] / total) * VOXEL * VOXEL) as [number, number, number],
    };
}
