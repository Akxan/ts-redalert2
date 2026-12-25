import type { Figure } from "@/engine/view3d/model/Figure";
import { SequenceType } from "@/game/art/SequenceType";
import { isDead } from "@/game/horde/kinds";
import { infectionOf } from "../../horde/infection";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { FRAME } from "../../gore/doll/Skeleton";
import type { Movement } from "../body/movement";
import { Condition, type TargetState } from "../HitState";
import { Force, getForceLevel } from "../hitTable";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import type { Blow } from "../MatchBlows";
import { Budget } from "../../combat/Budget";
import { Rest, type Act } from "./Act";
import { ACTS } from "./acts";
import { Build, Cause, chooseAct, chooseEvasion, chooseFright, chooseSpot, Escape, getCause, type Chosen } from "./choose";
import { Spot } from "./Jolt";
import { getLimbs, type Limbs } from "./Limbs";
import { Mode } from "./Mode";
import { isRising } from "./risingActs";
import { StruckBody } from "./StruckBody";
import { Tumble } from "./Tumble";
/** What the movements of the match say about how somebody holds himself. The others mean that he stands. */
const MODES: Partial<Record<SequenceType, Mode>> = {
    [SequenceType.Prone]: Mode.Lying, [SequenceType.Down]: Mode.Lying, [SequenceType.Crawl]: Mode.Lying, [SequenceType.FireProne]: Mode.Lying,
    [SequenceType.Walk]: Mode.Walking, [SequenceType.Panic]: Mode.Walking,
    [SequenceType.Deploy]: Mode.Dug, [SequenceType.Deployed]: Mode.Dug, [SequenceType.DeployedFire]: Mode.Dug, [SequenceType.DeployedIdle]: Mode.Dug,
    [SequenceType.Swim]: Mode.Swimming, [SequenceType.Tread]: Mode.Swimming, [SequenceType.WetAttack]: Mode.Swimming,
    [SequenceType.WetIdle1]: Mode.Swimming, [SequenceType.WetIdle2]: Mode.Swimming,
    [SequenceType.Hover]: Mode.Flying, [SequenceType.Fly]: Mode.Flying, [SequenceType.FireFly]: Mode.Flying, [SequenceType.Tumble]: Mode.Flying,
};
const AIMING = new Set([SequenceType.FireUp, SequenceType.FireProne, SequenceType.DeployedFire, SequenceType.WetAttack, SequenceType.FireFly]);
/** Share of his height above which the head of somebody who stands is. */
const TALL = 0.62;
/** Force that is added to a hit for every step of the condition: healthy, worn, damaged, dying. */
const WEARINESS = 0.07;
/** Whoever can hardly stand is knocked over by a hit that a fresh soldier takes on his feet. */
const KNOCKED_OVER = 0.64;
/** Share of an act after which the next one may begin, and how much harder a blow has to be to begin one at once. */
const DONE = 0.5;
const HARDER = 0.16;
/** Force of a blast from which on it can throw somebody through the air, how often it does, and seconds until he is on his feet again. */
const HURLING = 0.6;
const HURLED = 0.75;
const HURL_SECONDS = 2;
/** World units from his place at which nobody is thrown even farther away. */
const TOO_FAR = 90;
/** Those who are shooting get over it faster. */
const HURRY = 1.18;
/** Units per second at which somebody has to be moved to keep crawling, and that he may be away from his place. */
const ASTRAY = 3;
/** Seconds between two things that somebody does because of his wounds. */
const BETWEEN: readonly [number, number] = [4.5, 10];
/** Seconds that somebody waits at least before he is frightened again. */
const CALM = 1.4;
/** The same after he has got out of the way of something, until he does it again. */
const WARINESS = 3;
/** Whoever has to save himself does not wait until he is done with whatever a fright makes him do: how hard that counts compared with a blow. */
const LEAP = 0.55;
/** Seconds that somebody still has to burn for it to be worth throwing himself down, and how often he does. */
const LONG_FIRE = 1.5;
const ROLLED_OUT = 0.35;
/** Seconds until everybody has understood that something has hit close by: they do not all duck at the same moment. */
const SLOW_WITS = 0.17;
const MOST_OTHERS = 3;
interface Point {
    x: number;
    y: number;
    z: number;
}
/** Where on somebody a blow has landed. */
export interface Landing extends Point {
    readonly spot: Spot;
    /** 1 = right, -1 = left. */
    readonly side: number;
    /** Number of the part of the model. */
    readonly part: number;
    readonly cause: Cause;
    readonly mode: Mode;
    readonly build: Build;
    readonly force: number;
}
class Person {
    /** What he did last, the latest one first, then what others have just done. */
    readonly last: string[] = [];
    readonly movement: { layer: StruckBody; clip?: string; share?: number; beside?: StruckBody };
    readonly build: Build;
    /** Force of the blow that has started the act of the moment. */
    force = 0;
    crawled = 0;
    /** Seconds until his wounds make him do something, until he can be frightened again, and until he gets out of the way again. */
    next = 3;
    calm = 0;
    wary = 0;
    constructor(readonly body: StruckBody) {
        this.build = getBuild(body.limbs);
        this.movement = { layer: body, beside: this.build === Build.Sea ? body : undefined };
    }
}
/** What hits do to people and animals who are shown as models: whoever has a body answers with all of it. */
export class PeopleHits {
    private readonly people = new Map<object, Person>();
    /** What anybody has done last. */
    private readonly lately: string[] = [];
    private readonly spot: Point = { x: 0, y: 0, z: 0 };
    /** How many may fly through the air by themselves at the same time. The others do it with acts. */
    private readonly flights = new Budget(0);
    constructor(private readonly tools: HitTools) { }
    /**
     * A blow lands on somebody.
     * @returns Where, undefined if no model shows him
     */
    strike(blow: Blow, state: TargetState): Landing | undefined {
        const { target, source, dx, dz, fromAbove, isSplash } = blow, { surfaces, ctx: { random } } = this.tools;
        const figure = surfaces.getFigure(target) as Figure | undefined;
        if (!figure) {
            return undefined;
        }
        const person = this.open(target, figure), { body, build } = person, drawn = surfaces.getDrawn(target), mode = this.getMode(target, drawn, person);
        const cos = Math.cos(figure.angle), sin = Math.sin(figure.angle), ahead = dx * cos - dz * sin, right = dx * sin + dz * cos;
        const cause = getCause(source, isSplash), level = getForceLevel(blow.force);
        let force = Math.min(1, blow.force + WEARINESS * state.condition);
        if (level !== Force.Graze && state.condition === Condition.Dying && cause !== Cause.Sickness) {
            force = Math.max(force, KNOCKED_OVER);
        }
        const spot = chooseSpot(cause, source, mode, build, ahead, fromAbove, random), side = random.chance(0.5 + 0.42 * right) ? -1 : 1;
        const { harm, jolt } = body;
        body.strike(spot, side, dx, dz, fromAbove ? -0.6 : 0, (isSplash ? 0.6 : 0.45) + 0.55 * force);
        harm.strike(spot, side, cause === Cause.Bullet || cause === Cause.Bite || cause === Cause.Saw || level !== Force.Graze ? force : force * 0.5);
        if (cause === Cause.Current) {
            harm.shaken = Math.max(harm.shaken, 2.4 + 3 * force);
            jolt.rattle(0.9, () => random.next());
        }
        else if ((cause === Cause.Blast || cause === Cause.Sound) && level !== Force.Graze) {
            harm.dazed = Math.max(harm.dazed, 1.6 + 3 * force);
            jolt.rattle(0.35, () => random.next());
        }
        if (this.canAct(target, state) && this.isFree(person, force) && !this.hurl(person, figure, mode, cause, force, dx, dz)) {
            const chosen = chooseAct(cause, spot, side, mode, build, force, ahead, right, this.recall(person), random);
            if (chosen) {
                // Hard blows are fast ones, and nobody does the same thing twice in the same way.
                this.begin(person, chosen, force, random.range(0.9, 1.1) * (target.isFiring ? HURRY : 1), Math.min(1, 0.62 + 0.6 * force) * random.range(0.9, 1.06), dx, dz);
            }
        }
        const { x, y, z } = this.place(body, figure, spot, side);
        return { x, y, z, spot, side, part: body.findPart(spot, side), cause, mode, build, force };
    }
    /**
     * Something has just missed somebody, or has blown up not far from him.
     * @param dx, dz Way from there to him
     * @param closeness 0 to 1
     */
    frighten(target: HitTarget, state: TargetState, dx: number, dz: number, closeness: number, isBlast: boolean): void {
        const { surfaces, timeline, ctx: { random } } = this.tools;
        // The dead know no fear.
        if (!surfaces.getFigure(target) || isDead(target.name ?? "")) {
            return;
        }
        timeline.after(random.next() * SLOW_WITS, () => {
            const figure = surfaces.getFigure(target) as Figure | undefined;
            if (!figure || !target.isSpawned || !this.canAct(target, state)) {
                return;
            }
            const person = this.open(target, figure), { body, build } = person;
            if (body.act || body.isTumbling || person.calm > 0) {
                return;
            }
            const cos = Math.cos(figure.angle), sin = Math.sin(figure.angle), mode = this.getMode(target, surfaces.getDrawn(target), person);
            const chosen = chooseFright(closeness, isBlast, mode, build, isCivilian(target), dx * cos - dz * sin, dx * sin + dz * cos, this.recall(person), random);
            person.calm = CALM + random.next() * CALM;
            if (chosen?.act === ACTS.flee && (body.astray > TOO_FAR || !Tumble.hasRoom(this.tools.ctx.ground, figure.place, dx, dz))) {
                // There is no way out.
                this.begin(person, { act: ACTS.cower, isMirrored: chosen.isMirrored, bias: 0 }, 0.2, random.range(0.9, 1.1), 1, dx, dz);
            }
            else if (chosen) {
                this.begin(person, chosen, 0.15 + 0.2 * closeness, random.range(0.9, 1.15), Math.min(1, 0.6 + 0.6 * closeness), dx, dz);
            }
        });
    }
    /**
     * Somebody gets out of the way of a tank or of a falling man, or finds that it is too late for that.
     * @param dx, dz Way that he goes
     */
    evade(target: HitTarget, state: TargetState, dx: number, dz: number, escape: Escape): void {
        const { surfaces, ctx: { random } } = this.tools, figure = surfaces.getFigure(target) as Figure | undefined;
        if (!figure || !this.canAct(target, state) || isDead(target.name ?? "")) {
            return;
        }
        const person = this.open(target, figure), { body, build } = person, isUrgent = escape !== Escape.Step;
        if (person.wary > 0 || (body.act && !isUrgent) || !this.isFree(person, isUrgent ? LEAP : 0)) {
            return;
        }
        const cos = Math.cos(figure.angle), sin = Math.sin(figure.angle), mode = this.getMode(target, surfaces.getDrawn(target), person);
        const chosen = chooseEvasion(escape, mode, build, dx * cos - dz * sin, dx * sin + dz * cos, this.recall(person), random);
        person.wary = WARINESS * random.range(1, 2);
        person.calm = Math.max(person.calm, CALM);
        if (chosen) {
            this.begin(person, chosen, 0.2, random.range(0.9, 1.1), 1, dx, dz);
        }
    }
    /** He has only just got out of the way of something. */
    isWary(target: object): boolean {
        return (this.people.get(target)?.wary ?? 0) > 0;
    }
    /** Somebody looks at a place in the world for some seconds. @param isWary Because something could come from there */
    look(target: HitTarget, x: number, z: number, seconds: number, isWary: boolean): void {
        const figure = this.tools.surfaces.getFigure(target) as Figure | undefined;
        if (figure) {
            this.open(target, figure).body.look(x, z, seconds, isWary);
        }
    }
    /** @returns What he does on top of what the match shows, undefined if nothing is left of any hit */
    update(target: HitTarget, state: TargetState, figure: Figure, dt: number): Movement | undefined {
        const known = this.people.get(target);
        if (!known) {
            return undefined;
        }
        const person = known.body.limbs === getLimbs(figure.model) ? known : this.open(target, figure);
        const { motion, surfaces } = this.tools, { body, movement } = person, { harm } = body, drawn = surfaces.getDrawn(target), mode = this.getMode(target, drawn);
        const isBusy = !!target.isFiring || AIMING.has(drawn?.currentSequenceParams?.type);
        harm.update(dt, mode, isBusy, state.health);
        person.next -= dt;
        person.calm -= dt;
        person.wary -= dt;
        if (isBusy) {
            // He looks where he shoots.
            body.look(0, 0, 0);
            if (body.weapon.isLost && !body.isTumbling) {
                // Nobody shoots with empty hands.
                body.weapon.take();
            }
        }
        if (!body.act && !body.isTumbling && this.canAct(target, state) && !isDead(target.name ?? "")) {
            this.suffer(person, state, mode, isBusy, Math.max(state.sickness, infectionOf(target)));
        }
        body.update(dt, mode);
        motion.stand(target, body.x, body.z, body.y);
        if (body.isStill) {
            return undefined;
        }
        movement.clip = movement.share = undefined;
        if (mode === Mode.Lying && !body.act && !target.isMoving && body.astray > ASTRAY) {
            // Back to where he belongs, on his elbows.
            const way = figure.model.clip("Crawl")?.way ?? 0;
            if (way > 0) {
                person.crawled = (person.crawled + (body.pace * dt) / (way * figure.scale)) % 1;
                movement.clip = "Crawl";
                movement.share = person.crawled;
            }
        }
        return movement;
    }
    /** @param limit How many may fly through the air by themselves at the same time */
    tick(dt: number, limit: number): void {
        this.flights.limit = limit;
        this.flights.update(dt);
    }
    /** @param health Percent that somebody has got back */
    mend(target: object, health: number): void {
        this.people.get(target)?.body.harm.heal(health);
    }
    /** Wounds from hits that nobody has seen. */
    wear(target: HitTarget, count: number): void {
        const { surfaces, ctx: { random } } = this.tools, figure = surfaces.getFigure(target) as Figure | undefined;
        if (figure) {
            const { harm } = this.open(target, figure).body;
            for (let i = Math.min(MOST_OTHERS, Math.ceil(count / 3)); i > 0; i--) {
                harm.strike(random.pick([Spot.Shoulder, Spot.Arm, Spot.Chest, Spot.Belly, Spot.Leg, Spot.Leg]), random.sign(), random.range(0.2, 0.5));
            }
        }
    }
    forget(target: object): void {
        this.people.delete(target);
    }
    clear(): void {
        this.people.clear();
        this.lately.length = 0;
    }
    /** The body of somebody who was hit. */
    find(target: object): StruckBody | undefined {
        return this.people.get(target)?.body;
    }
    private open(target: object, figure: Figure): Person {
        let person = this.people.get(target);
        // Another model shows him now: he has put up his sandbags, or a finer one has arrived.
        if (!person || person.body.limbs !== getLimbs(figure.model)) {
            person = new Person(new StruckBody(figure, this.tools.ctx.random));
            this.people.set(target, person);
        }
        return person;
    }
    private begin(person: Person, { act, isMirrored, bias }: Chosen, force: number, speed: number, strength: number, dx: number, dz: number): void {
        const { last, body } = person;
        body.start(act, isMirrored, speed, strength, dx, dz, bias);
        person.force = force;
        last.unshift(act.name);
        last.length = Math.min(last.length, 2);
        this.lately.unshift(act.name);
        this.lately.length = Math.min(this.lately.length, MOST_OTHERS);
    }
    /** A near blast throws somebody who stands there through the air. @returns False if he does something else */
    private hurl({ body, build }: Person, figure: Figure, mode: Mode, cause: Cause, force: number, dx: number, dz: number): boolean {
        const { random, ground } = this.tools.ctx;
        if (cause !== Cause.Blast || build !== Build.Human || mode !== Mode.Upright || force < HURLING || !(dx || dz) || body.astray > TOO_FAR || !random.chance(HURLED) ||
            !Tumble.hasRoom(ground, figure.place, dx, dz) || !this.flights.take(HURL_SECONDS)) {
            return false;
        }
        body.hurl(figure, dx, dz, (force - HURLING) / (1 - HURLING), ground);
        return true;
    }
    /** What he and others did last, for the choice of what comes next. */
    private recall({ last }: Person): readonly string[] {
        list.length = 0;
        list.push(last[0] ?? "", last[1] ?? "", ...this.lately);
        return list;
    }
    /** Fire on his uniform, wounds in the breast, weakness: they make him do something from time to time without any hit. */
    private suffer(person: Person, { burning }: TargetState, mode: Mode, isBusy: boolean, sickness: number): void {
        const { body, build } = person, { harm } = body, { random } = this.tools.ctx;
        const start = (name: string, strength = 1) => this.begin(person, { act: ACTS[name], isMirrored: random.chance(0.5), bias: 0 }, 0.2, random.range(0.9, 1.1), strength, 0, 0);
        if (build !== Build.Human) {
            return;
        }
        if (burning > 0.5 && (mode === Mode.Upright || mode === Mode.Walking || mode === Mode.Lying)) {
            const isDown = !isBusy && burning > LONG_FIRE && person.last[0] !== "rollOut" && random.chance(ROLLED_OUT);
            start(mode === Mode.Upright ? isDown ? "rollOut" : "patOut" : mode === Mode.Walking ? "walkPat" : "proneSmother");
            return;
        }
        if (person.next > 0 || isBusy) {
            return;
        }
        person.next = random.range(...BETWEEN) * (1.3 - 0.6 * harm.weakness);
        if (mode === Mode.Upright && !harm.kneel) {
            if (sickness > 0.25) {
                start(random.chance(0.6) ? "retch" : "winded");
            }
            else if (harm.feel(Spot.Chest) + harm.feel(Spot.Back) > 0.3 && random.chance(0.7)) {
                start("cough");
            }
            else if (harm.weakness > 0.35 && random.chance(0.6)) {
                start(random.chance(0.6) ? "winded" : "dazed", 0.8);
            }
        }
        else if (mode === Mode.Walking && (harm.weakness > 0.3 || sickness > 0.25) && random.chance(0.75)) {
            start(harm.feel(Spot.Leg) > 0.25 ? "walkKnee" : random.chance(0.5) ? "walkTrip" : "walkFold", 0.75);
        }
    }
    /** @param person Given while somebody is hit: whoever is just about to lie down still stands then */
    private getMode(target: HitTarget, drawn: any, person?: Person): Mode {
        const type: SequenceType | undefined = drawn?.currentSequenceParams?.type;
        const mode = (type === undefined ? undefined : MODES[type]) ?? (target.zone === ZoneType.Water ? Mode.Swimming : target.zone === ZoneType.Air ? Mode.Flying : Mode.Upright);
        if (mode === Mode.Walking && !target.isMoving) {
            return Mode.Upright;
        }
        if (mode !== Mode.Lying || !person) {
            return mode;
        }
        const { frames, limbs: { head, neck, waist, isHuman } } = person.body, top = neck >= 0 ? neck : head;
        return isHuman && top >= 0 && frames[top * FRAME + 1] > waist * 2 * TALL ? Mode.Upright : mode;
    }
    /** Whoever hangs on a parachute or is held by somebody else keeps the posture that the match shows. */
    private canAct({ stance }: HitTarget, { health }: TargetState): boolean {
        return health > 0 && stance !== StanceType.Paradrop && stance !== StanceType.Cheer;
    }
    /** Nobody begins something new while he falls, lies on his back or gets up again, unless the blow is much harder. */
    private isFree({ body: { act, player, isTumbling }, force: before }: Person, force: number): boolean {
        if (isTumbling) {
            return false;
        }
        if (!act) {
            return true;
        }
        const share = player.time / player.length;
        return isDown(act) ? share < 0.12 && force > before + HARDER : share > DONE || force > before + HARDER;
    }
    private place(body: StruckBody, figure: Figure, spot: Spot, side: number): Readonly<Point> {
        body.locate(figure, spot, side, this.spot);
        return this.spot;
    }
}
const list: string[] = [];
function isDown(act: Act): boolean {
    return !!act.rest && act.rest !== Rest.Knees || isRising(act);
}
function getBuild({ isHuman, legs, skeleton }: Limbs): Build {
    return isHuman ? Build.Human : legs.length === 4 ? Build.Beast : skeleton.find("wingL") >= 0 ? Build.Bird : Build.Sea;
}
function isCivilian({ rules }: HitTarget): boolean {
    return !!(rules as { civilian?: boolean } | undefined)?.civilian;
}
