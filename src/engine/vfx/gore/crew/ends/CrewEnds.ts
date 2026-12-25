import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../../../core/VfxContext";
import type { Blast, Ruin } from "../../../core/VfxSignals";
import type { Casualty } from "../../Casualty";
import { Place } from "../../deathPlan";
import { Harm } from "../../dying/harm";
import type { Death, DeathScript } from "../../dying/moves";
import type { Victim } from "../../dying/Victim";
import type { Look } from "../../SoldierArt";
import type { CrewTools } from "../CrewPieces";
import type { Loss } from "../CrewReader";
import { Ending } from "../ending";
import { blownOn, Cause } from "./endOptions";
import { EndMemory } from "./EndMemory";
import { Hangers } from "./Hangers";
import { HullFloor } from "../hull/HullFloor";
import { readSituation, type Situation } from "./situation";
import { chooseCourse, type Stage } from "./Stage";
import { TurretRiders } from "./TurretRiders";
import { Wreck, type Course, type Exit } from "./Wreck";
/** Those who sat in one vehicle. */
export interface Party {
    readonly wreck: Wreck;
    readonly look: Look;
    readonly situation: Situation;
    /** 1, or less when many die at once. */
    readonly detail: number;
    /** What is left of the vehicle stays where it was, so that somebody can hang out of it. */
    readonly isLasting: boolean;
    /** The way that the last one took, and the hatch through which he came. */
    last?: Course;
    lastExit?: Exit;
}
/** Somebody who is about to appear. */
interface Call {
    readonly party: Party;
    readonly cause: Cause;
    readonly isLast: boolean;
    wait: number;
}
/** Somebody who is on the stage. */
interface Role {
    readonly party: Party;
    readonly stage: Stage;
    victim: Victim;
    age: number;
    isOver: boolean;
    /** An explosion has thrown him already. */
    isBlown: boolean;
    /** Seconds until his flames light up the ground again. */
    glow: number;
}
/** So many of them get out and die at the same time, for each quality tier. Weak devices only throw out what is left of them. */
const LIMITS: Partial<Record<EffectsQuality, number>> = {
    [EffectsQuality.Low]: 2, [EffectsQuality.Medium]: 4, [EffectsQuality.High]: 8, [EffectsQuality.Ultra]: 12,
};
/** Nobody is on the stage for longer. */
const SECONDS = 16;
/** What the blood and the flames of somebody follow from. */
const HARMS: Record<Cause, Harm> = {
    [Cause.Fire]: Harm.Fire, [Cause.Shot]: Harm.Volley, [Cause.Blast]: Harm.Blast, [Cause.Fuse]: Harm.Blast, [Cause.Current]: Harm.Electricity,
    [Cause.Rays]: Harm.Radiation, [Cause.Beam]: Harm.Beam, [Cause.Nuclear]: Harm.Fire, [Cause.Weight]: Harm.Tracks, [Cause.Crash]: Harm.Wreck, [Cause.Fall]: Harm.Wreck,
};
/** Chances that nobody, one, two or three of them get out, or are thrown out in one piece. */
const ESCAPES: Partial<Record<Cause, readonly number[]>> = {
    [Cause.Fire]: [0.1, 0.42, 0.34, 0.14], [Cause.Shot]: [0.14, 0.48, 0.3, 0.08], [Cause.Blast]: [0.1, 0.5, 0.32, 0.08], [Cause.Fuse]: [0.45, 0.45, 0.1],
    [Cause.Current]: [0.16, 0.56, 0.28], [Cause.Rays]: [0.12, 0.58, 0.3], [Cause.Beam]: [0.2, 0.55, 0.25], [Cause.Nuclear]: [0.3, 0.55, 0.15],
    [Cause.Weight]: [0.12, 0.63, 0.25], [Cause.Crash]: [0.1, 0.45, 0.35, 0.1], [Cause.Fall]: [0.72, 0.24, 0.04],
};
/** Seconds until the first one comes, and from one to the next. An explosion lets them all come at once. */
const FIRST = [0, 0.35] as const;
const NEXT = [0.45, 1.3] as const;
const AT_ONCE: readonly Cause[] = [Cause.Blast, Cause.Weight, Cause.Crash];
const BURNING: readonly Cause[] = [Cause.Fire, Cause.Beam, Cause.Nuclear];
/** Weaker explosions than this are shells that pop in the fire. */
const STRONG = 0.33;
/** He is blown away by one that he feels at least so much. */
const FORCE = 0.2;
const SAME_BLAST = 0.2;
/** Seconds after a nuclear explosion, and the world units around it, in which people die of its light. */
const NUCLEAR_SECONDS = 4;
const NUCLEAR_REACH = 1900;
/** Seconds between two flickers of the light of somebody who burns, how far it reaches, and how strong it is by day and by night. */
const FLICKER = 0.09;
const LIGHT = 190;
const GLOW = { day: 0.22, night: 0.75 };
const EIGHTH = Math.PI / 4;
/**
 * What becomes of the crew of a vehicle in the 3D view: who gets out, when, through which hatch and how far. Chooses an end for
 * each of them that fits what has hit the vehicle, the ground, the weather and the hour, and none that was seen a moment ago.
 */
