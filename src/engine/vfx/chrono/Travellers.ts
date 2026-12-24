import { Quaternion, Vector3 } from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { Phase, type AfterImage } from "@/engine/view3d/phase/Phase";
import { clamp01, smooth, type ChronoContext } from "./ChronoContext";
import { COURSE_END, type CubeBody, type Cubes } from "./Cubes";
import type { Rupture } from "./Rupture";
/** Share of the way of a rupture at which the first cube leaves, and the last one is gone. */
const FIRST_LEAVES = 0.2;
const LAST_LEAVES = 0.985;
/** Seconds in which a thing is put together again, its frost melts and the light in its seams goes out. */
const ASSEMBLY = 0.8;
const MELTING = 4.5;
const FADING = 1.1;
/** Pieces per second that one hears coming loose. */
const TICKS = 5;
/** Seconds that the eye still sees something where it was. */
const ECHO = 0.55;
export enum Way {
    /** Falls apart, up to the moment of the jump. */
    Leaving = 0,
    /** Is put together again. */
    Arriving = 1,
    /** A weapon takes it out of time, bit by bit. */
    Erased = 2,
    /** Is all there again, and gets warm. */
    Back = 3
}
/** Somebody or something on the way through time. */
export class Traveller {
    phase: Phase;
    body?: CubeBody;
    /** Seconds since the way began. */
    age = 0;
    /** 0 = whole .. `COURSE_END` = nothing of it is left, not even in the air. */
    course = 0;
    /** Not really there until the match lets it go: light runs through its seams. */
    isHeld = false;
    /** Share that is erased, for `Way.Erased`. */
    erased = 0;
    /** What stays behind of a thing that has jumped: belongs to nobody and is taken away at the end. */
    isGhost = false;
    readonly images: AfterImage[] = [];
    constructor(readonly thing: object, public figure: Figure, public way: Way, public rupture: Rupture | undefined, readonly color: number, readonly number: number) {
        this.phase = new Phase(figure.model.def, number);
    }
}
const aside = new Vector3();
/** Keeps the phases of all things that are on their way through time, and their cubes. */
export class Travellers {
    readonly all = new Map<object, Traveller>();
    cubes?: Cubes;
    constructor(private readonly ctx: ChronoContext) { }
    get(thing: object): Traveller | undefined {
        return this.all.get(thing);
    }
    /** @param rupture Where it goes, or where it comes from */
    begin(thing: object, figure: Figure, way: Way, rupture: Rupture | undefined, color: number, number: number): Traveller {
        const known = this.all.get(thing);
        if (known?.figure === figure && known.way !== Way.Back) {
            known.way = way;
            known.rupture = rupture;
            known.age = 0;
            // It may be gone before the next frame, then its cubes come together where it has arrived.
            known.body?.follow(figure);
            return known;
        }
        if (known) {
            this.end(known);
        }
        const traveller = new Traveller(thing, figure, way, rupture, color, number);
        if (known) {
            traveller.phase.frost = known.phase.frost;
            traveller.phase.charge = known.phase.charge;
        }
        this.all.set(thing, traveller);
        return traveller;
    }
    update(dt: number): void {
        for (const traveller of this.all.values()) {
            if (!this.move(traveller, dt)) {
                this.end(traveller);
                this.all.delete(traveller.thing);
            }
        }
    }
    clear(): void {
        this.all.forEach((traveller) => this.end(traveller));
        this.all.clear();
    }
    private end({ figure, phase, body }: Traveller): void {
        if (figure.phase === phase) {
            figure.phase = undefined;
        }
        if (body) {
            this.cubes?.release(body);
        }
    }
    /** @returns False when it is over */
    private move(traveller: Traveller, dt: number): boolean {
        const { thing, way, rupture, phase, isGhost } = traveller, figure = isGhost ? traveller.figure : this.ctx.models.find(thing);
        traveller.age += dt;
        if (figure && figure !== traveller.figure) {
            // It has become something else.
            if (traveller.figure.phase === phase) {
                traveller.figure.phase = undefined;
            }
            traveller.figure = figure;
        }
        if (figure) {
            figure.phase = phase;
        }
        switch (way) {
            case Way.Leaving:
                this.leave(traveller, rupture!);
                break;
            case Way.Arriving:
                this.arrive(traveller);
                break;
            case Way.Erased:
                if (!figure && (thing as { isDestroyed?: boolean }).isDestroyed) {
                    // Something else has ended it, away from the screen. Its cubes must not hang there until the end of the match.
                    traveller.erased = 1;
                }
                this.erase(traveller, dt);
                break;
            default:
                this.warm(traveller, dt);
        }
        const { body, course } = traveller;
        if (body) {
            if (figure && dt > 0 && course > 0 && this.ctx.random.chance(dt * TICKS)) {
                const { place: { x, y, z } } = figure;
                this.ctx.signals.energy.emit({ x, y, z, noise: "cubeTick", strength: this.ctx.random.range(0.4, 1) });
            }
            if (figure) {
                body.follow(figure);
            }
            if (course >= COURSE_END || course <= 0 && traveller.way === Way.Back) {
                this.cubes?.release(body);
                traveller.body = undefined;
            }
        }
        this.echo(traveller, dt);
        if (isGhost || !figure) {
            return !!traveller.body || course < COURSE_END && !!figure;
        }
        return traveller.way !== Way.Back || traveller.isHeld || !phase.isOver;
    }
    /** @param course 0 = whole .. `COURSE_END` */
    private setCourse(traveller: Traveller, course: number, goal: Vector3 | undefined, swirl: number): void {
        const { phase, figure } = traveller;
        traveller.course = course;
        phase.gone = clamp01(course);
        if (course > 0 && course < COURSE_END && !traveller.body && figure.isInView) {
            traveller.body = this.cubes?.take(figure, phase, traveller.color);
        }
        const { body } = traveller;
        if (body) {
            body.course = course;
            body.swirl = swirl;
            if (goal) {
                body.goal.copy(goal);
            }
        }
    }
    private leave(traveller: Traveller, { progress, after, heart }: Rupture): void {
        const { phase } = traveller, share = clamp01((progress - FIRST_LEAVES) / (LAST_LEAVES - FIRST_LEAVES));
        phase.charge = smooth(0, 0.22, progress);
        phase.frost = 0.62 * smooth(0.05, 0.6, progress);
        phase.glare = 1;
        // Slowly at first, a few cubes at the corners, then more and more of them.
        this.setCourse(traveller, after >= 0 ? COURSE_END : Math.min(COURSE_END - 0.001, COURSE_END * Math.pow(share, 1.35)), heart, 2.6);
        // It is a little beside itself.
        const strength = 0.3 * smooth(0.08, 0.3, progress) * (1 - smooth(0.5, 0.8, progress));
        this.shake(traveller, strength, 1);
    }
    private arrive(traveller: Traveller): void {
        const { phase, age, rupture } = traveller, share = clamp01(age / ASSEMBLY);
        phase.charge = 1;
        phase.frost = 0.8;
        this.setCourse(traveller, COURSE_END * Math.pow(1 - share, 1.7), rupture?.heart, 2.2);
        this.shake(traveller, 0.34 * (1 - smooth(0.2, 1, share)), 1.6 * (1 - share));
        if (share >= 1) {
            traveller.way = Way.Back;
            traveller.age = 0;
        }
    }
    /** The way back is slower than the weapon: what has come off returns in its own time. */
    private erase(traveller: Traveller, dt: number): void {
        const { phase, erased, figure: { place }, course, figure } = traveller, height = phase.span.y * 2 * figure.scale;
        phase.charge = Math.min(1, phase.charge + dt * 2.5);
        phase.frost = Math.min(0.7, phase.frost + dt * 0.5);
        const target = Math.pow(clamp01(erased), 0.85) * COURSE_END, step = Math.max((target - course) * dt * 9, dt * 0.35);
        aside.set(place.x, place.y + height * 1.35 + 60, place.z);
        this.setCourse(traveller, course < target ? Math.min(target, course + step) : course, aside, 3.4);
        this.shake(traveller, 0.24, 0.7);
    }
    private warm(traveller: Traveller, dt: number): void {
        const { phase, isHeld, age, course } = traveller;
        if (course > 0) {
            // Somebody let go of it before it was gone.
            this.setCourse(traveller, Math.max(0, course - dt * COURSE_END / 0.9), undefined, 3.4);
        }
        phase.charge = isHeld ? 0.55 + 0.25 * Math.sin(age * 5) : Math.max(0, phase.charge - dt / FADING);
        phase.frost = Math.max(isHeld ? 0.5 : 0, phase.frost - dt / MELTING);
        this.shake(traveller, isHeld ? 0.22 : 0, 0.5);
    }
    /** After-images at its side, that jump from place to place. */
    private shake({ phase: { images, seed }, figure: { place, turn }, images: own, age }: Traveller, strength: number, reach: number): void {
        for (let i = 0; i < 2; i++) {
            const index = images.indexOf(own[i]);
            if (strength <= 0.02) {
                if (index >= 0) {
                    images.splice(index, 1);
                }
                continue;
            }
            const image = own[i] ??= { place: new Vector3(), turn: new Quaternion(), strength: 0 };
            const angle = seed * 1.7 + i * Math.PI + Math.floor(age * 15 + i * 7) * 2.4, far = (10 + 16 * Math.abs(Math.sin(age * 9 + i * 2))) * reach;
            image.place.set(place.x + Math.cos(angle) * far, place.y, place.z + Math.sin(angle) * far);
            image.turn.copy(turn);
            image.strength = strength;
            if (index < 0) {
                images.push(image);
            }
        }
    }
    /** What stays behind for a moment at another place. */
    private echo({ phase: { images }, images: [first, second] }: Traveller, dt: number): void {
        for (let i = images.length - 1; i >= 0; i--) {
            const image = images[i];
            if (image !== first && image !== second && (image.strength -= dt / ECHO) <= 0) {
                images.splice(i, 1);
            }
        }
    }
}
