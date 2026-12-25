import { SequenceType } from "@/game/art/SequenceType";
import { GRAVITY } from "../../core/BodyPool";
import type { GroundModel } from "../../core/GroundModel";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Blow, Casualty } from "../Casualty";
import type { Doll } from "../doll/Doll";
import { PACE } from "../doll/pace";
import type { Ragdoll } from "../doll/Ragdoll";
import type { Limb } from "../figureCutter";
import { findBed } from "../footing";
import type { Remains } from "./DeathFx";
import type { Push } from "../Fragments";
import { FLAT, TILTED, tipOver, type Tipping } from "../tipping";
import { mirror, type Figure, type FigureArt } from "./FigureArt";
import type { Harm } from "./harm";
import { Gesture, Lay } from "./postures";
import { turnAside } from "./screen";
/** Half the height of a man in world units. */
const HALF = 62;
/** Unit vectors on the map for the eight directions in which the match draws a soldier: 0 = away from the viewer, then to the left. */
const WAYS = [[-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1]]
    .map(([x, z]) => [x / Math.hypot(x, z), z / Math.hypot(x, z)] as const);
export const NO_GLOW = [1, 1, 1] as const;
const WALL_BOUNCE = -0.25;
/** World units he can step down without falling. */
const STEP = 45;
/** Sequences that show the same picture for every direction. */
const FALLS = [SequenceType.Die1, SequenceType.Die2];
/** Slower than this he lies still. */
const REST_SPEED = 12;
/** Rise per length from which a body slides down. */
const STEEP = 0.25;
/** World units from the ground to the middle of a figure that lies there. */
const THICKNESS = 14;
const EIGHTH = Math.PI / 4;
/** Pull of his muscles against his weight while he falls, see `Ragdoll.stiffen()`: of somebody who is hit hard, who faints, and who is stiff. */
const LIMP = 25;
const FAINT = 140;
const STIFF = 900;
/** Radians per second at which he tips over: more than that and nothing holds him. */
const HIT_HARD = 2.8;
/** Compared to the pictures, a figure of real size tips over that much slower. */
const REAL_TIPPING = 0.65;
/** World units per second with which a shot moves the place where it hits. */
const PUNCH = [30, 110] as const;
/** Pictures count this speed as a hit on the ground, once somebody has landed. */
const LOUD = 260;
/** How he stands or lies compared to the way the hit pushes him. */
export type Side = "front" | "back" | "side";
/** What is left to see of him. */
export enum Form {
    Body = 0,
    /** Pressed flat by a vehicle. */
    Flat = 1,
    /** Bones in a puddle of slime. */
    Bones = 2,
    Ash = 3
}
/** The image of the game that he would show, for his 3D figure. */
export interface Act {
    readonly type: SequenceType;
    readonly frame: number;
    readonly gesture: Gesture;
    /** Only figures know these: a movement of the model by its name, and how much of it is done if it does not go on by itself. */
    readonly clip?: string;
    readonly share?: number;
    /** Radians by which he has turned over while he rolls on the ground. */
    readonly roll?: number;
}
/** A parachute that somebody else takes over as soon as it lies there. */
export interface FallingCloth {
    x: number;
    z: number;
    isDown: boolean;
}
/** Somebody who dies right now: where he is, how he moves, what is left of him and which picture shows it. */
export class Victim implements Push, Tipping {
    x: number;
    y: number;
    z: number;
    vx = 0;
    vy = 0;
    vz = 0;
    /** Away from who or what hit him, 0/0 if unknown. */
    readonly dirX: number;
    readonly dirZ: number;
    /** The way he is pushed: the same, or by chance if that is unknown. */
    readonly wayX: number;
    readonly wayZ: number;
    /** Any whole number from 0 to 99, to choose between pictures that must not change afterwards. */
    readonly variety: number;
    /** Shows the images of the game the other way round, for animals that have only one way to fall. */
    readonly isMirrored: boolean;
    facing: number;
    figure: Figure;
    /** On his feet, and the place is where they are. Otherwise it is the middle of the body. */
    isUpright = true;
    /** Something else says where he is, like the rim of a hatch: he neither falls nor slides. */
    isHeld = false;
    isAirborne = false;
    isAfloat = false;
    /** Radians from the vertical while he falls over, and the direction in which his head goes. */
    tilt = 0;
    leanX = 0;
    leanZ = 0;
    /** Where his head points to when he lies, as a unit vector on the map. */
    headX = 1;
    headZ = 0;
    /** Radians clockwise on the screen while he turns in the air. */
    turn = 0;
    spin = 0;
    /** Height compared to the picture. */
    stretch = 1;
    /** Pixels to the right and up, for shaking. */
    shakeX = 0;
    shakeY = 0;
    /** Slows him down on the ground, world units per second squared. */
    friction = 900;
    /** Palette row instead of the one of the picture, for the burnt. */
    palette?: number;
    /** Light of its own, multiplied with the one of the place, 1 = none. */
    glow: readonly [number, number, number] = NO_GLOW;
    /** How he lies when he lies. */
    lay = Lay.Back;
    /** Contacts with the ground since he was thrown. */
    contacts = 0;
    /** Drawn above him, like bones or a glowing cut. */
    overlay?: Figure;
    /** The parachute on which he still hangs. */
    canopy?: Figure;
    /** The model of his parachute, as long as it hangs above him or comes down on him, and where it has come down then. */
    cloth?: FallingCloth;
    /** Drawn flat below him, like a pool. */
    underlay?: Figure;
    /** Flames on his clothes, 1 = everywhere. */
    burning = 0;
    /** Puffs of smoke per second. */
    smoking = 0;
    /** 0 to 1, how much of him is there. */
    coverage = 1;
    /** What is left of him in the end, nothing at all if undefined. */
    remains?: Remains = {};
    form = Form.Body;
    /** What he does, only while a 3D figure shows him. */
    act: Act = { type: SequenceType.Ready, frame: 0, gesture: Gesture.None };
    /** Black from fire. */
    isCharred = false;
    /** For a moment one sees his bones. */
    showsBones = false;
    /** What radiation has eaten of his figure, 0..1: in the end only bones are left. And how much he glows. */
    rot = 0;
    taint = 0;
    /** Share of him that it eats per second. */
    rotting = 0;
    /** Pixels of him that are below the surface of the water. */
    depth = 0;
    /** His 3D figure. No picture is drawn as long as there is one. */
    doll?: Doll;
    /** The direction in which it looks, see `Figure.face()`. */
    angle = 0;
    private missing: readonly Limb[] = [];
    /** His body moves by itself, or has done so until a moment ago. */
    private isFollowing = false;
    /** Radians per second at which he falls over. */
    tipping = 0;
    private slope = { x: 0, y: 0 };
    /** @param detail 0 to 1, less when many die at once */
    constructor(readonly casualty: Casualty, readonly harm: Harm, readonly detail: number, readonly random: VfxRandom,
        private figures: FigureArt, readonly blow?: Blow) {
        this.x = casualty.x;
        this.y = casualty.y;
        this.z = casualty.z;
        this.dirX = casualty.dirX;
        this.dirZ = casualty.dirZ;
        const isKnown = !!(casualty.dirX || casualty.dirZ);
        const [x, z] = random.pick(WAYS);
        this.wayX = isKnown ? casualty.dirX : x;
        this.wayZ = isKnown ? casualty.dirZ : z;
        this.variety = random.int(0, 99);
        this.isMirrored = random.chance(0.5);
        this.facing = casualty.facing;
        this.figure = figures.pose(casualty.look, SequenceType.Ready, this.facing);
        this.doll = casualty.doll;
        this.angle = this.doll?.facing ?? 0;
        [this.vx, this.vz] = this.doll?.way ?? [0, 0];
    }
    /** Limbs that are somewhere else. */
    get lost(): readonly Limb[] {
        return this.missing;
    }
    set lost(limbs: readonly Limb[]) {
        this.missing = limbs;
        this.doll?.lose(limbs);
    }
    get look() {
        return this.casualty.look;
    }
    get speed(): number {
        return Math.hypot(this.vx, this.vz);
    }
    /** His figure is still on the way down. */
    get isFalling(): boolean {
        return !!this.doll?.isFalling;
    }
    /** Where he looks to, as a unit vector on the map. */
    get ahead(): readonly [number, number] {
        return this.doll ? [Math.cos(this.angle), -Math.sin(this.angle)] : WAYS[this.facing];
    }
    /** Which part of him the push comes from. */
    get struck(): Side {
        const [x, z] = this.ahead;
        const along = x * this.wayX + z * this.wayZ;
        return along < -0.4 ? "front" : along > 0.4 ? "back" : "side";
    }
    has(type: SequenceType): boolean {
        return this.figures.count(this.look, type) > 0;
    }
    count(type: SequenceType): number {
        return this.figures.count(this.look, type);
    }
    /** Shows an image of the game with his arms and legs as they are now. */
    pose(type: SequenceType, frame: number = 0, gesture: Gesture = Gesture.None): void {
        const { look, figures, facing, lost } = this;
        if (this.doll) {
            this.act = { type, frame, gesture };
            return;
        }
        const isMoved = !look.animal && (gesture !== Gesture.None || lost.length > 0);
        const figure = isMoved ? figures.gesture(look, gesture, type, facing, frame, lost) : figures.pose(look, type, facing, frame);
        this.figure = this.isMirrored && FALLS.includes(type) ? mirror(figure) : figure;
    }
    /** Makes a movement of his model that no image of the game shows. @param share 0 to 1, or it goes on by itself */
    perform(clip: string, gesture: Gesture = Gesture.None, share?: number): void {
        this.act = { type: SequenceType.Ready, frame: 0, gesture, clip, share };
    }
    /** On the ground, and turned about his long side. @param angle Radians, 0 = on his belly */
    rollTo(angle: number): void {
        this.act = { type: SequenceType.Ready, frame: 0, gesture: Gesture.None, roll: angle };
    }
    /** In the water up to a height in pixels. */
    wade(gesture: Gesture, depth: number): void {
        if (this.doll) {
            this.act = { type: SequenceType.Tread, frame: 0, gesture };
            this.depth = depth;
            return;
        }
        this.figure = this.figures.wading(this.look, gesture, this.facing, depth);
    }
    /** What shows him when he lies here for longer, undefined if there is no room for it. */
    keepFigure(): Figure | undefined {
        return this.figures.keep(this.figure);
    }
    /** The view that had his 3D figure is closed. */
    dropDoll(): void {
        const { type, frame, gesture } = this.act;
        this.doll = undefined;
        if (this.isUpright || this.isAirborne) {
            this.pose(type, frame, gesture);
        }
        else if (this.form === Form.Body) {
            this.lie(this.headX, this.headZ);
        }
    }
    face(facing: number): void {
        this.angle += (facing - this.facing) * EIGHTH;
        this.facing = (facing + 8) & 7;
    }
    /** Turns to a direction on the map. */
    faceTo(dirX: number, dirZ: number): void {
        const angles = WAYS.map(([x, z]) => x * dirX + z * dirZ);
        this.facing = angles.indexOf(Math.max(...angles));
        this.angle = Math.atan2(-dirZ, dirX);
    }
    push(vx: number, vz: number): void {
        const { doll } = this;
        this.vx = vx;
        this.vz = vz;
        if (doll?.isLoose && this.act.type !== SequenceType.Crawl && (doll.limp || vx || vz)) {
            const limp = doll.letGo();
            this.isFollowing = !!limp;
            limp?.steer(vx * PACE, vz * PACE);
        }
    }
    /**
     * Nothing holds him any more, and he falls over in a direction.
     * @param strength Radians per second at the beginning
     * @returns False if he has no figure that can fall by itself
     */
    letGo(dirX = 0, dirZ = 0, strength = 0): boolean {
        const { doll, random, act: { gesture } } = this, limp = doll?.letGo();
        if (!doll || !limp) {
            return false;
        }
        const tipping = strength * REAL_TIPPING;
        this.goOn(limp);
        limp.twirl(dirZ * tipping, 0, -dirX * tipping, doll);
        if (strength) {
            const isStiff = gesture === Gesture.Stiff, punch = random.range(...PUNCH) * Math.min(1, strength / HIT_HARD);
            limp.stiffen(isStiff ? STIFF : strength > HIT_HARD ? LIMP : FAINT * random.range(0.6, 1.5), isStiff ? 1.6 : random.range(0.35, 0.9));
            limp.kick(random.int(0, 99), dirX * punch, 0, dirZ * punch);
        }
        if (this.isUpright) {
            limp.takeOff();
        }
        this.contacts = this.isUpright ? 0 : 1;
        return true;
    }
    /** Where his head points to now that he lies there. */
    findHead(): void {
        [this.headX, this.headZ] = this.doll?.head ?? [this.headX, this.headZ];
    }
    /** Begins to fall over. `strength` is the speed at the beginning, radians per second. */
    tip(dirX: number, dirZ: number, strength: number): void {
        [this.leanX, this.leanZ] = this.turnAside(dirX, dirZ);
        this.tipping = strength;
        this.tilt = Math.max(this.tilt, TILTED);
    }
    /** Is on the ground from now on, with the head in this direction. */
    lie(headX: number, headZ: number, lay: Lay = this.lay): void {
        const { doll } = this;
        [this.headX, this.headZ] = this.turnAside(headX, headZ);
        if (this.isUpright && doll) {
            doll.findMiddle(this);
        }
        else if (this.isUpright && !this.look.animal) {
            const way = HALF * Math.sin(this.tilt || FLAT);
            this.x += this.headX * way;
            this.z += this.headZ * way;
        }
        this.lay = lay;
        this.isUpright = false;
        this.tilt = this.tipping = this.turn = this.spin = 0;
        this.stretch = 1;
        this.overlay = undefined;
        if (doll) {
            this.act = { type: SequenceType.Ready, frame: 0, gesture: Gesture.None };
            return;
        }
        this.figure = this.figures.lying(this.look, this.headX, this.headZ, lay, this.lost, this.variety);
    }
    /** One arm after the other, while he lies on his belly. */
    crawl(step: number): void {
        if (this.doll) {
            this.act = { type: SequenceType.Crawl, frame: step, gesture: Gesture.None };
            return;
        }
        this.figure = this.figures.lying(this.look, this.headX, this.headZ, Lay.Crawling, this.lost, step);
    }
    /** Leaves the ground, turning about his middle. */
    fly(vx: number, vy: number, vz: number, spin: number): void {
        if (this.doll) {
            this.y += this.isUpright ? this.doll.half : THICKNESS;
            this.isUpright = false;
        }
        if (this.isUpright) {
            this.y += Math.max(0, -this.figure.dy * PIXEL_RISE);
            this.isUpright = false;
        }
        this.vx = vx;
        this.vy = vy;
        this.vz = vz;
        this.spin = spin;
        this.tilt = this.tipping = 0;
        this.isAirborne = true;
        this.isFollowing = false;
        this.contacts = 0;
    }
    /** Nothing holds his limbs while he flies. */
    dangle(): void {
        const { doll, vx, vy, vz, spin } = this, limp = doll?.letGo(), way = Math.hypot(vx, vz) || 1;
        if (limp) {
            // Spins are given clockwise on the screen of the old view, and he turns over in the direction of his flight.
            const turning = spin * PACE * (vx < vz ? -1 : 1);
            limp.takeOff();
            limp.steer(vx * PACE, vz * PACE, vy * PACE);
            limp.twirl(vz / way * turning, 0, -vx / way * turning, limp.middle);
            this.isFollowing = true;
        }
    }
    /**
     * The first contact with the ground after a flight: he lies the way he turned.
     * @returns False if his body was still held until now. It collapses and hits the ground by itself in a moment
     */
    touchDown(): boolean {
        if (this.doll) {
            const [x, z] = this.doll.head ?? [this.wayX, this.wayZ], limp = this.isFollowing ? undefined : this.doll.letGo();
            if (limp) {
                this.goOn(limp);
                this.contacts = 0;
                return false;
            }
            this.lie(x, z);
            return true;
        }
        const right = Math.sin(this.turn);
        const down = -Math.cos(this.turn) * 2;
        this.lie(down + right, down - right);
        return true;
    }
    /** @returns Speed at which he hits the ground in this step, 0 if he does not */
    move(ground: GroundModel, dt: number): number {
        const { doll } = this;
        if (this.isHeld) {
            return 0;
        }
        if (doll?.isLoose && (doll.limp || this.isFollowing || !this.isAirborne)) {
            return this.followBody(doll, ground);
        }
        if (this.tipping) {
            tipOver(this, dt, !!this.doll);
        }
        if (this.doll && !this.isUpright) {
            // The same way through the air and over the ground, but as slow as in life.
            dt *= PACE;
        }
        this.turn += this.spin * dt;
        const from = this.y;
        const x = this.x + this.vx * dt;
        const z = this.z + this.vz * dt;
        if (ground.roofY(x, z) > from && ground.roofY(this.x, this.z) <= from) {
            this.vx *= WALL_BOUNCE;
            this.vz *= WALL_BOUNCE;
        }
        else {
            this.x = x;
            this.z = z;
        }
        const floor = ground.floorY(this.x, this.z, from);
        if (this.isAirborne) {
            this.vy -= GRAVITY * dt;
            this.y += this.vy * dt;
            if (this.y > floor + (doll ? doll.lowest : 0) || (doll && this.vy > 0)) {
                return 0;
            }
            this.y = floor;
            this.contacts++;
            return Math.max(1, -this.vy);
        }
        if (from - floor > STEP) {
            this.fly(this.vx, 0, this.vz, this.random.spread(4));
            return 0;
        }
        this.y = floor;
        this.brake(ground, dt);
        return 0;
    }
    /** He keeps the speed that he has, or gets the one that a push gives him now. */
    private goOn(limp: Ragdoll): void {
        const { vx, vz } = this, square = vx * vx + vz * vz;
        this.isFollowing = true;
        if (square) {
            const share = Math.max(PACE, Math.min(1, (limp.way.x * vx + limp.way.z * vz) / square));
            limp.steer(vx * share, vz * share);
        }
    }
    /** His body moves by itself, and he is where it is. @returns Speed at which it hits the ground, 0 if it does not */
    private followBody(doll: Doll, ground: GroundModel): number {
        const { limp } = doll;
        if (limp || this.isFollowing) {
            this.x = doll.x;
            this.y = doll.y;
            this.z = doll.z;
        }
        this.isFollowing = !!limp;
        if (!limp) {
            // Something may still take him along.
            this.y = findBed(ground, this.x, this.z, this.y);
            this.vx = this.vy = this.vz = 0;
            this.isAirborne = false;
            return 0;
        }
        const { way, hasLanded } = limp, speed = limp.takeHit() / PACE, isSlow = Math.hypot(way.x, way.z) < REST_SPEED;
        this.vx = isSlow ? 0 : way.x / PACE;
        this.vy = way.y / PACE;
        this.vz = isSlow ? 0 : way.z / PACE;
        if (!hasLanded || (this.contacts && speed < LOUD)) {
            return 0;
        }
        this.contacts++;
        return Math.max(1, speed);
    }
    /** Pictures cannot show every direction. */
    private turnAside(dirX: number, dirZ: number): [number, number] {
        const length = Math.hypot(dirX, dirZ) || 1;
        return this.doll ? [dirX / length, dirZ / length] : turnAside(dirX, dirZ);
    }
    private brake(ground: GroundModel, dt: number): void {
        const { slope } = this;
        if (!this.isUpright) {
            ground.slope(this.x, this.z, slope);
            if (Math.hypot(slope.x, slope.y) > STEEP) {
                this.vx -= slope.x * GRAVITY * dt;
                this.vz -= slope.y * GRAVITY * dt;
            }
        }
        const { speed } = this;
        const keep = speed > REST_SPEED ? Math.max(0, 1 - (this.friction * dt) / speed) : 0;
        this.vx *= keep;
        this.vz *= keep;
    }
}