export class CrewEnds {
    readonly memory: EndMemory;
    readonly hangers: Hangers;
    readonly riders: TurretRiders;
    private calls: Call[] = [];
    private cast: Role[] = [];
    private nuke = { x: 0, z: 0, age: Infinity };
    constructor(private readonly ctx: VfxContext, private readonly tools: CrewTools) {
        this.memory = new EndMemory(ctx.random);
        this.hangers = new Hangers(ctx, tools);
        this.riders = new TurretRiders(ctx, tools);
    }
    /** How many are on the stage or about to appear. */
    get count(): number {
        return this.cast.length + this.calls.length;
    }
    /** How many more there is room for. None in the classic view, and none for players who do not want to see it. */
    get room(): number {
        const { ctx: { models, quality, source }, calls, cast, tools: { dying } } = this;
        const limit = models.isShown && source.settings.gore.value ? LIMITS[quality.tier] ?? 0 : 0;
        return Math.max(0, Math.min(limit - cast.length, dying.room) - calls.length);
    }
    /** @param ruin What is left of the vehicle, if it says so. Undefined if there is no room for its crew */
    open(loss: Loss, ruin: Ruin | undefined, look: Look, detail: number): Party | undefined {
        if (!this.room) {
            return undefined;
        }
        const { nuke } = this, isNuclear = nuke.age < NUCLEAR_SECONDS && Math.hypot(loss.x - nuke.x, loss.z - nuke.z) < NUCLEAR_REACH;
        return { wreck: new Wreck(loss, ruin), look, situation: readSituation(this.ctx, loss, isNuclear), detail, isLasting: loss.plan.stays };
    }
    /** What drives them out of a wreck that does not burst at once. */
    findCause({ situation, wreck: { loss: { harm, plan: { ending } } } }: Party): Cause {
        if (situation.isNuclear) {
            return Cause.Nuclear;
        }
        switch (harm) {
            case Harm.Radiation:
            case Harm.Gas:
                return Cause.Rays;
            case Harm.Beam:
                return Cause.Beam;
            case Harm.Electricity:
                return Cause.Current;
        }
        return ending === Ending.Burnt ? Cause.Fire : ending === Ending.Shocked ? Cause.Current : Cause.Shot;
    }
    /**
     * Some of them get out, one after the other. The others do not.
     * @param inside People who are still in it, @returns How many of them it takes
     */
    leave(party: Party, cause: Cause, inside: number): number {
        const { ctx: { random }, room } = this, chances = ESCAPES[cause]!;
        let share = random.next(), count = 0;
        while (count < chances.length - 1 && (share -= chances[count]) > 0) {
            count++;
        }
        count = Math.min(room, inside, party.detail < 0.5 ? Math.min(1, count) : count);
        const isAtOnce = AT_ONCE.includes(cause);
        for (let i = 0, wait = isAtOnce ? 0 : random.range(...FIRST); i < count; i++, wait += isAtOnce ? random.range(0, 0.06) : random.range(...NEXT)) {
            this.calls.push({ party, cause, isLast: i === count - 1, wait });
        }
        return count;
    }
    /** An explosion throws everybody about who has got out already, or is about to. */
    feel(blast: Blast): void {
        const { x, z, power, kind } = blast;
        if (kind === "nuke") {
            this.nuke = { x, z, age: 0 };
        }
        this.hangers.feel(blast);
        if (power < STRONG || kind === "toxic") {
            return;
        }
        const strength = Math.sqrt(power);
        for (const role of this.cast) {
            const { victim, age, isBlown, isOver, party } = role, distance = Math.hypot(victim.x - x, victim.z - z), force = strength * (1 - distance / (170 + 130 * strength));
            if (isOver || isBlown || age < SAME_BLAST || force < FORCE || victim.doll?.isLoose) {
                continue;
            }
            const { course } = role.stage, isInHatch = victim.isHeld && distance < 90, wayX = distance > 20 ? (victim.x - x) / distance : course.x;
            const wayZ = distance > 20 ? (victim.z - z) / distance : course.z;
            role.isBlown = this.tools.dying.redirect(victim, this.follow(role, blownOn(Math.min(1.4, force) * Math.max(0.6, party.detail), wayX, wayZ, isInHatch)));
        }
    }
    update(dt: number): void {
        this.nuke.age += dt;
        this.memory.update(dt);
        for (let i = 0; i < this.calls.length; i++) {
            const call = this.calls[i];
            call.wait -= dt;
            if (call.wait <= 0) {
                this.calls.splice(i--, 1);
                this.enter(call);
            }
        }
        for (let i = this.cast.length - 1; i >= 0; i--) {
            const role = this.cast[i];
            role.age += dt;
            if (role.isOver || role.age > SECONDS) {
                this.cast.splice(i, 1);
            }
            else {
                this.light(role, dt);
            }
        }
        this.hangers.update(dt);
        this.riders.update(dt);
    }
    /** The option was switched off, the figures go with those of all others. */
    clear(): void {
        this.calls.length = this.cast.length = 0;
        this.hangers.clear();
        this.riders.clear();
    }
    private enter({ party, cause, isLast }: Call): void {
        const { ctx, hangers, memory, tools: { corpses, dying } } = this, { wreck, look, situation, detail, isLasting } = party, { loss } = wreck;
        const exit = this.pickExit(party);
        const course = cause === Cause.Crash || cause === Cause.Fall ? this.flyOn(loss) : chooseCourse(ctx, wreck, exit, situation, BURNING.includes(cause), party.last);
        const floor = wreck.isKnown ? new HullFloor(ctx.ground, wreck) : undefined, stage: Stage = { ctx, wreck, exit, situation, course, hangers, floor, isLast };
        const option = memory.choose(cause, stage, isLasting && hangers.isPossible && wreck.isKnown && !wreck.turret);
        // Until his end begins he is where nobody sees him.
        const rim = wreck.rim(exit) ?? loss, place = { x: rim.x, y: rim.y - 110, z: rim.z }, facing = findFacing(course);
        const doll = option && corpses.dolls.make(look, place, facing);
        if (!option || !doll) {
            return;
        }
        party.last = { ...course };
        party.lastExit = exit;
        doll.floor = floor;
        const casualty: Casualty = {
            ...place, dirX: course.x, dirZ: course.z, look, facing, height: 0, isMoving: false, isProne: false, doll, vehicle: loss.crusher,
            circumstances: { cause: InfDeathType.None, way: DeathType.Normal, place: Place.Ground, human: true, machine: false, crashed: false },
        };
        const role = { party, stage, age: 0, isOver: false, isBlown: AT_ONCE.includes(cause), glow: 0 } as Role;
        this.cast.push(role);
        role.victim = dying.stage(casualty, HARMS[cause], detail, this.follow(role, (victim, fx) => option.end(victim, fx, stage)), SECONDS);
    }
    /** Tells when it is over for him. */
    private follow(role: Role, script: DeathScript): DeathScript {
        return function* (victim, fx): Death {
            yield* script(victim, fx);
            victim.isHeld = false;
            role.isOver = true;
        };
    }
    /** Not the one that somebody else blocks, if there is another one. */
    private pickExit({ wreck: { exits }, lastExit }: Party): Exit {
        const others = exits.filter((exit) => exit !== lastExit);
        return this.ctx.random.pick(others.length ? others : exits);
    }
    /** What was in an aircraft goes on the way that it came. */
    private flyOn({ vx, vz, headX, headZ }: Loss): Course {
        const isMoving = Math.hypot(vx, vz) > 40, angle = Math.atan2(isMoving ? vz : headZ, isMoving ? vx : headX) + this.ctx.random.spread(0.7);
        return { x: Math.cos(angle), z: Math.sin(angle) };
    }
    /** Somebody who burns lights up the snow around him, and the smoke. By day one hardly sees it. */
    private light(role: Role, dt: number): void {
        const { victim, party: { situation: { gloom } } } = role;
        role.glow -= dt;
        if (victim.burning > 0.15 && role.glow <= 0) {
            const { kit, random } = this.ctx;
            role.glow = FLICKER * random.range(0.7, 1.4);
            kit.flash(victim.x + random.spread(10), victim.y + 55, victim.z + random.spread(10), LIGHT * random.range(0.8, 1.1), "fire", 0.15,
                (GLOW.day + (GLOW.night - GLOW.day) * gloom) * Math.min(1, victim.burning) * random.range(0.7, 1));
        }
    }
}
/** The number of the direction in the images of the match. */
function findFacing({ x, z }: Course): number {
    return Math.round((Math.atan2(-z, x) - Math.PI * 0.75) / EIGHTH) & 7;
}
