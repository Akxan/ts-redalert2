import { WATER_DROP } from "@/engine/view3d/ground/waterShader";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { GRAVITY } from "../core/BodyPool";
import { Surface } from "../core/GroundModel";
import { Film } from "../core/OpenWater";
import { SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import type { Blast, WakeCall } from "../core/VfxSignals";
import { fallHard } from "../horde/stomp";
import type { Bleeding } from "./Bleeding";
import { Budget } from "./Budget";
import { FLOATING_DEPTH, MOST_SNOW, Pose, type Corpse } from "./Corpse";
import { CorpseLayer, DARKEN_SECONDS, FADE_SECONDS, FLOAT_SECONDS, SINK_SECONDS } from "./CorpseLayer";
import type { CrushTrail, Vehicle } from "./CrushTrail";
import { Place } from "./deathPlan";
import type { Doll } from "./doll/Doll";
import { Dolls } from "./doll/Dolls";
import { PACE } from "./doll/pace";
import { Limb, LIMBS } from "./figureCutter";
import { FALL_HEIGHT, findBed, findFooting, measureSlope, THICKNESS } from "./footing";
import type { Fragments, Push } from "./Fragments";
import type { GoreSprites } from "./goreSprites";
import { measureShove, shoveBody, type Shove } from "./shove";
import type { Look, Picture, SoldierArt } from "./SoldierArt";
import { thud } from "./thud";
import { FLAT, TILTED, tipOver } from "./tipping";
const CAPACITY = 150;
/** Share of the marks on the ground that may be bodies. */
const SHARE = 0.18;
const DECAY_SECONDS = 260;
/** How often every body looks for slow changes around it: snow, water, ground that gives way. */
const CARE_SECONDS = 0.5;
/** Floating and fading is drawn in steps, like everything in this style. */
const REDRAW_SECONDS = 0.12;
const SNOW_SECONDS = 90;
const WHEEL_REACH = 62;
/** Older blood is dry and leaves no tracks. */
const FRESH_SECONDS = 45;
const MOST_TORN = 4;
/** Seconds between two attempts to give figures to those who lie there as pictures. */
const REBUILD_SECONDS = 0.5;
/** World units per second at which a body slides into a new crater or comes up in rising water. */
const SETTLE_SPEED = 170;
/** Rise per length from which a body does not stay where it drops. */
const STEEP = 0.4;
/** Figures are dearer than pictures. */
const MOST_FIGURES: Record<QualityProfile["tier"], number> = {
    [EffectsQuality.Minimal]: 8, [EffectsQuality.Low]: 16, [EffectsQuality.Medium]: 40, [EffectsQuality.High]: 80, [EffectsQuality.Ultra]: 130,
};
/** Who does not want to see blood has the bodies out of his sight soon. */
const TIDY_SECONDS = 30;
/** Radians per second at which a figure begins to fall over, and the world units per second with which it is pushed. */
const TIPPING = 1.6;
const NUDGE = 70;
/** World units by which the ground sinks or water rises below a body, and by which its slope changes, until it moves again. */
const SAGGING = 4;
const TURNING = 0.16;
/** Later contacts with the ground count from this speed on. */
const LOUD = 260;
/** Share of its speed that a body keeps in the water, and the one of the wind that it gets. */
const DRIFT = 0.08;
const SAIL = 0.05;
/** Seconds that a figure drifts on open water, the seconds in which it bleeds there, and those in which it goes down. */
const ADRIFT_SECONDS = [24, 42] as const;
const BLEEDING_SECONDS = 9;
/** Black film on the water per blood of one of the dead who walk again. */
const OLD_FILM = 0.3;
const DROWNING_SECONDS = 5;
/** Water has no slope. */
/** World units around a place in which somebody who gets up there has lain: the blow that killed him has thrown him, too, and the match gives him another corner of the cell. */
const WAKE_REACH = 300;
const LEVEL = { x: 0, y: 0 };
const incline = { x: 0, y: 0 };
interface Point {
    x: number;
    y: number;
    z: number;
}
export type Placing = Partial<Pick<Corpse, "image" | "palette" | "flags" | "burnt" | "flat" | "isCovered" | "isHidden" | "isAsh" | "doll" | "vx" | "vz" | "tilt" | "tipping">>;
/** The dead: lying, thrown about by explosions, afloat, sinking, below snow. */
export class Corpses {
    /** The 3D figures of the dead. Everything here moves them, and as long as there is one no picture is shown. */
    readonly dolls: Dolls;
    private corpses: Corpse[] = [];
    private layer: CorpseLayer;
    private limit = 0;
    private time = 0;
    private sinceDraw = 0;
    private airborne = false;
    private shreds = new Budget(6, 6);
    /** Has to be drawn again at once, or with the next step of what changes slowly. */
    private dirty = false;
    /** Whether the 3D view was there in the last frame. */
    private wasShown = false;
    /** Seconds until bodies without a figure are given one. */
    private rebuildIn = Infinity;
    private changing = false;
    private lightVersion = 0;
    constructor(private ctx: VfxContext, { cloud }: GoreSprites, private art: SoldierArt, private fragments: Fragments,
        private bleeding: Bleeding, private trail: CrushTrail) {
        this.dolls = new Dolls(ctx);
        this.layer = new CorpseLayer(ctx, art, cloud, CAPACITY);
        this.applyQuality();
    }
    get count(): number {
        return this.corpses.length;
    }
    get all(): readonly Corpse[] {
        return this.corpses;
    }
    applyQuality(): void {
        this.limit = Math.min(CAPACITY - 10, Math.max(8, Math.round(this.ctx.quality.maxDecals * SHARE)));
    }
    /** From now on somebody lies here. */
    lay(look: Look, place: Point, picture: Picture, placing: Placing = {}): Corpse {
        return this.add(look, place, picture, Pose.Lying, placing);
    }
    /** Shows a body that was laid hidden. */
    show(corpse: Corpse, picture: Picture = corpse.picture): void {
        corpse.picture = picture;
        corpse.palette = picture.palette;
        corpse.isHidden = false;
        this.dirty = true;
    }
    /** Somebody falls over the way the match shows it elsewhere, or his figure falls the way he was pushed. */
    topple(look: Look, push: Push, doll?: Doll): Corpse {
        const fall = this.art.fall(look), limp = doll?.letGo();
        if (doll && limp) {
            const { random } = this.ctx, angle = push.dirX || push.dirZ ? Math.atan2(push.dirZ, push.dirX) + random.spread(0.4) : random.next() * Math.PI * 2;
            const x = Math.cos(angle), z = Math.sin(angle);
            limp.twirl(z * TIPPING, 0, -x * TIPPING, push);
            limp.steer(x * NUDGE, z * NUDGE);
            limp.stiffen(random.range(30, 160), random.range(0.3, 0.8));
            limp.takeOff();
            return this.add(look, push, this.art.last(look), Pose.Flying, { doll });
        }
        if (doll || fall) {
            return this.add(look, push, fall ?? this.art.last(look), Pose.Falling,
                doll && { doll, vx: push.dirX, vz: push.dirZ, tilt: TILTED, tipping: TIPPING });
        }
        return this.lay(look, push, this.art.last(look), this.pickView(this.art.last(look)));
    }
    /**
     * A whole body flies or drops. `blood` runs out where it lands.
     * @param doll His figure, the 3D view makes one for whoever has none. One that falls by itself already goes on with that
     */
    throw(look: Look, place: Point, vx: number, vy: number, vz: number, blood: number, doll?: Doll): Corpse {
        const picture = this.art.lying(look), isLimp = !!doll?.limp;
        if (!doll) {
            doll = this.dolls.make(look, place);
            doll?.curl(place);
        }
        const corpse = this.add(look, place, picture, Pose.Flying, { ...this.pickView(picture), doll });
        corpse.blood = blood;
        if (!isLimp) {
            this.launch(corpse, vx, vy, vz);
        }
        return corpse;
    }
    /** Somebody is dead in the water already. */
    float(look: Look, place: Point, vx: number, vz: number, doll: Doll): Corpse {
        const picture = this.art.lying(look);
        return this.add(look, place, picture, Pose.Floating, { ...this.pickView(picture), doll, vx, vz });
    }
    /** Which of the lying views, for variety. */
    pickView({ sprite }: Picture): Placing {
        const { random } = this.ctx;
        return { image: random.int(0, sprite.variants * sprite.frames - 1), flags: random.chance(0.5) ? SpriteFlag.FlipX : SpriteFlag.None };
    }
    /** An explosion throws bodies about, close to a strong one they do not stay in one piece. */
    blast(blast: Blast): void {
        const { power, kind } = blast;
        const burns = kind === "fire" || kind === "nuke", tears = power > 0.7 && this.ctx.source.settings.gore.value;
        let torn = 0;
        for (let i = this.corpses.length - 1; i >= 0; i--) {
            const corpse = this.corpses[i];
            const shove = corpse.pose === Pose.Lying && !corpse.flat ? measureShove(this.ctx.random, corpse, blast) : undefined;
            if (!shove) {
                continue;
            }
            if (corpse.isCovered) {
                this.shred(corpse, shove);
                continue;
            }
            if (burns && corpse.water <= FLOATING_DEPTH) {
                corpse.burnt = true;
                corpse.palette = this.art.charred(corpse.picture);
            }
            if (tears && shove.closeness > 0.6 && torn < MOST_TORN) {
                torn++;
                if (!this.tear(corpse, shove)) {
                    this.remove(i);
                    continue;
                }
            }
            else {
                this.reopen(corpse);
            }
            const limp = corpse.doll?.letGo();
            if (limp) {
                corpse.snow = 0;
                corpse.isLimp = true;
                shoveBody(limp, shove, blast, this.ctx.random);
                this.change(corpse, Pose.Flying);
                continue;
            }
            const { dirX, dirZ, speed } = shove;
            this.launch(corpse, dirX * speed * 0.45, speed * this.ctx.random.range(0.6, 0.95), dirZ * speed * 0.45);
        }
    }
    /** Nobody lies within a radius any more. @param isAtOnce Nobody sees it */
    sweep(x: number, z: number, radius: number, isAtOnce: boolean): void {
        for (const corpse of this.corpses) {
            if (corpse.pose === Pose.Lying && Math.hypot(corpse.x - x, corpse.z - z) < radius) {
                corpse.left = isAtOnce ? 0 : Math.min(corpse.left, FADE_SECONDS);
            }
        }
    }
    /** Vehicles do not stop for the dead. */
    runOver(vehicles: readonly (Vehicle & { rules?: { crusher?: boolean } })[]): void {
        for (const vehicle of vehicles) {
            if (!vehicle.isSpawned || !vehicle.rules?.crusher) {
                continue;
            }
            const { x, y, z } = vehicle.position.worldPosition;
            for (const corpse of this.corpses) {
                if (corpse.pose === Pose.Lying && !corpse.flat && corpse.water <= FLOATING_DEPTH &&
                    Math.abs(corpse.x - x) < WHEEL_REACH && Math.abs(corpse.z - z) < WHEEL_REACH &&
                    Math.abs(corpse.y - y) < FALL_HEIGHT) {
                    this.flatten(corpse, vehicle);
                }
            }
        }
    }
    update(dt: number): void {
        this.time += dt;
        this.sinceDraw += dt;
        this.shreds.refill(dt);
        if (this.dolls.isShown !== this.wasShown) {
            this.wasShown = this.dolls.isShown;
            this.rebuildIn = this.wasShown ? 0 : Infinity;
        }
        this.rebuildIn -= dt;
        if (this.rebuildIn <= 0) {
            // The models of some of them may still be on their way.
            this.rebuildIn = this.rebuild() ? REBUILD_SECONDS : Infinity;
        }
        let airborne = false;
        for (let i = this.corpses.length - 1; i >= 0; i--) {
            const corpse = this.corpses[i];
            corpse.since += dt;
            corpse.left -= dt;
            if (corpse.doll?.isGone) {
                // The view that had his figure is closed.
                corpse.doll = undefined;
                this.dirty = true;
            }
            if (corpse.isCovered && !corpse.isCovered()) {
                corpse.isCovered = undefined;
            }
            corpse.age += corpse.isCovered ? 0 : dt;
            if (this.sleeps(corpse, dt)) {
                continue;
            }
            if (corpse.left <= 0 || !this.move(corpse, dt) || (corpse.pose === Pose.Floating && !corpse.doll && this.launchBody(corpse))) {
                this.remove(i);
                continue;
            }
            if (corpse.doll) {
                if (!this.dolls.drive(corpse.doll, (doll) => this.play(corpse, doll))) {
                    this.remove(i);
                }
                continue;
            }
            airborne ||= corpse.pose === Pose.Flying || corpse.pose === Pose.Falling;
            this.changing ||= corpse.pose >= Pose.Floating || corpse.water > FLOATING_DEPTH || corpse.left < FADE_SECONDS ||
                (corpse.age > 0 && corpse.age < DARKEN_SECONDS + 1);
        }
        this.dolls.update(dt);
        this.draw(airborne);
    }
    clear(): void {
        this.corpses.length = 0;
        this.dirty = true;
    }
    dispose(): void {
        this.dolls.clear();
        this.layer.dispose();
    }
    private add(look: Look, { x, y, z }: Point, picture: Picture, pose: Pose, placing: Placing = {}): Corpse {
        const { corpses } = this;
        const corpse: Corpse = {
            look, picture, image: 0, palette: picture.palette, flags: SpriteFlag.None, pose, since: 0, age: 0, x, y, z,
            vx: 0, vy: 0, vz: 0, turn: 0, spin: 0, blood: 0, snow: 0, water: 0, bed: y, buried: 0, careIn: 0,
            burnt: false, flat: false, isHidden: false, left: this.ctx.source.settings.gore.value ? DECAY_SECONDS : TIDY_SECONDS,
            tilt: 0, tipping: 0, laid: y, slope: { x: 0, y: 0 }, isLimp: !!placing.doll?.limp, ...placing,
        };
        if (corpses.length >= CAPACITY) {
            corpses.shift();
        }
        corpses.push(corpse);
        if (!corpse.doll && this.dolls.isShown) {
            this.rebuildIn = Math.min(this.rebuildIn, REBUILD_SECONDS);
        }
        const most = this.dolls.isShown ? Math.min(this.limit, MOST_FIGURES[this.ctx.quality.tier]) : this.limit;
        for (let i = 0; i < corpses.length - most; i++) {
            corpses[i].left = Math.min(corpses[i].left, FADE_SECONDS);
        }
        this.dirty = true;
        return corpse;
    }
    /**
     * Somebody who lies at this place gets up: from now on another figure shows him.
     * @param isRisen He has been one of the dead already
     * @returns Where he lay, and where to with his head
     */
    wake(x: number, z: number, isRisen: boolean): WakeCall["body"] {
        let nearest = -1, least = WAKE_REACH;
        this.corpses.forEach(({ x: cx, z: cz, flat, isAsh, look }, index) => {
            const way = Math.hypot(cx - x, cz - z);
            if (way < least && !flat && !isAsh && !!look.risen === isRisen) {
                nearest = index;
                least = way;
            }
        });
        if (nearest < 0) {
            return undefined;
        }
        const { x: lies, z: there, doll } = this.corpses[nearest], head = doll?.facing;
        this.dolls.remove(doll);
        this.remove(nearest);
        return { x: lies, z: there, head };
    }
    private remove(index: number): void {
        this.corpses.splice(index, 1);
        this.dirty = true;
    }
    private draw(airborne: boolean): void {
        const { version } = this.ctx.light;
        if (this.dirty || version !== this.lightVersion || (this.changing && this.sinceDraw >= REDRAW_SECONDS)) {
            this.layer.drawGround(this.corpses, this.time);
            this.dirty = this.changing = false;
            this.lightVersion = version;
            this.sinceDraw = 0;
        }
        if (airborne || this.airborne) {
            this.layer.drawAirborne(this.corpses);
        }
        this.airborne = airborne;
    }
    /**
     * The 3D view is back: whoever died in front of the classic one gets a figure at once, so that nobody lies there as a flat picture.
     * @returns Whether somebody still has none
     */
    private rebuild(): boolean {
        let isMissing = false;
        for (const corpse of this.corpses) {
            if (!corpse.isAsh && !corpse.isCovered && (!corpse.doll || corpse.doll.isGone)) {
                corpse.doll = this.dolls.make(corpse.look, corpse);
                corpse.isLimp = corpse.pose === Pose.Floating && !!corpse.doll?.letGo();
                corpse.careIn = 0;
                corpse.doll ? this.dirty = true : isMissing = true;
            }
        }
        return isMissing;
    }
    private change(corpse: Corpse, pose: Pose): void {
        corpse.pose = pose;
        corpse.since = 0;
        this.dirty = true;
    }
    /** Lies where he is going to lie, and his figure shows all there is to know about him. Until he looks round the next time nothing happens. */
    private sleeps(corpse: Corpse, dt: number): boolean {
        const { doll } = corpse;
        if (this.ctx.ground.motion.stepAt(corpse.x, corpse.z)) {
            // The ground takes him along.
            return false;
        }
        if (!doll || corpse.pose !== Pose.Lying || corpse.isLimp || corpse.left <= 0 || corpse.careIn <= dt || corpse.y !== corpse.bed || corpse.isCovered || corpse.isMelting ||
            corpse.flat !== doll.isFlat || (corpse.burnt && !doll.isBurnt) || !doll.isAsleep) {
            return false;
        }
        corpse.careIn -= dt;
        doll.hold();
        return true;
    }
    /** Returns false when it is gone. */
    private move(corpse: Corpse, dt: number): boolean {
        // Somebody on whom he lay may be gone, and he falls without being told to.
        corpse.isLimp ||= !!corpse.doll?.limp;
        if (corpse.isLimp && corpse.doll && corpse.pose !== Pose.Sinking) {
            this.follow(corpse, corpse.doll);
            if (corpse.pose === Pose.Floating) {
                this.drift(corpse, dt);
            }
            return true;
        }
        switch (corpse.pose) {
            case Pose.Lying:
                return !!corpse.isCovered || this.rest(corpse, dt);
            case Pose.Falling:
                if (corpse.doll) {
                    tipOver(corpse, dt, true);
                    if (corpse.tilt === FLAT) {
                        corpse.doll.findMiddle(corpse);
                        // For the case that the view changes and a picture has to show him.
                        corpse.picture = this.art.last(corpse.look);
                        this.settle(corpse);
                    }
                }
                else if (corpse.since > corpse.picture.sprite.frames / 15) {
                    corpse.picture = this.art.last(corpse.look);
                    this.change(corpse, Pose.Lying);
                }
                break;
            case Pose.Flying:
                this.fly(corpse, corpse.doll ? dt * PACE : dt);
                break;
            case Pose.Floating:
                this.drift(corpse, dt);
                break;
            case Pose.Sinking:
                corpse.y -= (corpse.doll ? 11 : 22) * dt;
                return corpse.since < (corpse.doll ? DROWNING_SECONDS : SINK_SECONDS);
        }
        return true;
    }
    /** His body moves by itself, and he is where it is. */
    private follow(corpse: Corpse, doll: Doll): void {
        const { limp, x, y, z } = doll, { ground } = this.ctx;
        corpse.x = x;
        corpse.y = y;
        corpse.z = z;
        corpse.isLimp = !!limp;
        if (!limp) {
            if (corpse.pose !== Pose.Floating) {
                this.settle(corpse);
            }
            return;
        }
        const speed = limp.takeHit() / PACE, { way } = limp;
        if (limp.isAfloat && ground.isAwash(x, z, y)) {
            if (corpse.pose !== Pose.Floating) {
                thud(this.ctx, x, y, z, Math.min(1.3, Math.hypot(way.x, way.y, way.z) / PACE / 500));
                corpse.vx = way.x * DRIFT;
                corpse.vz = way.z * DRIFT;
                this.change(corpse, Pose.Floating);
            }
            return;
        }
        const isFirst = corpse.pose === Pose.Flying && limp.hasLanded;
        if (isFirst || speed > LOUD) {
            thud(this.ctx, x, y, z, Math.min(1.3, speed / 500));
            fallHard(this.ctx, corpse, Math.min(1.3, speed / 500));
        }
        if (isFirst || (corpse.pose === Pose.Floating && limp.isDown)) {
            this.bleeding.open(x, y, z, corpse.blood, 1.3, 0, !!corpse.look.risen);
            corpse.blood = 0;
            this.change(corpse, Pose.Lying);
        }
    }
    /** His figure shows what happens to him. */
    private play(corpse: Corpse, doll: Doll): void {
        const { pose, slope, vx, vz, water } = corpse;
        doll.hold();
        if (corpse.burnt) {
            // Who is thrown out of a fire is black already.
            doll.char(pose === Pose.Flying && corpse.age < 0.1);
        }
        if (corpse.isMelting && pose === Pose.Lying) {
            corpse.isMelting = false;
            doll.showBones(true, true);
        }
        if (corpse.flat && !doll.isFlat) {
            doll.flatten();
        }
        switch (pose) {
            case Pose.Falling:
                doll.topple(corpse, vx, vz, (corpse.tilt - TILTED) / (FLAT - TILTED));
                break;
            case Pose.Flying:
                doll.fly(corpse, vx, vz, Math.abs(corpse.turn));
                break;
            case Pose.Lying:
                doll.lie(corpse, slope);
                doll.submerge(0, water > THICKNESS || !!doll.limp?.isAfloat);
                break;
            default:
                // The surface of open water lies below the level of the map.
                doll.lie(corpse, LEVEL);
                doll.submerge(WATER_DROP + THICKNESS + Math.sin(this.time * 1.4 + corpse.bed) * 2);
        }
    }
    /** From now on he lies on the ground. */
    private settle(corpse: Corpse): void {
        corpse.turn = corpse.careIn = corpse.vx = corpse.vz = 0;
        corpse.laid = corpse.y;
        measureSlope(this.ctx.ground, corpse, corpse.slope);
        this.change(corpse, Pose.Lying);
    }
    /** Somebody who bled already is moved again. */
    private reopen(corpse: Corpse): void {
        corpse.blood = corpse.burnt || corpse.age > FRESH_SECONDS ? 0 : 0.2;
    }
    private launch(corpse: Corpse, vx: number, vy: number, vz: number): void {
        const limp = corpse.doll?.letGo();
        if (limp) {
            const { random } = this.ctx, way = Math.hypot(vx, vz) || 1, turning = Math.min(9, Math.hypot(vx, vy, vz) / 75) * random.range(0.3, 1);
            limp.takeOff();
            limp.steer(vx * PACE, vz * PACE, vy * PACE);
            // Head over heels, the way he flies.
            limp.twirl((vz / way) * turning, random.spread(turning * 0.5), (-vx / way) * turning, limp.middle);
            corpse.snow = 0;
            corpse.isLimp = true;
            corpse.isHidden = false;
            this.change(corpse, Pose.Flying);
            return;
        }
        const height = Math.max(0, corpse.y - this.ctx.ground.floorY(corpse.x, corpse.z, corpse.y));
        const flight = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * height)) / GRAVITY;
        // Who still stood falls on his face or on his back.
        const turns = !corpse.doll || corpse.doll.isDown ? 1 : 1.25;
        if (corpse.doll?.isDown) {
            corpse.y += THICKNESS;
        }
        corpse.vx = vx;
        corpse.vy = vy;
        corpse.vz = vz;
        corpse.turn = corpse.snow = 0;
        corpse.isHidden = false;
        // Whole turns only, so that it lands the way it is going to lie.
        corpse.spin = flight > 0.45 ? ((vx - vz < 0 ? -1 : 1) * Math.PI * 2 * turns) / flight : 0;
        this.change(corpse, Pose.Flying);
    }
    private fly(corpse: Corpse, dt: number): void {
        const { ground } = this.ctx;
        const from = corpse.y;
        const x = corpse.x + corpse.vx * dt;
        const z = corpse.z + corpse.vz * dt;
        if (ground.roofY(x, z) > from && ground.roofY(corpse.x, corpse.z) <= from) {
            corpse.vx *= -0.2;
            corpse.vz *= -0.2;
        }
        else {
            corpse.x = x;
            corpse.z = z;
        }
        corpse.vy -= GRAVITY * dt;
        corpse.y += corpse.vy * dt;
        corpse.turn += corpse.spin * dt;
        const floor = ground.floorY(corpse.x, corpse.z, from);
        if (corpse.y <= floor + (corpse.doll ? THICKNESS : 0) && corpse.vy < 0) {
            corpse.y = floor;
            this.land(corpse, -corpse.vy);
        }
    }
    private land(corpse: Corpse, speed: number): void {
        const { ctx: { ground } } = this;
        const { x, y, z, blood, slope } = corpse;
        thud(this.ctx, x, y, z, Math.min(1.3, speed / 500));
        if (ground.isAwash(x, z, y)) {
            corpse.vx *= 0.08;
            corpse.vz *= 0.08;
            this.change(corpse, Pose.Floating);
            return;
        }
        corpse.blood = 0;
        this.bleeding.open(x, y, z, blood, 1.3, 0, !!corpse.look.risen);
        measureSlope(ground, corpse, slope);
        const isSteep = Math.hypot(slope.x, slope.y) > STEEP;
        if (ground.poolDepth(x, z, y) <= FLOATING_DEPTH && speed > (isSteep ? 120 : 380)) {
            this.launch(corpse, corpse.vx * 0.35 - slope.x * speed * 0.3, speed * 0.2, corpse.vz * 0.35 - slope.y * speed * 0.3);
        }
        else {
            this.settle(corpse);
        }
    }
    private drift(corpse: Corpse, dt: number): void {
        const { ground, random, water, wind } = this.ctx, limp = corpse.doll?.limp;
        const driftX = corpse.vx + wind.x * SAIL, driftZ = corpse.vz + wind.z * SAIL;
        const x = corpse.x + driftX * dt;
        const z = corpse.z + driftZ * dt;
        if (limp) {
            limp.current.x = driftX;
            limp.current.z = driftZ;
        }
        else if (ground.isAwash(x, z)) {
            corpse.x = x;
            corpse.z = z;
        }
        if (corpse.doll) {
            corpse.adrift ??= random.range(...ADRIFT_SECONDS);
            if (!corpse.burnt && corpse.since < BLEEDING_SECONDS && random.chance(dt * 1.6)) {
                const x = corpse.x + random.spread(20), z = corpse.z + random.spread(20), amount = 0.16 * (1 - corpse.since / BLEEDING_SECONDS);
                water.spill(Film.Blood, x, z, amount);
                if (corpse.look.risen) {
                    water.spill(Film.Oil, x, z, amount * OLD_FILM);
                }
            }
        }
        if (corpse.since > (corpse.adrift ?? FLOAT_SECONDS)) {
            this.ctx.particles.spawn(this.ctx.kit.ripple, corpse.x, corpse.y, corpse.z);
            corpse.doll?.freeze();
            this.change(corpse, Pose.Sinking);
        }
    }
    /** Open water carries it away. Returns false when nobody takes it. */
    private launchBody({ picture, image, palette, flags, burnt, x, y, z, vx, vz }: Corpse): boolean {
        const sprite = this.art.afloat(picture);
        return !!sprite && this.ctx.water.float({ sprite, image, palette, flags, x, y, z, vx, vz, turn: 0, weight: 0.6, isFlesh: true, isDry: burnt });
    }
    private rest(corpse: Corpse, dt: number): boolean {
        const { ground } = this.ctx, before = corpse.y;
        if (ground.carry(corpse)) {
            corpse.bed += corpse.y - before;
            corpse.laid += corpse.y - before;
            this.changing = true;
            if (ground.breaksAt(corpse.x, corpse.z)) {
                this.reopen(corpse);
                this.launch(corpse, 0, 0, 0);
                return true;
            }
        }
        corpse.careIn -= dt;
        if (corpse.careIn <= 0) {
            corpse.careIn = CARE_SECONDS * this.ctx.random.range(0.8, 1.2);
            if (!this.care(corpse)) {
                return false;
            }
        }
        const way = corpse.bed - corpse.y;
        if (way) {
            corpse.y += Math.sign(way) * Math.min(Math.abs(way), SETTLE_SPEED * dt);
            this.changing = true;
        }
        return true;
    }
    /** Looks at the ground, water and snow around it. Returns false when there is no place left for it. */
    private care(corpse: Corpse): boolean {
        const { ground, weather } = this.ctx;
        const { x, y, z, snow, buried } = corpse;
        if (ground.roofY(x, z) > y + 10) {
            return false;
        }
        if (!corpse.doll && !corpse.isAsh && !corpse.isCovered) {
            corpse.doll = this.dolls.make(corpse.look, corpse);
            this.dirty ||= !!corpse.doll;
        }
        const footing = findFooting(ground, corpse);
        if (footing !== Place.Ground) {
            this.reopen(corpse);
            if (footing === Place.Water) {
                corpse.isLimp = !!corpse.doll?.letGo();
                this.change(corpse, Pose.Floating);
            }
            else {
                this.launch(corpse, 0, 0, 0);
            }
            return true;
        }
        const floor = ground.floorY(x, z, y);
        // A body cools down, so snow lies on it as long as it does on the ground.
        const most = MOST_SNOW * (ground.surfaceAt(x, z, y) === Surface.Snow ? 1 : weather.snow);
        corpse.snow = Math.min(most, snow + (weather.snowfall * CARE_SECONDS) / SNOW_SECONDS);
        corpse.water = ground.poolDepth(x, z, y);
        const { doll } = corpse, isAfloat = corpse.water > (doll ? THICKNESS : FLOATING_DEPTH);
        corpse.bed = isAfloat ? (doll ? findBed(ground, x, z, y) : floor + corpse.water) : corpse.snow ? Math.min(y, floor) : floor;
        if (doll) {
            this.shift(corpse, doll);
        }
        else {
            measureSlope(ground, corpse, corpse.slope);
        }
        corpse.buried = Math.max(0, floor - corpse.bed);
        this.changing ||= snow !== corpse.snow || buried !== corpse.buried;
        return true;
    }
    /** The ground below a figure that lay still is not what it was: it slides into the new crater, or the water carries it. */
    private shift(corpse: Corpse, doll: Doll): void {
        const { slope, laid, bed } = corpse, hasSunk = Math.abs(bed - laid) > SAGGING;
        measureSlope(this.ctx.ground, corpse, incline);
        if (doll.isLoose && !hasSunk && Math.hypot(incline.x - slope.x, incline.y - slope.y) < TURNING) {
            return;
        }
        slope.x = incline.x;
        slope.y = incline.y;
        if (doll.isLoose || hasSunk) {
            corpse.laid = bed;
            corpse.isLimp = !!doll.letGo();
        }
    }
    /** The match does not move the bodies it draws. The explosion only rips bits out of them. */
    private shred({ x, y, z, look }: Corpse, { closeness, dirX, dirZ, speed }: Shove): void {
        if (closeness > 0.4 && this.shreds.take()) {
            this.fragments.scatter({ x, y: y - 40, z, dirX, dirZ, look }, 60, 1 + closeness * 4, Math.min(500, speed));
            this.bleeding.open(x, y, z, 0.15, 0, 0, !!look.risen);
        }
    }
    /** Tears limbs off, and what is left of a figure flies without them. Returns false when nothing is left. */
    private tear({ look, burnt, x, y, z, doll }: Corpse, { dirX, dirZ, speed }: Shove): boolean {
        const { random } = this.ctx;
        const push = { x, y: y - 40, z, dirX, dirZ, look };
        const limbs = this.art.limbs(look);
        const picked = [0, 1, 2].map((i) => (random.int(0, 1) + i * 2) % LIMBS as Limb);
        const own = picked.filter((limb) => limb !== Limb.Torso && doll?.hasLimb(limb)), parts = !doll ? picked : own.length ? own : [Limb.Torso];
        if (own.length) {
            doll!.lose(own);
        }
        else {
            this.dolls.remove(doll);
        }
        this.fragments.tearOff(push, burnt ? { ...limbs, palette: this.art.charred(limbs) } : limbs, parts,
            { force: speed, heat: burnt ? 0.55 : 0, worn: doll?.model });
        if (!burnt) {
            this.fragments.scatter(push, 60, 4, speed);
            this.bleeding.open(x, y, z, 0.3, 0, 0, !!look.risen);
        }
        return own.length > 0;
    }
    private flatten(corpse: Corpse, vehicle: Vehicle): void {
        const isFresh = !corpse.burnt && corpse.age < FRESH_SECONDS;
        if (isFresh) {
            this.trail.start(vehicle, corpse);
        }
        if (corpse.isCovered) {
            return;
        }
        const { x, y, z } = corpse;
        const picture = this.art.crushed(corpse.look);
        Object.assign(corpse, this.pickView(picture));
        corpse.picture = picture;
        corpse.palette = corpse.burnt ? this.art.charred(picture) : picture.palette;
        corpse.flat = true;
        this.dirty = true;
        this.ctx.signals.clatter.emit({ x, y, z, speed: 120, material: "flesh", surface: this.ctx.ground.surfaceAt(x, z, y) });
        if (isFresh) {
            this.bleeding.open(x, y, z, 0.3, 0, 0, !!corpse.look.risen);
        }
    }
}
