import { Matrix4, Quaternion, Vector3 } from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { smooth, type ChronoContext } from "../chrono/ChronoContext";
import { walkHull } from "../chrono/modelCubes";
import { Arm, Moment, POINTS } from "./Arm";
import type { ArmMesh } from "./ArmMesh";
import { cutHull, type HullCut } from "./hullCuts";
/** World units between two places at which a hull is measured. */
const STEP = 17;
/** Arms by quality level, two of them are the long ones. */
const ARMS = [6, 4, 5, 6, 8, 10];
/** Length of a ship that belongs to one of them. */
const PER_ARM = 68;
/** Seconds between the first and the last arm that comes out of the water. */
const ONE_BY_ONE = 0.9;
/** Where the body hangs: so far beside the hull, how deep its middle is, and how much its head is lower than its tail. */
const AWAY = 104;
const DRAUGHT = 5;
const STEEP = 0.3;
/** Its own arms hang down in front of it. */
const HANGS = 0.55;
/** Seconds in which it comes to the ship, and in which it dives. */
const COMES = 0.6;
const DIVES = 0.8;
const DEPTH = 130;
const TAU = Math.PI * 2;
const cutsOf = new WeakMap<object, HullCut[]>();
const point = new Vector3(), back = new Quaternion(), away = new Vector3(), yaw = new Quaternion(), pitch = new Quaternion();
const UP = new Vector3(0, 1, 0), RIGHT = new Vector3(0, 0, 1);
/** A squid that holds a ship: its arms come out of the water on both sides and draw tight around the hull. */
export class Grip {
    private readonly arms: Arm[] = [];
    private readonly body?: Figure;
    private readonly version: number;
    /** From the space of the ship to the world, without its size. */
    private readonly ship = new Matrix4();
    private readonly place = new Vector3();
    private angle = 0;
    /** The hull that goes down with it, and seconds until it lets go of that. */
    private wreck?: Matrix4;
    private holds = Infinity;
    /** Where the squid was before, in the world, and where it looked to. */
    private readonly from = new Vector3();
    private readonly fromAngle: number;
    private readonly side: number;
    private readonly half: number;
    private age = 0;
    private left = -1;
    /** @param parasite The squid of the match, which is not on the map now @param tier Quality level */
    constructor(private readonly ctx: ChronoContext, figure: Figure, parasite: any, tier: number) {
        const { random, models } = ctx, cuts = this.measure(figure), { bounds } = figure.model.def, wanted = Math.min(ARMS[tier] ?? 8, Math.max(3, Math.round((bounds[3] - bounds[0]) * figure.scale / PER_ARM)));
        this.follow(figure);
        this.from.copy(parasite.position.worldPosition);
        this.fromAngle = ((parasite.direction ?? 0) + 90) * Math.PI / 180;
        // It holds on where it came from.
        this.side = away.copy(this.from).sub(this.place).applyQuaternion(back.copy(figure.turn).invert()).z >= 0 ? 1 : -1;
        this.half = cuts.reduce((most, { half }) => Math.max(most, half), 40);
        const flat = [...cuts].sort((a, b) => a.top - b.top).slice(0, Math.max(3, Math.ceil(cuts.length * 0.75))).sort((a, b) => a.x - b.x);
        for (let i = 0; i < wanted && flat.length; i++) {
            const cut = flat[Math.floor((i + 0.5) / wanted * flat.length)], side = i % 2 ? -this.side : this.side;
            this.arms.push(new Arm(cut, side, i === 1 || i === wanted - 2, 0.12 + ONE_BY_ONE * random.next(), random));
        }
        this.version = models.version;
        this.body = models.make("SQD", parasite.owner?.color.asHex());
        if (this.body) {
            this.body.wet = 1;
            this.body.rust = 0;
            this.bend(0);
            this.swim();
        }
    }
    /** Nothing of it is above the water any more. */
    get isGone(): boolean {
        return this.left > DIVES && this.arms.every(({ isGone }) => isGone);
    }
    get isLeaving(): boolean {
        return this.left >= 0;
    }
    /** It takes the ship down with it. */
    get isDragging(): boolean {
        return !!this.wreck;
    }
    /** The ship, as the match shows it. */
    follow({ place, turn, angle }: Figure): void {
        this.ship.makeRotationFromQuaternion(turn).setPosition(place);
        this.place.copy(place);
        this.angle = angle;
    }
    /** The hull that goes down. @param holds Seconds until its last air is gone */
    drag(wreck: Matrix4, holds: number): void {
        this.wreck = wreck;
        this.holds = holds + 1.1;
        this.arms.forEach((arm) => arm.squeeze(1));
    }
    letGo(): void {
        if (!this.isLeaving) {
            this.left = 0;
            this.arms.forEach((arm) => arm.letGo(this.ctx.random.range(0, 0.35)));
        }
    }
    /** The match shakes the ship: it hurts it. */
    squeeze(): void {
        const { ctx: { random, kit, signals }, place: { x, y, z }, arms, half } = this;
        arms.forEach((arm) => arm.squeeze(random.range(0.7, 1)));
        signals.creak.emit({ x, y: y + 20, z, size: 1.5 });
        signals.energy.emit({ x, y: y + 10, z, noise: "tentacleSlap", strength: 0.45 });
        for (const { foot } of arms) {
            point.set(foot.x + random.spread(30), 0, (half + random.range(4, 30)) * Math.sign(foot.z)).applyMatrix4(this.ship);
            kit.splash(point.x, y, point.z, random.range(0.7, 1.3));
            // Wherever the water is struck it gets white, so only small places of it.
            random.chance(0.5) && signals.ripple.emit({ x: point.x, z: point.z, radius: random.range(30, 52), height: 12 });
        }
    }
    update(dt: number, time: number): void {
        this.age += dt;
        if (this.wreck) {
            this.ship.copy(this.wreck);
            if ((this.holds -= dt) < 0) {
                this.letGo();
            }
        }
        if (this.isLeaving) {
            this.left += dt;
        }
        for (const arm of this.arms) {
            const moment = arm.update(dt, time);
            if (moment !== Moment.None) {
                this.sound(arm, moment);
            }
            this.drip(arm, dt);
        }
        if (this.body && this.version === this.ctx.models.version) {
            this.bend(time);
            this.swim(time);
        }
    }
    draw(mesh: ArmMesh): void {
        for (const arm of this.arms) {
            if (!arm.isHidden) {
                mesh.add(arm, this.ship);
            }
        }
    }
    remove(): void {
        this.body && this.ctx.models.remove(this.body, this.version);
    }
    private sound(arm: Arm, moment: Moment): void {
        const { ctx: { kit, signals, random, amount }, place: { y }, ship } = this, { x, z } = arm.foot, isUp = moment === Moment.Rises;
        if (moment === Moment.Hits) {
            const { spine } = arm, middle = Math.round(POINTS * 0.55) * 4;
            point.set(spine[middle], spine[middle + 1], spine[middle + 2]).applyMatrix4(ship);
            // What was in its skin sprays over the deck.
            kit.burst(kit.droplet, amount(12), point.x, point.y + 8, point.z, 190, 260);
            signals.energy.emit({ x: point.x, y: point.y, z: point.z, noise: "tentacleSlap", strength: random.range(0.8, 1) });
            signals.creak.emit({ x: point.x, y: point.y, z: point.z, size: 0.9 });
            return;
        }
        point.set(x, 0, z).applyMatrix4(ship);
        kit.splash(point.x, y, point.z, isUp ? 1.7 : 1.1);
        signals.splash.emit({ x: point.x, y, z: point.z, size: isUp ? 2 : 1.2 });
        signals.ripple.emit({ x: point.x, z: point.z, radius: isUp ? 50 : 38, height: isUp ? 18 : -14 });
    }
    /** Water runs off an arm that is in the air. */
    private drip(arm: Arm, dt: number): void {
        const { ctx: { random, particles, kit, amount }, ship, place: { y } } = this, { spine } = arm;
        for (let i = random.round(amount(16) * arm.wetness * dt); i > 0; i--) {
            const at = random.int(3, POINTS - 2) * 4;
            point.set(spine[at], spine[at + 1] - spine[at + 3], spine[at + 2]).applyMatrix4(ship);
            if (point.y > y + 4) {
                particles.spawn(kit.droplet, point.x, point.y, point.z, random.spread(24), random.range(-30, 40), random.spread(24));
            }
        }
    }
    private swim(time = 0): void {
        const { body, side, half, from, fromAngle, angle, place } = this, { sin, cos } = Math;
        if (!body) {
            return;
        }
        const come = smooth(0, COMES, this.age), dive = this.left < 0 ? 0 : (this.left / DIVES) ** 2, wreck = this.wreck ? Math.max(0, place.y - this.wreck.elements[13]) : 0;
        // Beside the ship, with its head at the hull.
        const beside = (half + AWAY) * side, goalX = place.x + sin(angle) * beside, goalZ = place.z + cos(angle) * beside, goalAngle = angle + side * (Math.PI / 2 + 0.3);
        const turn = ((goalAngle - fromAngle) % TAU + TAU + Math.PI) % TAU - Math.PI;
        body.place.set(from.x + (goalX - from.x) * come, place.y - DRAUGHT + 4 * sin(time * 1.15) - 46 * sin(Math.PI * come) * (1 - come * 0.4) - DEPTH * dive - wreck, from.z + (goalZ - from.z) * come);
        yaw.setFromAxisAngle(UP, fromAngle + turn * come + 0.06 * sin(time * 0.9));
        pitch.setFromAxisAngle(RIGHT, -STEEP * come - 0.7 * Math.min(1, dive) + 0.05 * sin(time * 1.3));
        body.turn.copy(yaw).multiply(pitch);
        // It pumps.
        body.scale = 1 + 0.022 * Math.sin(time * 2.6);
        body.isVisible = dive < 1.1;
    }
    /** Its own short arms reach below the hull. */
    private bend(time: number): void {
        const { pose, model: { def: { parts } } } = this.body!;
        parts.forEach(({ name }, i) => {
            if (name.startsWith("fin")) {
                pose.turn(i, 1, 0, 0, (name === "finL" ? 1 : -1) * 0.35 * Math.sin(time * 2.6));
            }
            else if (/^(arm|long)/.test(name)) {
                pose.turn(i, 0, 0, 1, -HANGS * (name.startsWith("long") ? 0.6 : 0.8) + 0.13 * Math.sin(time * 2 + i));
            }
        });
        pose.compute();
    }
    /** Ships of one kind have the same hull. */
    private measure(figure: Figure): HullCut[] {
        const { model, scale, place, turn } = figure, { bounds } = model.def;
        let cuts = cutsOf.get(model);
        if (!cuts) {
            const places: number[] = [];
            back.copy(turn).invert();
            walkHull(figure, STEP, (at) => {
                point.copy(at).sub(place).applyQuaternion(back);
                places.push(point.x, point.y, point.z);
            });
            cutsOf.set(model, cuts = cutHull(places, bounds[0] * scale, bounds[3] * scale));
        }
        return cuts;
    }
}
