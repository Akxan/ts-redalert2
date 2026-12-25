import type { Lookout, Post } from "@/engine/view3d/garrison/plan";
import { canStand, crouch, place } from "@/engine/view3d/garrison/stance";
import type { Figure } from "@/engine/view3d/model/Figure";
import { findPersonScale } from "@/engine/view3d/things/proportions";
import type { VfxRandom } from "../core/VfxRandom";
import { smooth, type Point } from "./tools";
/** What he does right now. */
export enum Act {
    /** Out of sight, on his way through the house or behind the wall. */
    Hidden,
    Watching,
    /** Below the sill until it is quiet again. */
    Ducking,
    /** Behind the wall to another window of the same room. */
    Walking,
    /** Hit, he falls back into the room. */
    Falling
}
/** Seconds to come up, to go down, and how much faster that is in a hurry. */
const RISING = 0.42;
const DUCKING = 0.2;
const HURRY = 3;
/** Seconds of a shot, the rifle kicks back in the first third of it. */
const SHOT = 0.34;
/** Share per second at which he turns to something, and radians he turns aside at most. */
const TURNING = 6;
const MOST_ASIDE = 0.95;
/** Seconds until he looks somewhere else. */
const LOOKING: readonly [number, number] = [0.9, 3.4];
/** World units per second behind a wall, bent down, and how far from it. */
const PACE = 135;
const BEHIND = 27;
/** Share of a step on the way to the ground: he walks with bent knees. */
const STOOPED = 0.22;
/** Seconds in which somebody falls, and how far back. */
const FALL = 0.75;
const BACK = 26;
const FALLS = ["Die1", "Die1_2", "Die1_3"] as const;
/** One of the soldiers in a house. */
export class Defender {
    act = Act.Hidden;
    /** Seconds until he does the next thing. */
    wait = 0;
    /** Number of his place, and of the one he goes to. */
    post: number;
    next = -1;
    /** When he fired last, in seconds. */
    firedAt = -Infinity;
    isLeaving = false;
    private up = 0;
    private aside = 0;
    private goal = 0;
    private look = 0;
    private kick = 0;
    private at = 0;
    private isHasty = false;
    private bentFor = -1;
    private shownUp = -1;
    private shownAside = 0;
    private x = 0;
    private y = 0;
    private z = 0;
    private readonly fall: string;
    constructor(readonly figure: Figure, post: number, private readonly random: VfxRandom) {
        this.post = post;
        this.fall = random.pick(FALLS);
        figure.scale = findPersonScale(figure.model);
        figure.isVisible = false;
        figure.wet = 0;
        figure.snow = 0;
    }
    static fits(figure: Figure): boolean {
        return canStand(figure);
    }
    /** Is he at his window, with his head up? */
    get isUp(): boolean {
        return this.act === Act.Watching && this.up > 0.6;
    }
    /** Can he be hit there? */
    get isExposed(): boolean {
        return this.act === Act.Watching && this.up > 0.25;
    }
    /** Comes to a window after some seconds. */
    come(post: number, wait: number): void {
        this.post = post;
        this.act = Act.Hidden;
        this.wait = wait;
        this.up = 0;
        this.figure.isVisible = false;
    }
    /** @param angle Radians beside the direction of the window, to the left for who looks out */
    aim(angle: number, isSudden = false): void {
        this.goal = Math.max(-MOST_ASIDE, Math.min(MOST_ASIDE, angle));
        this.look = this.random.range(...LOOKING);
        if (isSudden) {
            this.aside = this.goal;
        }
    }
    fire(time: number): void {
        this.firedAt = time;
        this.kick = 0.001;
        this.up = 1;
        this.isHasty = true;
        this.act = Act.Watching;
    }
    duck(seconds: number): void {
        if (this.act === Act.Watching) {
            this.act = Act.Ducking;
            this.wait = seconds;
        }
    }
    /** @param seconds Until somebody takes his place */
    drop(seconds: number): void {
        this.act = Act.Falling;
        this.at = 0;
        this.wait = seconds;
        this.figure.pose.keep();
    }
    /** Goes to another window, seen through those between them if it is the same room. */
    walk(next: number, isSameRoom: boolean): void {
        this.next = next;
        this.act = isSameRoom ? Act.Walking : Act.Hidden;
        this.wait = isSameRoom ? 0 : this.random.range(0.9, 2.3);
        this.at = -1;
        if (!isSameRoom) {
            this.isHasty = false;
        }
    }
    /**
     * @param house Origin of the house in the world
     * @returns Whether he has come to a new window
     */
    update(dt: number, house: Readonly<Point>, windows: readonly Lookout[], posts: readonly Post[], isShown: boolean): boolean {
        const { figure } = this;
        this.look -= dt;
        switch (this.act) {
            case Act.Hidden:
                if (this.lower(dt)) {
                    this.wait -= dt;
                    figure.isVisible = false;
                    if (this.wait <= 0 && !this.isLeaving) {
                        this.arrive();
                        return true;
                    }
                }
                break;
            case Act.Ducking:
                this.lower(dt);
                this.wait -= dt;
                if (this.wait <= 0) {
                    this.act = Act.Watching;
                }
                break;
            case Act.Walking:
                if (this.lower(dt)) {
                    return this.stroll(dt, house, windows, posts);
                }
                break;
            case Act.Falling:
                this.collapse(dt, house, windows[posts[this.post].window], posts[this.post]);
                return false;
            case Act.Watching:
                this.up = Math.min(1, this.up + dt / RISING * (this.isHasty ? HURRY : 1));
                figure.isVisible = true;
                if (this.look <= 0) {
                    this.aim(this.random.spread(0.75));
                }
                break;
        }
        if (this.kick > 0) {
            this.kick += dt / SHOT;
            this.kick = this.kick >= 1 ? 0 : this.kick;
        }
        this.aside += (this.goal - this.aside) * (1 - Math.exp(-dt * TURNING));
        if (figure.isVisible && isShown) {
            this.stand(house, windows[posts[this.post].window], posts[this.post]);
        }
        return false;
    }
    /** Puts him to his window right away, for a shot. */
    stand(house: Readonly<Point>, window: Lookout, post: Post): void {
        const { figure } = this, isBent = this.bentFor === post.window && !this.kick;
        if (!isBent) {
            crouch(figure, window, Math.min(1, this.kick * 1.4));
            this.bentFor = this.kick ? -1 : post.window;
        }
        else if (Math.abs(this.shownUp - this.up) + Math.abs(this.shownAside - this.aside) + Math.abs(this.x - house.x) + Math.abs(this.y - house.y) + Math.abs(this.z - house.z) < 0.002) {
            return;
        }
        place(figure, house, window, post, { up: smooth(this.up), aside: this.aside, kick: 0 });
        this.shownUp = this.up;
        this.shownAside = this.aside;
        this.x = house.x;
        this.y = house.y;
        this.z = house.z;
    }
    private arrive(): void {
        if (this.next >= 0) {
            this.post = this.next;
            this.next = -1;
        }
        this.act = Act.Watching;
        this.isHasty = false;
        this.bentFor = -1;
        this.aim(this.random.spread(0.5));
    }
    /** @returns Whether he is out of sight */
    private lower(dt: number): boolean {
        this.up = Math.max(0, this.up - dt / DUCKING);
        this.isHasty = false;
        return this.up <= 0;
    }
    /** @returns Whether he is there */
    private stroll(dt: number, house: Readonly<Point>, windows: readonly Lookout[], posts: readonly Post[]): boolean {
        const { figure } = this, from = posts[this.post], to = posts[this.next], a = windows[from.window], b = windows[to.window];
        const startX = a.x + a.nz * from.along - a.nx * BEHIND, startZ = a.z - a.nx * from.along - a.nz * BEHIND;
        const wayX = b.x + b.nz * to.along - b.nx * BEHIND - startX, wayZ = b.z - b.nx * to.along - b.nz * BEHIND - startZ, length = Math.hypot(wayX, wayZ) || 1;
        this.at = Math.max(0, this.at) + dt * PACE;
        const share = Math.min(1, this.at / length), clip = figure.model.clip("Walk"), down = figure.model.clip("Down"), { pose } = figure;
        if (clip) {
            pose.playClip(clip, (this.at / figure.scale / (clip.way ?? 60) % 1) * clip.frames.length);
            down && pose.mix(down.frames[Math.floor(down.frames.length * 0.4)], STOOPED);
            pose.compute();
        }
        figure.isVisible = true;
        figure.face(Math.atan2(-wayZ, wayX));
        figure.place.set(house.x + startX + wayX * share, house.y + a.floor + (b.floor - a.floor) * share, house.z + startZ + wayZ * share);
        this.bentFor = -1;
        if (share >= 1) {
            figure.isVisible = false;
            this.arrive();
            return true;
        }
        return false;
    }
    private collapse(dt: number, house: Readonly<Point>, window: Lookout, { along }: Post): void {
        const { figure, fall } = this, { pose } = figure, clip = figure.model.clip(fall) ?? figure.model.clip(FALLS[0]);
        this.at += dt / FALL;
        this.wait -= dt;
        if (this.at < 1.1 && clip) {
            const share = Math.min(1, this.at);
            pose.playClip(clip, share * (clip.frames.length - 1));
            pose.blend(Math.min(1, share / 0.25));
            pose.compute();
            const { x, z, nx, nz } = window, back = Math.max(0, window.depth) - 8 - BACK * smooth(share), start = figure.place.y - house.y;
            figure.face(Math.atan2(-nz, nx) + this.aside);
            figure.place.set(house.x + x + nx * back + nz * along, house.y + start + (window.floor - start) * Math.min(1, dt * 6 + share * share * 0.4), house.z + z + nz * back - nx * along);
        }
        else if (this.at > 5) {
            figure.isVisible = false;
        }
        this.bentFor = -1;
        if (this.wait <= 0) {
            figure.isVisible = false;
            this.act = Act.Hidden;
            this.up = 0;
        }
    }
}
