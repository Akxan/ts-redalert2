import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../../core/VfxContext";
import type { Blast, WakeCall } from "../../core/VfxSignals";
import type { Blow, Casualty } from "../Casualty";
import { chooseDeath, type Memory } from "./chooseDeath";
import type { Limb } from "../figureCutter";
import { measureShove, shoveBody } from "../shove";
import type { DeathFx } from "./DeathFx";
import type { FigureArt } from "./FigureArt";
import { findHarm, Harm } from "./harm";
import type { Death, DeathScript } from "./moves";
import { Victim } from "./Victim";
import { VictimLayer } from "./VictimLayer";
interface Actor {
    victim: Victim;
    death: Death;
    /** Seconds until it goes on. */
    wait: number;
    age: number;
    /** Seconds after which it is over in any case. */
    most: number;
    isOver: boolean;
}
const CAPACITY = 48;
/** Share of the marks on the ground that may be dying at the same time. */
const SHARE = 0.07;
const LEAST = 6;
/** No death takes longer. */
const MAX_SECONDS = 7;
/** Harder than this and a body bounces. */
const HARD = 380;
/** Weaker than this nobody hears how a body touches the ground. */
const SOFT = 60;
/** Seconds in which the explosion that kills somebody throws him only once. */
const SAME_BLAST = 0.5;
/** Without blood a body lies there for a moment only. */
const LYING_SECONDS = 1.6;
/** So many begin to die in the same frame, the others a moment later. */
const AT_ONCE = 4;
/** World units from the place where somebody gets up to his body. */
const WAKE_REACH = 300;
const MOMENT = 0.03;
const FADE_SECONDS = 0.5;
/** Everybody who dies on the screen right now, each in his own way. */
export class Dying {
    private actors: Actor[] = [];
    private victims: Victim[] = [];
    private layer: VictimLayer;
    private limit = LEAST;
    /** Deaths since the last frame. */
    private begun = 0;
    private memory: Memory = new Map();
    /** Whether the 3D view was there in the last frame. */
    private wasShown = false;
    constructor(private ctx: VfxContext, private fx: DeathFx, private figures: FigureArt) {
        this.layer = new VictimLayer(ctx, CAPACITY);
        this.applyQuality(ctx.quality);
        fx.split = this.split;
    }
    /** Everybody else has taken what they need from the atlas by now. */
    prepare(): void {
        this.figures.prepare();
    }
    get count(): number {
        return this.actors.length;
    }
    /** How many more can begin to die now. */
    get room(): number {
        return this.limit - this.actors.length;
    }
    applyQuality({ maxDecals, tier }: QualityProfile): void {
        this.limit = Math.min(CAPACITY, Math.max(LEAST, Math.round(maxDecals * SHARE)));
        this.figures.isPlain = tier === EffectsQuality.Minimal;
    }
    /** @param detail 0 to 1, less when many die at once */
    begin(casualty: Casualty, blow: Blow | undefined, detail: number): void {
        const { circumstances, attacker } = casualty;
        const harm = findHarm(circumstances, attacker?.weapon, attacker?.obj, blow);
        // An explosion pushes away from where it was, not from who fired.
        const pushed = harm === Harm.Blast && blow ? { ...casualty, dirX: blow.dirX, dirZ: blow.dirZ } : casualty;
        const victim = new Victim(pushed, harm, detail, this.ctx.random, this.figures, blow);
        this.start(victim, chooseDeath(victim, this.fx, this.memory)(victim, this.fx), Math.floor(this.begun++ / AT_ONCE) * MOMENT);
    }
    /**
     * Somebody whose end is written elsewhere, like those who get out of a wreck.
     * @param seconds Nobody is on the stage for longer
     */
    stage(casualty: Casualty, harm: Harm, detail: number, script: DeathScript, seconds: number): Victim {
        const victim = new Victim(casualty, harm, detail, this.ctx.random, this.figures);
        this.start(victim, script(victim, this.fx), 0, seconds);
        return victim;
    }
    /** Something else happens to somebody who is still on the stage. @returns False if it is over for him already */
    redirect(victim: Victim, script: DeathScript): boolean {
        const actor = this.actors.find((other) => other.victim === victim && !other.isOver);
        if (actor) {
            actor.death = this.play(victim, script(victim, this.fx));
            actor.wait = 0;
        }
        return !!actor;
    }
    /** The next explosion throws those about who still die, as soon as nothing holds them any more. */
    blast(blast: Blast): void {
        for (const { victim, age } of this.actors) {
            const { doll } = victim;
            if (doll?.isLoose && age > SAME_BLAST) {
                const shove = measureShove(this.ctx.random, victim, blast), limp = shove && doll.letGo();
                if (shove && limp) {
                    shoveBody(limp, shove, blast, this.ctx.random);
                }
            }
        }
    }
    update(dt: number): void {
        const { actors, fx, victims, ctx: { ground } } = this;
        const count = actors.length, { isShown } = this.ctx.models;
        this.begun = 0;
        if (isShown && !this.wasShown) {
            // Who began to die in front of the classic view lies there at once: in the 3D view he would be a flat picture.
            for (const { victim } of actors) {
                victim.doll || fx.leave(victim, victim.remains);
            }
            this.actors = actors.filter(({ victim }) => victim.doll);
            this.wasShown = isShown;
            this.update(dt);
            return;
        }
        this.wasShown = isShown;
        for (let i = 0; i < count; i++) {
            const actor = actors[i];
            const { victim } = actor;
            actor.age += dt;
            const speed = victim.move(ground, dt);
            if (speed) {
                this.land(victim, speed);
            }
            if (actor.age > actor.most) {
                actor.isOver = true;
                if (victim.doll) {
                    this.end(victim);
                }
            }
            else if (!this.act(actor, dt)) {
                actor.isOver = true;
            }
        }
        this.actors = actors.filter(({ isOver }) => !isOver);
        victims.length = 0;
        this.figures.nextFrame();
        for (const { victim } of this.actors) {
            victims.push(victim);
            fx.play(victim);
            this.figures.hold(victim.figure);
            fx.body.update(victim, dt);
        }
        this.layer.draw(victims, dt);
    }
    /** Somebody gets up who has hardly come to rest, see `Corpses.wake`. */
    wake(x: number, z: number, isRisen: boolean): WakeCall["body"] {
        let nearest: Actor | undefined, least = WAKE_REACH;
        for (const actor of this.actors) {
            const { victim } = actor, way = Math.hypot(victim.x - x, victim.z - z);
            if (!actor.isOver && way < least && !!victim.look.risen === isRisen) {
                nearest = actor;
                least = way;
            }
        }
        if (!nearest) {
            return undefined;
        }
        const { victim } = nearest, body = { x: victim.x, z: victim.z, head: victim.doll?.facing };
        this.fx.vanish(victim);
        this.actors.splice(this.actors.indexOf(nearest), 1);
        return body;
    }
    clear(): void {
        this.actors.length = 0;
        this.layer.clear();
    }
    dispose(): void {
        this.layer.dispose();
    }
    private start(victim: Victim, death: Death, wait: number = 0, most: number = MAX_SECONDS): void {
        const actor: Actor = { victim, death: this.play(victim, death), wait, age: 0, most, isOver: false };
        if (this.act(actor, 0)) {
            this.actors.push(actor);
        }
    }
    private *play(victim: Victim, death: Death): Death {
        yield* death;
        if (!victim.remains || victim.doll || this.fx.isBloody) {
            this.end(victim);
            return;
        }
        yield LYING_SECONDS;
        while (victim.coverage > 0) {
            victim.coverage -= (yield 0) / FADE_SECONDS;
        }
    }
    /** Others take care of what is left of him. */
    private end(victim: Victim): void {
        // What the script has done last.
        this.fx.play(victim);
        if (victim.remains) {
            this.fx.leave(victim, victim.remains);
        }
        else {
            this.fx.vanish(victim);
        }
    }
    private split = (victim: Victim, lost: readonly Limb[], death: (part: Victim) => Death): void => {
        const { casualty, harm, detail, blow, x, y, z, facing } = victim;
        const doll = this.actors.length < CAPACITY ? this.fx.copyDoll(victim) : undefined;
        if (this.actors.length < CAPACITY && !doll === !victim.doll) {
            const part = new Victim({ ...casualty, x, y, z, facing, doll }, harm, detail, this.ctx.random, this.figures, blow);
            part.lost = lost;
            this.start(part, death(part));
        }
    };
    /** @returns False when it is over */
    private act(actor: Actor, dt: number): boolean {
        actor.wait -= dt;
        while (actor.wait <= 0) {
            const { done, value } = actor.death.next(dt);
            if (done) {
                return false;
            }
            actor.wait = value ? actor.wait + value : 0;
            if (!value) {
                break;
            }
        }
        return true;
    }
    private land(victim: Victim, speed: number): void {
        const { ground } = this.ctx, { x, y, z, doll } = victim;
        if (victim.contacts === 1 && !victim.touchDown()) {
            return;
        }
        if (speed > SOFT) {
            this.fx.thud(victim, Math.min(1.3, speed / 500));
        }
        if (doll?.limp) {
            // The rest he does by himself.
            victim.isAirborne = false;
            victim.isAfloat = doll.limp.isAfloat && ground.isAwash(x, z, y);
            if (speed > HARD && !victim.isAfloat) {
                this.fx.bleed(victim, 0.12, 0);
            }
            return;
        }
        if (ground.isWater(x, z, y)) {
            victim.isAirborne = false;
            victim.isAfloat = true;
            victim.push(victim.vx * 0.1, victim.vz * 0.1);
            return;
        }
        if (speed > HARD) {
            victim.vy = speed * 0.2;
            victim.push(victim.vx * 0.55, victim.vz * 0.55);
            this.fx.bleed(victim, 0.12, 0);
        }
        else {
            victim.isAirborne = false;
            victim.push(victim.vx * 0.7, victim.vz * 0.7);
        }
    }
}
