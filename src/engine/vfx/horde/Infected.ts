import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../core/VfxContext";
import { Budget } from "../gore/Budget";
import { bodyOf } from "../gore/doll/bodyOf";
import { pourBlood } from "../gore/Stains";
import { infect, infectionOf } from "./infection";
/** Share that one bite adds, the most that shows on somebody who is still alive, and how fast it spreads and goes away again when he was healed. */
const BITE = 0.2, MOST_ALIVE = 0.7, SPREADING = 0.3, HEALING = 0.12;
/** Percent of health from which on nothing of it is left. */
const WELL = 95;
/** Seconds between two drops of somebody who was bitten and goes on, for the least and for the most. */
const DROPS = [2.6, 0.9] as const;
/** Seconds between two twitches of a body: when he has just died, and at last. World units that he is shaken. */
const TWITCHES = [1.5, 0.22] as const, SHAKE = 5, SHAKE_SECONDS = 0.09;
/** So many bodies twitch in a second, all together: every time one of them has to fall again. */
const MOST_TWITCHES = 5;
/** The black blood that creeps away from a body until he gets up: arms of it, their length in world units, how much is in one drop, and drops per second. */
const ARMS = 7, REACH = 118, CREEP = 0.045, PER_SECOND = 7;
interface Bitten {
    readonly unit: any;
    goal: number;
    health: number;
    next: number;
}
interface Turning {
    readonly unit: object;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly seconds: number;
    /** He is one of the dead already and only gets up once more. */
    readonly isAgain: boolean;
    /** Direction of the first arm, and what makes the others uneven. */
    readonly turn: number;
    readonly begun: number;
    age: number;
    next: number;
    shaken: number;
    crept: number;
}
/**
 * Whoever was bitten: pale skin, black veins, he staggers and loses dark drops. And whoever is about to get up as one of the dead: his body
 * twitches more and more often, and black blood creeps away from it. When it has got as far as it can he gets up.
 */
export class Infected {
    private readonly bitten = new Map<object, Bitten>();
    private readonly turning = new Map<object, Turning>();
    private readonly twitches = new Budget(MOST_TWITCHES, MOST_TWITCHES);
    constructor(private readonly ctx: VfxContext, private readonly isSeen: (x: number, y: number, z: number) => boolean) { }
    get count(): number {
        return this.bitten.size + this.turning.size;
    }
    /** Teeth have got somebody who is still alive. @param health Percent that are left */
    bite(unit: any, health: number): void {
        const known = this.bitten.get(unit);
        if (known) {
            known.goal = Math.min(MOST_ALIVE, known.goal + BITE);
            known.health = health;
            return;
        }
        this.bitten.set(unit, { unit, health, goal: Math.min(MOST_ALIVE, BITE * 1.5), next: 0.4 });
    }
    /** Somebody lies dead there and gets up in so many seconds. */
    turn(unit: object, x: number, y: number, z: number, seconds: number, isAgain: boolean): void {
        const { random } = this.ctx;
        this.bitten.delete(unit);
        this.turning.set(unit, { unit, x, y, z, seconds: Math.max(0.5, seconds), isAgain, turn: random.next() * Math.PI * 2, begun: isAgain ? 0 : infectionOf(unit), age: 0, next: TWITCHES[0], shaken: 0, crept: 0 });
    }
    update(dt: number): void {
        this.twitches.refill(dt);
        for (const one of this.bitten.values()) {
            this.suffer(one, dt);
        }
        for (const one of this.turning.values()) {
            this.change(one, dt);
        }
    }
    clear(): void {
        this.bitten.forEach((_, unit) => infect(unit, 0));
        this.bitten.clear();
        this.turning.clear();
    }
    private suffer(one: Bitten, dt: number): void {
        const { unit } = one, { ctx: { random, signals } } = this, now = infectionOf(unit);
        if (unit.isDestroyed) {
            this.bitten.delete(unit);
            return;
        }
        const health = unit.healthTrait?.health ?? 100;
        if (health >= WELL || health > one.health + 1) {
            // A medic or a hospital: what health comes back takes the poison along.
            one.goal = health >= WELL ? 0 : Math.max(0, one.goal - (health - one.health) / 100);
            one.health = health;
        }
        const share = now < one.goal ? Math.min(one.goal, now + SPREADING * dt) : Math.max(one.goal, now - HEALING * dt);
        infect(unit, share);
        if (!share && !one.goal) {
            this.bitten.delete(unit);
            return;
        }
        one.next -= dt;
        if (one.next > 0 || !unit.isSpawned) {
            return;
        }
        one.next = (DROPS[0] + (DROPS[1] - DROPS[0]) * share) * random.range(0.7, 1.3);
        const { x, y, z } = unit.position.worldPosition;
        if (this.isSeen(x, y, z)) {
            signals.wound.emit({ x, y: y + 60, z, dirX: 0, dirZ: 0, strength: 0.15 + 0.25 * share, kind: "drip", isRotten: true });
        }
    }
    private change(one: Turning, dt: number): void {
        const { unit, seconds, isAgain, begun } = one, { ctx: { quality: { tier } } } = this, body = bodyOf.get(unit);
        one.age += dt;
        const share = Math.min(1, one.age / seconds);
        if (one.age > seconds + 1) {
            // Somebody else has got up by now, or there is no room for him.
            this.turning.delete(unit);
            return;
        }
        if (body && !body.isGone) {
            isAgain || body.infect(begun + (1 - begun) * share);
            this.twitch(one, share, dt);
        }
        if (!isAgain && tier > EffectsQuality.Minimal && this.ctx.source.settings.gore.value && share > 0.08) {
            // Around where the body came to lie, a blow may have thrown him.
            const at = body && !body.isGone ? body : one;
            this.creep(one, at.x, one.y, at.z, share, dt);
        }
    }
    /** Some limb of him jerks. */
    private twitch(one: Turning, share: number, dt: number): void {
        const { random } = this.ctx, body = bodyOf.get(one.unit)!;
        if (one.shaken > 0) {
            one.shaken -= dt;
            one.shaken <= 0 && body.jerk(0);
            return;
        }
        one.next -= dt;
        if (one.next > 0) {
            return;
        }
        one.next = (TWITCHES[0] + (TWITCHES[1] - TWITCHES[0]) * share * share) * random.range(0.6, 1.4);
        if (this.isSeen(one.x, one.y, one.z) && this.twitches.take()) {
            body.jerk(SHAKE * random.range(0.5, 1) * (0.6 + share) * random.sign());
            one.shaken = SHAKE_SECONDS;
        }
    }
    /** The arms grow at the same pace as the time that is left. */
    private creep(one: Turning, x: number, y: number, z: number, share: number, dt: number): void {
        const { ctx: { terrain, ground, random } } = this;
        one.crept += this.ctx.amount(100) / 100 * PER_SECOND * dt;
        for (; one.crept >= 1; one.crept--) {
            const arm = random.int(0, ARMS - 1), uneven = Math.sin(arm * 2.4 + one.turn * 5), out = REACH * share * (0.72 + 0.28 * uneven) * (0.35 + 0.65 * Math.sqrt(random.next()));
            const angle = one.turn + (arm + 0.3 * uneven) * Math.PI * 2 / ARMS + 0.35 * Math.sin(out / 26 + arm), px = x + Math.cos(angle) * out, pz = z + Math.sin(angle) * out;
            if (!ground.isAwash(px, pz, y) && ground.floorY(px, pz, y) <= ground.groundY(px, pz) + 1) {
                pourBlood(terrain, px, pz, CREEP, true);
            }
        }
    }
}
