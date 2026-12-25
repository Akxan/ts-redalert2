import { wadeAt } from "@/engine/view3d/things/Bedding";
import { ClipPlayer } from "@/engine/view3d/things/ClipPlayer";
import { findPersonScale } from "@/engine/view3d/things/proportions";
import type { UnitProfile } from "../traffic/UnitProfile";
import { approach, type Body, type DrawnPerson, type GarrisonContext, type MatchPerson, type Point, type Tracer } from "./tools";
import type { Way } from "./Way";
import { setWhereabouts } from "./whereabouts";
/** World units per second at which soldiers walk and run, and how fast they get faster. */
const WALKING = 125;
const RUNNING = 235;
const HASTE = 420;
/** Share per second at which one turns round. */
const TURNING = 11;
/** Share of somebody that a pool covers at most, and the radius of the grass he presses down. */
const WADING = 0.58;
const FEET = 26;
const FULL_TURN = Math.PI * 2;
/** World units from his place in the match at which somebody has caught up, and seconds in which the rest of the way goes. */
const NEAR = 16;
const FADING = 0.35;
/** Numbers for those who leave traces, far from those of the match. */
let nextGuest = 1e9;
/** Somebody on his way in or out. */
export abstract class Walker implements Point {
    x = 0;
    y = 0;
    z = 0;
    /** World units that he has come. */
    at = 0;
    pace = WALKING;
    isGone = false;
    protected angle = 0;
    private readonly guest: number;
    /** @param gate World units of the way until he is in the door */
    constructor(protected readonly ctx: GarrisonContext, private readonly tracer: Tracer, readonly person: MatchPerson, readonly way: Way, readonly gate: number, readonly entrance: number, profile: UnitProfile) {
        this.guest = nextGuest++;
        const walker = this;
        tracer.follow({
            id: this.guest, profile, position: this,
            get direction() {
                return walker.angle * 180 / Math.PI - 90;
            },
            get silent() {
                return !walker.isOutside;
            },
        });
    }
    /** Leaves he traces? */
    protected abstract get isOutside(): boolean;
    leave(): void {
        this.isGone = true;
        this.tracer.leave(this.guest);
    }
    /** Goes on, but not beyond a place. @returns World units that he has made */
    protected go(dt: number, end: number): number {
        const before = this.at;
        this.pace = approach(this.pace, RUNNING, HASTE * dt);
        this.at = Math.max(before, Math.min(end, before + this.pace * dt));
        const angle = this.way.locate(this.at, this);
        if (this.at > before || !before) {
            this.turn(angle, dt);
        }
        return this.at - before;
    }
    protected turn(goal: number, dt: number): void {
        const way = goal - this.angle;
        this.angle += (way - Math.round(way / FULL_TURN) * FULL_TURN) * (1 - Math.exp(-dt * TURNING));
    }
}
/** Somebody whom the match has already taken inside: he makes the last steps up to the door and vanishes in it. */
export class Entering extends Walker {
    private readonly player = new ClipPlayer(0);
    private readonly version: number;
    /** @param stride How far he was with his steps, 0..1 */
    constructor(ctx: GarrisonContext, tracer: Tracer, person: MatchPerson, private readonly body: Body, way: Way, gate: number, entrance: number, profile: UnitProfile, stride = 0) {
        super(ctx, tracer, person, way, gate, entrance, profile);
        this.version = ctx.models.version;
        this.angle = body.angle;
        this.pace = Math.min(RUNNING, Math.max(WALKING, Math.hypot(...body.way ?? [0, 0])));
        way.locate(0, this);
        this.player.drive(body.figure, "Walk", stride);
    }
    get isOutside(): boolean {
        return !this.isGone && this.at < this.gate;
    }
    /** Is he on his way through the door? */
    get isInDoor(): boolean {
        return this.at >= this.gate;
    }
    /** @param end He waits there for whoever goes in before him */
    update(dt: number, end: number): void {
        const { body: { figure, cover, press }, player, ctx: { terrain } } = this, scale = findPersonScale(figure.model);
        const made = this.go(dt, end), isWaiting = dt > 0 && made < dt * 12;
        figure.scale = scale;
        figure.flash = 0;
        const depth = this.isOutside ? wadeAt(terrain, this.x, this.z, figure.model.def.bounds[4] * scale * WADING) : 0;
        figure.place.set(this.x, this.y + depth, this.z);
        figure.face(this.angle);
        if (this.isOutside) {
            press.press(this.x, this.z, FEET);
        }
        cover.update(dt, { speed: made / (dt || 1), warmth: 0.1, isSheltered: !this.isOutside });
        cover.apply(figure);
        player.play(figure, isWaiting ? "Ready" : "Walk");
        player.step(dt, made / scale);
        const { pose } = figure;
        pose.reset();
        player.apply(figure);
        pose.compute();
        if (this.at >= this.way.length) {
            this.remove();
        }
    }
    remove(): void {
        if (!this.isGone) {
            this.leave();
            this.ctx.models.remove(this.body.figure, this.version);
        }
    }
}
/** Somebody whom the match already has outside: the screen shows how he comes out of the door and catches up. */
export class Leaving extends Walker {
    private isFree = false;
    private fading = 0;
    private offsetX = 0;
    private offsetZ = 0;
    private rise = 0;
    private stride: number;
    /** @param wait Seconds until it is his turn */
    constructor(ctx: GarrisonContext, tracer: Tracer, person: MatchPerson, private readonly drawn: DrawnPerson, way: Way, gate: number, entrance: number, profile: UnitProfile, private wait: number) {
        super(ctx, tracer, person, way, gate, entrance, profile);
        this.stride = (person.id * 0.618) % 1;
        this.angle = way.locate(0, this);
        setWhereabouts(person, this);
    }
    get isOutside(): boolean {
        return !this.isGone && this.at > this.gate;
    }
    /** Seconds until he starts. */
    get delay(): number {
        return this.wait;
    }
    /** There is no time to lose. */
    hurry(wait: number): void {
        this.wait = Math.min(this.wait, wait);
        this.pace = RUNNING;
    }
    /** @param end He waits there for the door, or for whoever comes in */
    update(dt: number, end: number): void {
        const { person, drawn, ctx: { models, ground } } = this;
        if (!person.isSpawned || person.isDestroyed || !drawn.poseObj) {
            this.release();
            return;
        }
        const there = drawn.getPosition();
        // Somebody who is hit reacts where he is.
        const isBusy = !!drawn.movement;
        let made = 0;
        if (this.fading > 0) {
            this.fading -= dt;
            const left = Math.max(0, this.fading / FADING);
            this.show(this.offsetX * left, this.offsetZ * left, this.rise * left);
            if (this.fading <= 0) {
                this.release();
            }
            return;
        }
        if (this.wait > 0) {
            this.wait -= dt;
        }
        else if (!isBusy) {
            made = this.isFree ? this.join(there, dt) : this.go(dt, end);
            this.isFree ||= this.at >= this.way.length;
        }
        if (this.isFree) {
            this.y += (ground.mapY(this.x, this.z) - this.y) * (1 - Math.exp(-dt * 8));
        }
        this.offsetX = this.x - there.x;
        this.offsetZ = this.z - there.z;
        this.rise = this.y - there.y;
        this.show(this.offsetX, this.offsetZ, this.rise);
        if (!isBusy) {
            const figure = models.find(person), clip = figure?.model.clip("Walk");
            this.stride = (this.stride + made / ((clip?.way ?? 60) * (figure ? findPersonScale(figure.model) : 1))) % 1;
            drawn.movement = made > 0 ? { clip: "Walk", share: this.stride, heading: this.angle * 180 / Math.PI - 90 } : { heading: this.angle * 180 / Math.PI - 90 };
        }
        if (this.isFree && Math.hypot(this.offsetX, this.offsetZ) < NEAR) {
            this.fading = FADING;
        }
    }
    /** From now on he is where the match has him. */
    release(): void {
        if (!this.isGone) {
            const { drawn, person } = this;
            this.leave();
            setWhereabouts(person);
            drawn.poseObj?.position.set(0, 0, 0);
            drawn.poseObj?.updateMatrix();
            drawn.rise = 0;
        }
    }
    /** Runs straight to his place, which may move on. */
    private join({ x, z }: Readonly<Point>, dt: number): number {
        const wayX = x - this.x, wayZ = z - this.z, way = Math.hypot(wayX, wayZ);
        this.pace = approach(this.pace, RUNNING * 1.15, HASTE * dt);
        const made = Math.min(way, this.pace * dt);
        if (way > 0) {
            this.x += wayX / way * made;
            this.z += wayZ / way * made;
            this.turn(Math.atan2(-wayZ, wayX), dt);
        }
        return made;
    }
    private show(x: number, z: number, up: number): void {
        const { poseObj } = this.drawn;
        poseObj!.position.set(x, 0, z);
        poseObj!.updateMatrix();
        this.drawn.rise = up;
    }
}
