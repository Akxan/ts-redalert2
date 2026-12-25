import type { Body } from "@/engine/view3d/things/Body";
import type { Exposure } from "@/engine/view3d/things/Cover";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { ClipDef } from "@/engine/view3d/model/ModelPack";
import type { SolidPlace, SolidSize } from "../../core/BodyPool";
import type { GroundModel } from "../../core/GroundModel";
import type { ModelPlaces } from "../../core/ModelPlaces";
import { getMuddy } from "../../core/pieces/mire";
import type { VfxRandom } from "../../core/VfxRandom";
import { landPoison } from "../../terrain/paint/LandPoison";
import { Gesture, GESTURE_COUNT } from "../dying/postures";
import { BARE } from "../../horde/armour";
import type { Limb } from "../figureCutter";
import { bend } from "./bearings";
import { getBones } from "./bones";
import { mixFrames, readFrames, writeFrames } from "./frames";
import { findPieces, PIECE, type Solid } from "./pieces";
import { Ragdoll, type Floor } from "./Ragdoll";
import { findPose, FRAME, getSkeleton, type Bearing, type Fall, type Skeleton } from "./Skeleton";
import { multiply, rotate, setAxisAngle, setFromTo } from "./turns";
/** What somebody does. */
enum Mode {
    /** Still as he was when it happened. */
    Taken = 0,
    Standing = 1,
    Falling = 2,
    Flying = 3,
    Lying = 4,
    Crawling = 5,
    /** Nothing holds him any more: he falls, slides and lies by himself. */
    Limp = 6,
    /** Turns over and over on the ground, about the line from his head to his feet. */
    Rolling = 7
}
/** Where bodies fall, and whether there is room for one more that does it by itself. */
export interface Surroundings {
    readonly ground: GroundModel;
    /** @param place Where it is about to fall */
    admit(place: Readonly<Point>): boolean;
    /** How soft the ground is there, 0..1. */
    mudAt(x: number, z: number): number;
    /** Steps per second in which bodies fall right now, unknown = as fine as possible. */
    readonly rate?: number;
}
interface Point {
    x: number;
    y: number;
    z: number;
}
/** Rise of the ground along x and z. */
type Slope = { x: number; y: number };
/** Seconds in which one movement passes over into the next one, and in which somebody comes to lie. */
const PASSING = 0.13;
const LANDING = 0.24;
/** The same for somebody who lies on his back and turns over. */
const ROLLING = 0.6;
/** World units that he comes up meanwhile, or his shoulder would go into the ground. */
const ROLLING_HEIGHT = 9;
/** World units from the ground to the middle of somebody who rolls, and seconds until he does. */
const HALF_THICKNESS = 12;
const DOWN_AND_OVER = 0.3;
/** Share of the way per second: how fast he turns round, moves his arms, goes down on his knees and is shaken. */
const TURNING = 15;
const GESTURING = 26;
const CROUCHING = 13;
const SHAKING = 45;
/** Radians per second: nobody turns over faster than this in the air. */
const SPINNING = 9;
/** How much faster than usual he does a fall to catch up with the pictures of it. */
const HASTE = 1.35;
/** The same for how he fits onto the ground, and for the water that closes above him. */
const LEANING = 9;
const WETTING = 11;
const FULL_TURN = Math.PI * 2;
/** Snow that lies on somebody who does not move any more: more than 1 hides him. */
const MOST_SNOW = 1.5;
/** Seconds until a body is as cold as what is around it. */
const COOLING = 70;
/** World units per second at which somebody who is drowned goes down, and the depth in which nobody sees him any more. */
const DROWNING = 62;
const DEEP = 130;
/** World units of the grass that a body presses down. */
const LENGTH = 46;
const FEET = 26;
/** Seconds in which he is pressed flat by a vehicle, and what is left of his height. */
const PRESSING = 0.07;
const PRESSED = 0.16;
/** What was above gives way to the sides. */
const SPREAD = 0.45;
/** Seconds until fire has burnt him black, and the soot at which nothing else is left to see. */
const CHARRING = 1.5;
const BLACK = 0.96;
/** How far a body that the ground takes in goes down at least, in world units, and how long that takes. */
const DEPTH = 36;
const SINKING = 7;
/** Beside a cliff what is above him counts as ground, too. */
const HIGHEST = 120;
const CHARRED = "CHARRED";
const BONES = "SKELETON";
/** The burnt model is black already. Soot covers its embers bit by bit, and more than this would hide its shape. */
const EMBER_SOOT = 0.6;
const BURNT_SOOT = 0.87;
const COOLING_DOWN = 14;
/** Bones shine while electricity runs through somebody. Those that are left of him later are pale, in shreds of his uniform. */
const REMAINS = "remains";
const BONE_DUST = 0.3;
/** Seconds in which the strongest radiation leaves only bones of somebody who lies in it, and in which it turns those to dust. */
const ROTTING = 7;
const CRUMBLING = 9;
const DUSTING = 5;
/** Share of him that has to be gone until one sees his bones below it, and what stays of animals: nobody knows their bones. */
const LAID_BARE = 0.3;
const MOST_ROTTEN = 0.8;
/** Seconds until he does not glow any more. */
const GLIMMERING = 11;
/** As little as a figure can wither: bones glow all over. */
const TRACE = 0.004;
/** Who collapses touches the ground with one foot after the other: seconds without a contact until he is in the air, or world units above the ground. */
const HOPPING = 0.25;
const HIGH_UP = 90;
/** World units around a bone in which there is still something of him. */
const FLESH = 6;
/** Share of a fall that a model does itself. From then on his weight does the rest. */
const RELEASE = [0.4, 0.75] as const;
/** Seconds that his hand keeps the rifle, and how many never let go of it. */
const GRIP = [0.05, 0.7] as const;
const CONVULSED = 0.25;
/** World units by which somebody who lies under him may move without him. */
const GIVING_WAY = 6;
/**
 * Seconds. Whoever is moved again so soon after he came to rest is as tired as he was, but not more than this, or a heap
 * of bodies would never lie still. After so many times he stays where he is.
 */
const RESTING = 1.5;
const MOST_TIRED = 8;
const MOST_TIMES = 5;
/** World units per second with which a dead limb twitches. */
const TWITCH = 85;
/** Seconds between two looks at somebody who lies there, and nothing about him moves: snow falls slower than that. */
const NAP = 0.24;
/** World units by which nobody sees that he still goes up or down. */
const UNSEEN = 0.02;
/**
 * The figure of somebody who is dead or dies. There is one for each of them, from the last moment of his life to the one
 * in which the ground has taken him in. Others say what happens to him, the doll shows it.
 */
export class Doll implements Solid {
    readonly skeleton: Skeleton;
    /** Taken away, or the 3D view is closed. Whoever has it has to do without it. */
    isGone = false;
    /** Somebody has a use for it. What nobody holds any more sinks into the ground. */
    isHeld = true;
    /** What he falls on if that is not the ground alone. */
    floor?: Floor;
    /** He is not on his feet any more. */
    isDown = false;
    /** Seconds since somebody held it last. */
    idle = 0;
    /** Seconds since he was looked at last, while he lies still. */
    private slept = 0;
    /** Seconds since he is dead or dies. */
    private age = 0;
    private figure: Figure;
    private readonly figures: Map<string, Figure>;
    private readonly press: Body["press"];
    private readonly cover: Body["cover"];
    private readonly isMissing: Uint8Array;
    private readonly bearing: Bearing;
    /** Places are relative to the one of the figure, in units of the model. */
    private readonly frames: Float32Array;
    private readonly kept: Float32Array;
    private keptX = 0;
    private keptY = 0;
    private keptZ = 0;
    private isKeptFresh = false;
    private passing = 0;
    private passed = 0;
    private mode = Mode.Taken;
    /** Where he stands or lies, or where the middle of his body is in the air. */
    x: number;
    y: number;
    z: number;
    private angle: number;
    private goal: number;
    /** How he moved when it happened, world units per second. */
    readonly way: readonly [x: number, z: number];
    private clipName = "";
    private clip?: ClipDef;
    /** Share of the movement that is done. Counts on when it repeats. */
    private done = 0;
    private share?: number;
    private gesture = Gesture.None;
    /** How much there is to see of every gesture, 0..1, and how much there will be in a moment, so that no arm starts with a jerk. */
    private readonly gestures = new Float32Array(GESTURES);
    private readonly nextGestures = new Float32Array(GESTURES);
    private crouch = 0;
    private crouchGoal = 0;
    /** Lay or flew with the breast down when somebody looked last. */
    private isProne = false;
    /** The side on which he was told to lie. */
    private side?: boolean;
    private shake = 0;
    private shakeGoal = 0;
    private fall?: Fall;
    private fallFrom = 0;
    private fallShare = 0;
    private fallGoal = 0;
    /** Does a movement of its own from beginning to end, and does not simply tip over. */
    private isActing = false;
    private turn = 0;
    private turnGoal = 0;
    private wayX = 1;
    private wayZ = 0;
    private readonly slope: Slope = { x: 0, y: 0 };
    private readonly slopeGoal: Slope = { x: 0, y: 0 };
    private flatness = 0;
    private isPressed = false;
    private pressing = PRESSING;
    private isCharring = false;
    /** 0 = embers glow in him .. 1 = only coal is left. */
    private burntOut = 0;
    /** All that is left of him are bones. */
    private isBare = false;
    /** What radiation has eaten of him, how much he glows, and how far his bones have turned to dust. */
    private rotten = 0;
    private taint = 0;
    private brittle = 0;
    /** How far the bite of the dead has got in him. */
    private infection = 0;
    /** His bones, while there is still some flesh on them. */
    private inner?: Figure;
    /** He has more or fewer parts than the other models of people. */
    private isUnlike = false;
    private soot: number;
    private sunk = 0;
    private grave = DEPTH;
    /** Moves him while nothing holds him, until he has come to rest. */
    private ragdoll?: Ragdoll;
    /** Seconds since he touched something, while his weight moves him. */
    private aloft = HOPPING;
    /** Those on whom he has come to lie, and where they were then. */
    private props: { readonly solid: Solid; readonly x: number; readonly y: number; readonly z: number }[] = [];
    /** When that was, and for how long he had moved until then. */
    private restedAt = -RESTING;
    private hadMoved = 0;
    private times = 0;
    /** Solid pieces of him, see `pieces`. */
    private readonly hull: Float64Array;
    private isHullFresh = false;
    /** Seconds until his hand opens, and whether it did. */
    private grip = 0;
    private isDisarmed = false;
    /** Share of the fall after which nothing holds him any more. */
    private release = 1;
    /** Where all parts were before the last step, and where he was, for those who let go of him. */
    private readonly before: Float32Array;
    private readonly was = { x: 0, y: 0, z: 0 };
    private lastStep = 0;
    /** Radians by which he turns over on the ground. */
    private roll = 0;
    /** World units that he is below the place where he is. */
    private depth = 0;
    private depthGoal = 0;
    private isDrowning = false;
    /** Nothing about him changes, so there is nothing to work out. */
    private isStill = false;
    private readonly exposure: Exposure = { speed: 0, warmth: 1, isSheltered: false, isInWater: false };
    constructor(private readonly models: ModelPlaces, private readonly random: VfxRandom, private readonly world: Surroundings, { figure, cover, angle, press, way = [0, 0] }: Body) {
        this.figure = figure;
        this.way = way;
        this.figures = new Map([["", figure]]);
        this.cover = cover;
        this.press = press;
        this.angle = this.goal = angle;
        const skeleton = this.skeleton = getSkeleton(figure.model);
        this.bearing = skeleton.createBearing();
        this.frames = skeleton.createFrames();
        this.kept = skeleton.createFrames();
        this.before = skeleton.createFrames();
        this.isMissing = new Uint8Array(skeleton.count);
        this.hull = new Float64Array(getBones(skeleton).bones.length * PIECE);
        ({ x: this.x, y: this.y, z: this.z } = figure.place);
        this.soot = figure.soot;
        this.taint = figure.taint;
        this.infection = figure.infection;
        cover.most = MOST_SNOW;
        figure.opacity = 1;
        figure.state = figure.state === BARE ? BARE : "";
        const { x, y, z, w } = figure.turn;
        readFrames(figure.pose.matrices, [x, y, z, w], skeleton.parents, this.frames);
    }
    get scale(): number {
        return this.figure.scale;
    }
    /** World units from his feet to the middle of his body while he stands. */
    get half(): number {
        const { bounds } = this.skeleton.model.def;
        return ((bounds[1] + bounds[4]) / 2) * this.scale;
    }
    /** Direction he looks to, or in which his head points when he lies. */
    get facing(): number {
        return this.angle;
    }
    /** All parts that one sees. */
    get parts(): string[] {
        return this.skeleton.names.filter((_, part) => !this.isMissing[part]);
    }
    /** On his way to the ground. */
    get isFalling(): boolean {
        return this.ragdoll ? !this.ragdoll.hasLanded : this.mode === Mode.Falling && this.fallShare < 1;
    }
    /** Nothing holds him any more, whether he still moves or not. */
    get isLoose(): boolean {
        return this.mode === Mode.Limp;
    }
    /** What moves him now. Undefined if somebody else does that, or if he lies still. */
    get limp(): Ragdoll | undefined {
        return this.ragdoll;
    }
    /** Goes down in the water, and nobody has to hold him for it. */
    get isLost(): boolean {
        return this.isDrowning;
    }
    /** What it shows right now, for tests and for those who need the figure itself. */
    get model(): Figure {
        return this.figure;
    }
    /** Where his head points to on the map, as a unit vector. Undefined while he stands. */
    get head(): readonly [x: number, z: number] | undefined {
        const isOnBelly = this.skeleton.readPosture(this.frames, middle), length = Math.hypot(middle[0], middle[2]);
        this.isProne = isOnBelly;
        return length > Math.abs(middle[1]) * 0.5 ? [middle[0] / length, middle[2] / length] : undefined;
    }
    /** Any place on what one sees of him. */
    findSpot(random: VfxRandom, target: Point): void {
        const { skeleton: { parents, count }, isMissing, frames, figure: { place, scale } } = this;
        let part = random.int(0, count - 1);
        for (let i = 0; i < count && (isMissing[part] || parents[part] < 0); i++) {
            part = (part + 1) % count;
        }
        const at = part * FRAME, from = Math.max(0, parents[part]) * FRAME, share = random.next();
        target.x = place.x + (frames[at] + (frames[from] - frames[at]) * share) * scale + random.spread(FLESH);
        target.y = place.y + (frames[at + 1] + (frames[from + 1] - frames[at + 1]) * share) * scale + random.range(0, FLESH);
        target.z = place.z + (frames[at + 2] + (frames[from + 2] - frames[at + 2]) * share) * scale + random.spread(FLESH);
    }
    /** World units from the middle of the body down to its lowest part. */
    get lowest(): number {
        const { frames, skeleton: { count } } = this;
        this.skeleton.findMiddle(frames, middle);
        let low = middle[1];
        for (let part = 0; part < count; part++) {
            low = Math.min(low, frames[part * FRAME + 1]);
        }
        return (middle[1] - low) * this.scale;
    }
    /** Middle of the body on the map. */
    findMiddle(target: { x: number; z: number }): void {
        if (this.isLoose) {
            target.x = this.x;
            target.z = this.z;
            return;
        }
        this.skeleton.findMiddle(this.frames, middle);
        target.x = this.figure.place.x + middle[0] * this.scale;
        target.z = this.figure.place.z + middle[2] * this.scale;
    }
    /** A blow has thrown him aside while he lived, or he was on his way: from now on he belongs where he is seen, without a movement. */
    belongAt(x: number, z: number): void {
        const { figure, figure: { place, scale }, frames, skeleton: { count } } = this, dx = (x - place.x) / scale, dz = (z - place.z) / scale;
        for (let part = 0; part < count; part++) {
            frames[part * FRAME] -= dx;
            frames[part * FRAME + 2] -= dz;
        }
        this.x = place.x = x;
        this.z = place.z = z;
        figure.turn.identity();
        writeFrames(frames, this.isMissing, figure.pose.matrices, 1, 1, this.slope);
        figure.pose.needsUpload = true;
    }
    hold(): void {
        this.isHeld = true;
    }
    /**
     * Nothing holds him any more: from now on he falls by himself, and goes on with the movement that he made. Whoever has
     * him follows him until he lies still.
     * @returns Undefined if too many others do that already
     */
    letGo(): Ragdoll | undefined {
        const { figure: { place, scale }, frames, before, was, isMissing, random } = this;
        if (this.ragdoll || this.isPressed || this.isGone || this.isDrowning || !this.world.admit(place)) {
            return this.ragdoll;
        }
        const posture = { frames, isMissing, scale, x: place.x, y: place.y, z: place.z };
        const ragdoll = new Ragdoll(this.skeleton, posture, this.floor ?? this.world.ground);
        ragdoll.carryOn(posture, before, { x: place.x - was.x, y: place.y - was.y, z: place.z - was.z }, this.lastStep);
        this.enter(Mode.Limp, 0);
        this.ragdoll = ragdoll;
        this.aloft = HOPPING;
        this.props = [];
        this.gesture = Gesture.None;
        this.isStill = false;
        if (!this.isDisarmed && this.has("weapon") && !random.chance(CONVULSED)) {
            this.grip = random.range(...GRIP);
        }
        return ragdoll;
    }
    /** He stays the way he is right now. */
    freeze(): void {
        if (this.ragdoll) {
            this.props = [...this.ragdoll.props].map((solid) => ({ solid, x: solid.x, y: solid.y, z: solid.z }));
            this.restedAt = this.age;
            this.hadMoved = this.ragdoll.age;
            this.ragdoll = undefined;
        }
    }
    /** He lay on somebody who is not there any more, or not where he was. */
    get isUnsupported(): boolean {
        const { props } = this;
        return !this.ragdoll && (!!this.floor?.hasMoved || props.length > 0 && props.some(({ solid, x, y, z }) => !solid.isSolid || Math.hypot(solid.x - x, solid.y - y, solid.z - z) > GIVING_WAY));
    }
    /** He lies there, and nothing about him moves or burns. Weather and dirt go on, but slowly. */
    get isAsleep(): boolean {
        const { figure: { place }, depth } = this;
        return this.isStill && !this.ragdoll && !this.isDrowning && this.taint === 0 && !(this.brittle > 1 && this.flatness < 1) && (!this.isCharring || this.burntOut === 1) && Math.abs(this.depthGoal - depth) < UNSEEN &&
            place.x === this.x && place.z === this.z && Math.abs(place.y - this.y + depth + this.sunk * this.grave) < UNSEEN;
    }
    /**
     * Has to be asked in every frame before `update`.
     * @returns Seconds for which he has to be moved on now, 0 = he sleeps, and it is made up for later
     */
    wake(dt: number): number {
        if (!this.isAsleep) {
            this.slept = 0;
            return dt;
        }
        const passed = this.slept + dt;
        this.slept = passed < NAP ? passed : 0;
        return this.slept ? 0 : passed;
    }
    /** Others may lie on him. */
    get isSolid(): boolean {
        return this.isDown && !this.isPressed && !this.isGone && !this.isDrowning && !this.sunk;
    }
    get pieces(): Float64Array {
        const { figure: { place, scale }, frames, isMissing, slope, hull } = this;
        if (!this.isHullFresh) {
            this.isHullFresh = true;
            findPieces(getBones(this.skeleton), { frames, isMissing, slope, place, scale }, hull);
        }
        return hull;
    }
    /** Nobody goes through him, and he through nobody. */
    crowd(others: readonly Solid[]): void {
        this.ragdoll?.crowd(others.length ? this.pieces : this.hull, others);
    }
    /** Falls once more, for nobody is below him now. */
    settle(): void {
        const isTired = this.age - this.restedAt < RESTING, { hadMoved } = this;
        this.times = isTired ? this.times : 0;
        if (this.times >= MOST_TIMES) {
            this.props = [];
            return;
        }
        const ragdoll = this.letGo();
        if (ragdoll && isTired) {
            this.times++;
            ragdoll.age = Math.min(MOST_TIRED, hadMoved);
        }
    }
    /** He sat somewhere and is thrown out: limbs bent, turned to any side, with the middle of his body at a place. */
    curl({ x, y, z }: Point): void {
        const { skeleton, bearing, frames, random, angle, figure: { place } } = this, clip = skeleton.clip("Ready"), way = random.next() * Math.PI * 2;
        this.enter(Mode.Flying, 0);
        if (clip) {
            skeleton.read(clip, 0, bearing);
        }
        bend(skeleton, Gesture.Kneel, random.range(0.5, 1), bearing);
        bend(skeleton, random.pick(CURLED), 1, bearing);
        this.setMiddle();
        setAxisAngle(root, 0, 0, 1, 0, angle);
        setAxisAngle(tip, 0, Math.cos(way), 0, Math.sin(way), random.range(0.2, 1.4));
        multiply(tip, 0, root, 0, root, 0);
        skeleton.place(bearing, root, about, NOWHERE, frames);
        this.move(x, y, z);
        place.set(x, y, z);
    }
    /**
     * Brings something to where it has to be if he hangs on it.
     * @param cords World units from its origin up to his neck, @param share Of his swinging that it follows
     */
    hangOn(thing: Pick<Figure, "place" | "turn">, cords: number, share: number): void {
        const { frames, skeleton, wayX, wayZ, figure: { place, scale } } = this, at = Math.max(0, skeleton.find("head")) * FRAME;
        setAxisAngle(tip, 0, wayZ, 0, -wayX, this.turn * share);
        rotate(tip, 0, 0, cords, 0, middle, 0);
        thing.place.set(place.x + frames[at] * scale - middle[0], place.y + frames[at + 1] * scale - middle[1], place.z + frames[at + 2] * scale - middle[2]);
        thing.turn.set(tip[0], tip[1], tip[2], tip[3]);
    }
    /** Is something large where a part of him is? */
    isInWay({ x, z, dirX, dirZ }: SolidPlace, { front, rear, side }: SolidSize): boolean {
        const { frames, isMissing, skeleton: { count }, figure: { place, scale } } = this;
        for (let part = 0; part < count; part++) {
            const at = part * FRAME, dx = place.x + frames[at] * scale - x, dz = place.z + frames[at + 2] * scale - z;
            const along = dx * dirX + dz * dirZ, across = Math.abs(dz * dirX - dx * dirZ);
            if (!isMissing[part] && along < front + FLESH && along > -rear - FLESH && across < side + FLESH) {
                return true;
            }
        }
        return false;
    }
    /**
     * Still on his feet. A movement without `share` goes on by itself, steps by the way that he makes.
     * @param crouch 0 = upright, 1 = on his knees
     */
    stand({ x, y, z }: Point, angle: number, clipName: string, share?: number, gesture = Gesture.None, crouch = 0): void {
        if (this.isLoose) {
            return;
        }
        this.enter(Mode.Standing, PASSING);
        this.isDown = false;
        if (clipName !== this.clipName) {
            this.clipName = clipName;
            this.clip = this.skeleton.clip(clipName);
            this.done = 0;
            this.pass(PASSING);
        }
        const dx = x - this.x, dz = z - this.z;
        // Steps go backwards when he does.
        const way = (dx * Math.cos(this.angle) - dz * Math.sin(this.angle)) / this.scale;
        this.done += this.clip?.way ? Math.sign(way || 1) * Math.min(80, Math.hypot(dx, dz) / this.scale) / this.clip.way : 0;
        this.move(x, y, z);
        this.goal = angle;
        this.share = share;
        this.crouchGoal = crouch;
        this.gesture = gesture;
    }
    /**
     * Falls over.
     * @param leanX Direction in which he falls, @param share 0 = still upright .. 1 = lies there
     */
    topple({ x, y, z }: Point, leanX: number, leanZ: number, share: number): void {
        if (this.isLoose) {
            return;
        }
        if (this.enter(Mode.Falling, PASSING) || this.isActing) {
            this.chooseFall(Math.atan2(-leanZ, leanX), undefined, true);
            this.fallFrom = this.angle;
            this.isDown = this.isActing = false;
        }
        this.move(x, y, z);
        this.fallGoal = Math.min(1, share);
    }
    /** Falls over in one certain way. Returns false if he does not know it. */
    fallAs({ x, y, z }: Point, clipName: string, share: number): boolean {
        if (this.isLoose) {
            return true;
        }
        const clip = this.skeleton.clip(clipName), fall = this.skeleton.falls.find((known) => known.clip === clip);
        if (!fall) {
            return false;
        }
        if (this.enter(Mode.Falling, PASSING) || this.fall !== fall) {
            this.fall = fall;
            this.fallFrom = this.goal = this.angle;
            this.fallShare = 0;
            this.isDown = false;
            this.isActing = true;
            this.release = this.random.range(...RELEASE);
        }
        this.move(x, y, z);
        this.fallGoal = Math.min(1, share);
        return true;
    }
    /**
     * In the air. The place is the middle of the body.
     * @param turn Radians by which he has turned over in the direction of his flight
     */
    fly({ x, y, z }: Point, wayX: number, wayZ: number, turn: number, gesture = Gesture.None): void {
        if (this.ragdoll) {
            return;
        }
        if (this.enter(Mode.Flying, PASSING)) {
            const length = Math.hypot(wayX, wayZ);
            this.clip = this.skeleton.clip("Ready");
            this.wayX = length ? wayX / length : 1;
            this.wayZ = length ? wayZ / length : 0;
            this.turn = 0;
        }
        this.move(x, y, z);
        this.turnGoal = turn;
        this.gesture = gesture;
    }
    /**
     * On the ground, the place is the middle of the body.
     * @param head Direction in which his head points, unknown = he stays as he fell
     * @param isOnBelly He turns over when this changes. How he comes down after a fall or a flight is up to that
     */
    lie({ x, y, z }: Point, slope: Slope, head?: number, isOnBelly?: boolean): void {
        if (this.isLoose) {
            if (!this.ragdoll) {
                this.move(x, y, z);
            }
            this.leanOn(slope);
            return;
        }
        const hasFallen = this.mode === Mode.Falling && !!this.fall, wasFlying = this.mode === Mode.Flying;
        this.isDown = true;
        if (this.enter(Mode.Lying, hasFallen ? PASSING : LANDING)) {
            this.side = isOnBelly;
            if (!hasFallen) {
                const own = this.head;
                this.chooseFall(head ?? (own ? Math.atan2(-own[1], own[0]) : this.angle), wasFlying ? this.isProne : isOnBelly);
                this.angle = this.goal;
            }
        }
        else if (head !== undefined && this.fall) {
            const goal = head - this.fall.head;
            if (Math.abs(turnBetween(this.goal, goal)) > 0.02) {
                this.goal = this.angle + turnBetween(this.angle, goal);
                this.isStill = false;
            }
        }
        if (isOnBelly !== undefined && isOnBelly !== this.side) {
            this.side = isOnBelly;
            this.rollOver(isOnBelly);
        }
        this.move(x, y, z);
        this.leanOn(slope);
    }
    /** Drags himself over the ground on his belly. */
    crawl({ x, y, z }: Point, slope: Slope, head: number): void {
        this.isDown = true;
        if (this.mode !== Mode.Crawling) {
            const own = this.head, isOnBack = !!own && !this.isProne;
            this.enter(Mode.Crawling, isOnBack ? ROLLING : LANDING);
            this.clipName = "Crawl";
            this.clip = this.skeleton.clip("Crawl");
            this.done = 0;
            this.angle = own ? Math.atan2(-own[1], own[0]) : head;
            this.roll = isOnBack ? this.random.sign() * Math.PI : 0;
        }
        this.done += Math.hypot(x - this.x, z - this.z) / this.scale / (this.clip?.way ?? 90);
        this.move(x, y, z);
        this.leanOn(slope);
        this.goal = head;
        this.isStill = false;
    }
    /**
     * Rolls over the ground.
     * @param head Direction in which his head points, @param turn Radians by which he has turned over, 0 = on his belly
     */
    rollAlong({ x, y, z }: Point, slope: Slope, head: number, turn: number): void {
        if (this.isLoose) {
            return;
        }
        this.isDown = true;
        if (this.enter(Mode.Rolling, DOWN_AND_OVER)) {
            this.clip = this.skeleton.clip("Prone");
            this.angle = head;
            this.turn = turn;
        }
        this.move(x, y, z);
        this.leanOn(slope);
        this.goal = head;
        this.turnGoal = turn;
        this.isStill = false;
    }
    /** Shakes him. @param way World units to one side */
    jerk(way: number): void {
        if (way === this.shakeGoal) {
            return;
        }
        this.shakeGoal = way;
        if (this.isLoose) {
            const { random } = this;
            // Only some limb of him twitches.
            if (way) {
                this.letGo()?.kick(random.int(0, 99), random.spread(TWITCH), random.range(0.3, 1) * TWITCH, random.spread(TWITCH));
            }
            return;
        }
        this.isStill = false;
    }
    /** @param depth World units below the place where he is, for water above him */
    submerge(depth: number, isInWater = true): void {
        this.exposure.isInWater = isInWater;
        this.depthGoal = depth;
    }
    /** The water closes above him, and he goes down. */
    drown(): void {
        this.freeze();
        this.isDrowning = this.exposure.isInWater = true;
    }
    /** These parts of him are somewhere else. */
    lose(limbs: readonly Limb[]): void {
        limbs.forEach((limb) => this.partsOf(limb).forEach((part) => this.remove(part)));
    }
    /** @param name Of the part in the model */
    hide(name: string): void {
        const part = this.skeleton.find(name);
        if (part >= 0) {
            this.remove(part);
        }
    }
    has(name: string): boolean {
        const part = this.skeleton.find(name);
        return part >= 0 && !this.isMissing[part];
    }
    hasLimb(limb: Limb): boolean {
        return this.partsOf(limb).some((part) => !this.isMissing[part]);
    }
    /** What he has let go of does not hang on his arm any more. */
    private partsOf(limb: Limb): readonly number[] {
        const weapon = this.isDisarmed ? this.skeleton.find("weapon") : -1;
        return this.skeleton.partsOf(limb).filter((part) => part !== weapon);
    }
    /** Light on him, 1 = none of its own. */
    shine(glow: readonly number[]): void {
        this.figure.flash = Math.min(0.9, Math.max(0, (Math.max(...glow) - 1) * 0.6));
    }
    /** The fire has got him. */
    char(isAtOnce = false): void {
        this.isCharring = true;
        this.soot = isAtOnce ? 1 : this.soot;
    }
    /** Radiation eats him. @param share 0..1, 1 = only bones are left @param taint How much he glows, 0..1 */
    rot(share: number, taint: number): void {
        this.taint = Math.max(this.taint, taint);
        if (share > this.rotten) {
            // Of an animal, or of somebody whose bones nobody has made a model of, something is left.
            this.rotten = share <= MOST_ROTTEN || this.find(BONES) ? share : MOST_ROTTEN;
        }
    }
    /** The bite of the dead spreads in him. @param share 0..1 */
    infect(share: number): void {
        this.infection = this.figure.infection = share;
    }
    /** He was in a fire that is out again. @param share 0 = clean .. 1 = black */
    singe(share: number): void {
        this.soot = Math.max(this.soot, share);
    }
    /** @param isRest Whether his bones are all that is left of him, or one sees them only for a moment */
    showBones(isShown: boolean, isRest = false): void {
        this.isBare ||= isRest;
        this.wear(isShown || (this.isBare && this.rotten >= 1) ? BONES : this.soot > BLACK && this.isCharring ? CHARRED : "");
    }
    /** A vehicle has pressed him into the ground, or he falls to ashes. */
    flatten(seconds = PRESSING): void {
        this.freeze();
        this.isPressed = true;
        this.pressing = seconds;
        this.isStill = false;
    }
    get isFlat(): boolean {
        return this.isPressed;
    }
    /** The fire has got him, now or before. */
    get isBurnt(): boolean {
        return this.isCharring;
    }
    /** @param share 0 = as it was .. 1 = nothing is above the ground */
    sink(share: number): void {
        if (!this.sunk && share > 0) {
            this.grave = Math.max(DEPTH, this.findTop());
        }
        this.sunk = Math.max(this.sunk, share);
    }
    /** World units from the ground to the highest piece of him: on a heap that is more than usual. */
    private findTop(): number {
        const { pieces, world: { ground } } = this;
        let top = 0;
        for (let i = 0; i < pieces.length; i += PIECE) {
            for (let at = i; at < i + 6 && pieces[i + 6]; at += 3) {
                top = Math.max(top, pieces[at + 1] + pieces[i + 6] - ground.floorY(pieces[at], pieces[at + 2], this.y));
            }
        }
        return Math.min(HIGHEST, top);
    }
    /** Without anybody who holds it a body falls down and goes into the ground. Returns false when it is there. */
    vanish(dt: number, floor: number): boolean {
        if (this.exposure.isInWater) {
            this.depth += dt * DROWNING;
            this.depthGoal = this.depth;
            return this.depth < DEEP;
        }
        if (!this.isDown && !this.letGo()) {
            this.findMiddle(this);
            this.lie({ x: this.x, y: floor, z: this.z }, this.slope);
        }
        this.sink(this.sunk + dt / SINKING);
        return this.sunk < 1;
    }
    /** @param isSheltered Below a roof */
    update(dt: number, isSheltered = false): void {
        this.dissolve(dt);
        this.advance(dt, isSheltered);
        this.fillWithBones();
    }
    private advance(dt: number, isSheltered: boolean): void {
        const { cover, exposure, was, figure: { place } } = this;
        this.age += dt;
        if (this.mode === Mode.Falling && this.isActing && this.fallShare > this.release) {
            this.letGo();
        }
        was.x = place.x;
        was.y = place.y;
        was.z = place.z;
        const { mode, ragdoll } = this;
        if (ragdoll && !this.fallOn(ragdoll, dt)) {
            this.freeze();
        }
        exposure.speed = ragdoll ? ragdoll.haste : mode === Mode.Flying ? Infinity : 0;
        exposure.warmth = this.isCharring && this.age < 8 ? 1 : 0.7 * Math.max(0, 1 - this.age / COOLING);
        exposure.isSheltered = isSheltered;
        cover.update(dt, exposure);
        this.burn(dt);
        const { figure } = this;
        cover.apply(figure);
        if (this.isDown && !isSheltered && !exposure.isInWater) {
            figure.mud = getMuddy(figure.mud, this.world.mudAt(this.x, this.z), dt);
        }
        figure.soot = figure.model.name === CHARRED ? EMBER_SOOT + (BURNT_SOOT - EMBER_SOOT) * this.burntOut : this.soot;
        if (this.isBare) {
            // Those that glow are stained instead.
            figure.dust = Math.max(figure.dust, BONE_DUST * (1 - 0.8 * Math.min(1, this.taint * 3)));
        }
        figure.taint = this.taint;
        figure.infection = this.infection;
        const withered = figure.model.name !== BONES ? this.rotten : this.brittle > 1 ? this.flatness * MOST_ROTTEN : this.taint > 0 ? TRACE : 0;
        if (withered > 0) {
            figure.withered = withered;
            figure.isBone = figure.model.name === BONES;
        }
        this.depth += (this.depthGoal - this.depth) * approach(dt, WETTING);
        figure.place.set(this.x, this.y - this.depth - this.sunk * this.grave, this.z);
        this.isHullFresh &&= was.x === figure.place.x && was.y === figure.place.y && was.z === figure.place.z;
        if (mode !== Mode.Flying && !exposure.isInWater && !this.isFalling) {
            this.press.press(this.x, this.z, mode === Mode.Standing ? FEET : LENGTH);
        }
        if (this.isStill || mode === Mode.Taken) {
            this.lastStep = 0;
            return;
        }
        figure.turn.identity();
        this.isHullFresh = false;
        this.passed += dt;
        this.lastStep = dt;
        this.before.set(this.frames);
        this.follow(dt);
        if (mode === Mode.Limp) {
            ragdoll?.write(figure.place, figure.scale, this.frames);
        }
        else {
            this.pose(dt);
        }
        if (this.passed < this.passing) {
            this.join();
        }
        writeFrames(this.frames, this.isMissing, figure.pose.matrices, 1 - this.flatness * (1 - PRESSED), 1 + this.flatness * SPREAD, this.slope);
        figure.pose.needsUpload = true;
        this.isStill = (mode === Mode.Limp ? !this.ragdoll : this.isAtRest) && (!this.isPressed || this.flatness === 1);
    }
    /** Takes all its figures away. */
    dispose(): void {
        if (!this.isGone) {
            this.isGone = true;
            this.figures.forEach((figure) => this.models.remove(figure));
        }
    }
    /** The view that had the figures is closed, and they are gone with it. */
    forget(): void {
        this.isGone = true;
    }
    /** The same body once more, with the same parts at the same places. Whoever asks for it hides what it does not have. */
    copy(body: Body): Doll {
        const { figure } = this;
        body.figure.scale = figure.scale;
        body.figure.team = figure.team;
        body.figure.mud = figure.mud;
        body.figure.place.copy(figure.place);
        const doll = new Doll(this.models, this.random, this.world, body);
        doll.frames.set(this.frames);
        doll.before.set(this.before);
        Object.assign(doll.was, this.was);
        doll.lastStep = this.lastStep;
        doll.isMissing.set(this.isMissing);
        doll.angle = doll.goal = this.angle;
        doll.isDown = this.isDown;
        doll.soot = this.soot;
        doll.isCharring = this.isCharring;
        doll.rotten = this.rotten;
        doll.taint = this.taint;
        doll.infection = body.figure.infection = this.infection;
        doll.age = this.age;
        const { snow, ice, wet, dust } = this.cover;
        Object.assign(body.cover, { snow, ice, wet, dust });
        return doll;
    }
    /** He lies the way he is going to lie. */
    private get isAtRest(): boolean {
        const { slope, slopeGoal } = this;
        return this.mode === Mode.Lying && this.passed >= this.passing && Math.abs(turnBetween(this.angle, this.goal)) < 0.01 &&
            Math.abs(this.shake - this.shakeGoal) < 0.1 && Math.abs(slope.x - slopeGoal.x) + Math.abs(slope.y - slopeGoal.y) < 0.01;
    }
    /** His weight moves him. @returns False when he lies still */
    private fallOn(ragdoll: Ragdoll, dt: number): boolean {
        const goesOn = ragdoll.update(dt, this.world.rate), { middle, floor, isDown, isAfloat, isBroken } = ragdoll;
        if (isBroken) {
            this.isDown = true;
            return false;
        }
        this.aloft = isDown || isAfloat ? 0 : this.aloft + dt;
        const isOnGround = !this.aloft || (this.aloft < HOPPING && middle.y - floor < HIGH_UP);
        this.move(middle.x, isOnGround ? floor : middle.y, middle.z);
        // Somebody may come to rest on his knees and his forehead.
        this.isDown = ragdoll.hasLanded || !goesOn;
        if (this.grip > 0) {
            this.grip -= dt;
            if (this.grip <= 0) {
                this.isDisarmed = true;
                ragdoll.loosen(this.skeleton.find("weapon"));
            }
        }
        return goesOn;
    }
    private remove(part: number): void {
        this.isStill &&= !!this.isMissing[part];
        this.isHullFresh = false;
        this.isMissing[part] = 1;
        this.ragdoll?.lose(part);
    }
    /** Whatever he was told a moment ago comes about bit by bit, nothing about him jumps. */
    private follow(dt: number): void {
        const { gestures, nextGestures, slope, slopeGoal } = this;
        this.flatness = Math.min(1, this.flatness + (this.isPressed ? dt / this.pressing : 0));
        this.angle += turnBetween(this.angle, this.goal) * approach(dt, TURNING);
        this.crouch += (this.crouchGoal - this.crouch) * approach(dt, CROUCHING);
        this.shake += (this.shakeGoal - this.shake) * approach(dt, SHAKING);
        const fallen = this.fallGoal - this.fallShare;
        this.fallShare += this.isActing && this.fall ? Math.min(fallen, dt * HASTE / this.fall.clip.seconds) : fallen;
        const leaning = approach(dt, LEANING), gesturing = approach(dt, GESTURING);
        slope.x += (slopeGoal.x - slope.x) * leaning;
        slope.y += (slopeGoal.y - slope.y) * leaning;
        for (let i = 1; i < gestures.length; i++) {
            nextGestures[i] += ((i === this.gesture ? 1 : 0) - nextGestures[i]) * gesturing;
            gestures[i] += (nextGestures[i] - gestures[i]) * gesturing;
        }
        const turning = this.turnGoal - this.turn;
        this.turn += Math.sign(turning) * Math.min(Math.abs(turning), dt * SPINNING);
    }
    private leanOn(slope: Slope): void {
        const { slopeGoal } = this;
        this.isStill &&= Math.abs(slope.x - slopeGoal.x) + Math.abs(slope.y - slopeGoal.y) < 0.01;
        if (!this.isStill) {
            slopeGoal.x = slope.x;
            slopeGoal.y = slope.y;
        }
    }
    /** Turns over to another side while he lies there. */
    private rollOver(isOnBelly: boolean): void {
        if (this.fall?.isOnBack === isOnBelly) {
            this.chooseFall(this.angle + this.fall.head, isOnBelly);
            this.angle = this.goal;
            this.pass(LANDING);
        }
    }
    /** Returns true if he did something else until now. */
    private enter(mode: Mode, seconds: number): boolean {
        if (this.mode === mode) {
            this.isStill &&= mode === Mode.Lying;
            return false;
        }
        this.pass(seconds);
        this.freeze();
        this.mode = mode;
        this.clipName = "";
        this.roll = 0;
        return true;
    }
    private move(x: number, y: number, z: number): void {
        this.x = x;
        this.y = y;
        this.z = z;
    }
    /** From how he is now he passes over into what comes next. */
    private pass(seconds: number): void {
        const { place } = this.figure;
        this.kept.set(this.frames);
        this.keptX = place.x;
        this.keptY = place.y;
        this.keptZ = place.z;
        this.isKeptFresh = true;
        this.passing = seconds;
        this.passed = 0;
        this.isStill = false;
    }
    private join(): void {
        const { kept, frames, figure: { place, scale } } = this;
        if (this.isKeptFresh) {
            this.isKeptFresh = false;
            for (let at = 0; at < kept.length; at += FRAME) {
                kept[at] += (this.keptX - place.x) / scale;
                kept[at + 1] += (this.keptY - place.y) / scale;
                kept[at + 2] += (this.keptZ - place.z) / scale;
            }
        }
        const time = this.passed / this.passing, share = time * time * (3 - 2 * time);
        mixFrames(this.roll ? this.turnOver(share) : kept, frames, share, frames);
    }
    /** How he lay, turned about the line from his hips to his head. */
    private turnOver(share: number): Float32Array {
        const { kept, skeleton, roll } = this, turned = trial(skeleton);
        skeleton.readPosture(kept, middle);
        const length = Math.hypot(middle[0], middle[2]) || 1;
        setAxisAngle(tip, 0, middle[0] / length, 0, middle[2] / length, roll * share);
        skeleton.findMiddle(kept, about);
        for (let at = 0; at < kept.length; at += FRAME) {
            rotate(tip, 0, kept[at] - about[0], kept[at + 1] - about[1], kept[at + 2] - about[2], turned, at);
            turned[at] += about[0];
            turned[at + 1] += about[1] + Math.sin(share * Math.PI) * ROLLING_HEIGHT;
            turned[at + 2] += about[2];
            multiply(tip, 0, kept, at + 3, turned, at + 3);
        }
        return turned;
    }
    /** @param head Direction in which his head is going to point, @param isTipping Without a jump */
    private chooseFall(head: number, isOnBelly?: boolean, isTipping = false): void {
        const { falls } = this.skeleton;
        let best: Fall | undefined, least = Infinity;
        for (const fall of falls) {
            // Turning round costs time, and nobody likes to see the same again and again.
            const cost = Math.abs(turnBetween(this.angle, head - fall.head)) + this.random.range(0, 0.9) +
                (isOnBelly !== undefined && fall.isOnBack === isOnBelly ? 9 : 0) + (isTipping && !fall.isTipping ? 20 : 0);
            if (cost < least) {
                least = cost;
                best = fall;
            }
        }
        this.fall = best;
        this.goal = best ? this.angle + turnBetween(this.angle, head - best.head) : this.angle;
    }
    private bendLimbs(): void {
        const { gestures } = this;
        for (let gesture = 1; gesture < gestures.length; gesture++) {
            if (gestures[gesture] > 0.01) {
                bend(this.skeleton, gesture, gestures[gesture], this.bearing);
            }
        }
    }
    /** Works out where all parts are, from what he does. */
    private pose(dt: number): void {
        const { skeleton, bearing, frames, clip, scale } = this;
        const to = [this.shake / scale, 0, -this.shake / scale];
        setAxisAngle(root, 0, 0, 1, 0, this.angle);
        about.fill(0);
        switch (this.mode) {
            case Mode.Standing:
                if (clip) {
                    this.done += clip.way ? 0 : dt / clip.seconds;
                    skeleton.read(clip, (this.share ?? (clip.loop ? this.done : Math.min(1, this.done))) * (clip.loop ? clip.frames.length : clip.frames.length - 1), bearing);
                }
                bend(skeleton, Gesture.Kneel, this.crouch, bearing);
                this.bendLimbs();
                break;
            case Mode.Falling:
                if (this.fall) {
                    const { clip } = this.fall, share = this.fallShare;
                    skeleton.read(clip, this.isActing ? share * (clip.frames.length - 1) : findPose(this.fall, share), bearing);
                    this.angle = this.fallFrom + (this.goal - this.fallFrom) * share;
                    setAxisAngle(root, 0, 0, 1, 0, this.angle);
                }
                break;
            case Mode.Flying:
                if (this.fall && this.isDown) {
                    skeleton.read(this.fall.clip, this.fall.clip.frames.length - 1, bearing);
                }
                else if (clip) {
                    skeleton.read(clip, 0, bearing);
                }
                this.bendLimbs();
                this.setMiddle();
                setAxisAngle(tip, 0, this.wayZ, 0, -this.wayX, this.turn);
                multiply(tip, 0, root, 0, root, 0);
                break;
            case Mode.Lying:
                if (this.fall) {
                    skeleton.read(this.fall.clip, this.fall.clip.frames.length - 1, bearing);
                }
                this.setMiddle();
                about[1] = 0;
                this.leanOnSlope();
                break;
            case Mode.Crawling:
                if (clip) {
                    skeleton.read(clip, this.done * clip.frames.length, bearing);
                }
                this.setMiddle();
                about[1] = 0;
                this.leanOnSlope();
                break;
            case Mode.Rolling:
                if (clip) {
                    skeleton.read(clip, 0, bearing);
                }
                bend(skeleton, Gesture.Tuck, 1, bearing);
                this.setMiddle();
                setAxisAngle(tip, 0, Math.cos(this.angle), 0, -Math.sin(this.angle), this.turn);
                multiply(tip, 0, root, 0, root, 0);
                to[1] += HALF_THICKNESS / scale;
                this.leanOnSlope();
                break;
        }
        skeleton.place(bearing, root, about, to, frames);
    }
    /** The middle of the body as he holds himself right now becomes the place where he is. */
    private setMiddle(): void {
        this.skeleton.place(this.bearing, UPRIGHT, NOWHERE, NOWHERE, trial(this.skeleton));
        this.skeleton.findMiddle(trial(this.skeleton), about);
    }
    private leanOnSlope(): void {
        const { x, y } = this.slope;
        if (x || y) {
            const length = Math.hypot(x, 1, y);
            setFromTo(tip, 0, 0, 1, 0, -x / length, 1 / length, -y / length);
            multiply(tip, 0, root, 0, root, 0);
        }
    }
    /** Who lies on land that glows rots while one looks at him, and in the end his bones fall to dust. */
    private dissolve(dt: number): void {
        const level = this.isDown && !this.isDrowning && !this.sunk ? landPoison.glowAt(this.x, this.z) : 0;
        this.taint = Math.max(level * 0.8, this.taint - dt / GLIMMERING);
        if (level > 0 && this.soot < BLACK) {
            this.rot(Math.min(1, this.rotten + dt * level / ROTTING), 0);
            this.brittle += this.rotten === 1 ? dt * level / CRUMBLING : 0;
        }
        if (this.rotten === 1 && !this.isBare) {
            this.showBones(true, true);
        }
        if (this.brittle > 1 && !this.isPressed) {
            this.flatten(DUSTING);
        }
    }
    /** While flesh is still on them his bones lie in it as he does. */
    private fillWithBones(): void {
        const { figure, rotten } = this, isSeen = rotten > LAID_BARE && !this.isBare && figure === this.figures.get("");
        const inner = isSeen ? this.inner ??= this.find(BONES) : this.inner;
        if (!inner || inner === figure) {
            return;
        }
        inner.isVisible = isSeen;
        if (isSeen) {
            inner.place.copy(figure.place);
            inner.turn.copy(figure.turn);
            inner.scale = figure.scale;
            inner.taint = this.taint;
            inner.withered = TRACE;
            inner.isBone = true;
            inner.pose.matrices.set(figure.pose.matrices);
            inner.pose.needsUpload = true;
        }
    }
    private burn(dt: number): void {
        if (!this.isCharring) {
            return;
        }
        this.soot = Math.min(1, this.soot + dt / CHARRING);
        this.burntOut = Math.min(1, this.burntOut + dt * (this.soot === 1 ? 1 + this.cover.wet * 6 : 0) / COOLING_DOWN);
        if (this.soot > BLACK && this.figure === this.figures.get("")) {
            this.wear(CHARRED);
        }
    }
    /** Shows another model at the same place in the same pose. If there is none, he stays as he is. */
    private wear(name: string): void {
        const { figure } = this, next = this.find(name);
        if (next && name === BONES && this.isBare) {
            next.state = REMAINS;
        }
        if (next && next !== figure) {
            next.place.copy(figure.place);
            next.turn.copy(figure.turn);
            next.scale = figure.scale;
            next.team = figure.team;
            next.mud = figure.mud;
            next.pose.matrices.set(figure.pose.matrices);
            next.pose.needsUpload = true;
            figure.isVisible = false;
            next.isVisible = true;
            this.figure = next;
            this.isStill = false;
        }
    }
    /** Another figure with the same parts. Undefined if there is none. */
    private find(name: string): Figure | undefined {
        const { figures, models } = this;
        let next = figures.get(name);
        if (!next) {
            next = this.skeleton.isHuman && !this.isUnlike ? models.make(name) : undefined;
            if (!next) {
                return undefined;
            }
            if (next.model.def.parts.length !== this.skeleton.count) {
                models.remove(next);
                this.isUnlike = true;
                return undefined;
            }
            figures.set(name, next);
        }
        return next;
    }
}
/** How many of them there are. */
const GESTURES = GESTURE_COUNT;
/** What his arms do when he is thrown out of a seat. */
const CURLED = [Gesture.HoldHead, Gesture.HoldBelly, Gesture.LimpA, Gesture.LimpC, Gesture.LimpD];
const UPRIGHT = [0, 0, 0, 1];
const NOWHERE = [0, 0, 0];
const root = new Float32Array(4);
const tip = new Float32Array(4);
const about = new Float32Array(3);
const middle = new Float32Array(3);
const trials = new Map<number, Float32Array>();
/** A set of frames to try something out. */
function trial({ count }: Skeleton): Float32Array {
    let frames = trials.get(count);
    if (!frames) {
        trials.set(count, frames = new Float32Array(count * FRAME));
    }
    return frames;
}
/** Share of the way that is done after some time. @param rate Per second */
function approach(dt: number, rate: number): number {
    return 1 - Math.exp(-dt * rate);
}
/** The shorter way from one angle to another. */
export function turnBetween(from: number, to: number): number {
    const way = to - from;
    return way - Math.round(way / FULL_TURN) * FULL_TURN;
}
