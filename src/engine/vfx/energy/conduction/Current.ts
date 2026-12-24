import { getFlicker, STEP_SECONDS } from "../../core/currentPace";
import type { VfxRandom } from "../../core/VfxRandom";
import { Goals } from "./CurrentTree";
import type { Step, Surge } from "./tools";
import type { Wetland } from "./Wetland";
const TILE = 256;
/** Goals in a cell, by the steps from where it went in. A cell of land is reached by fewer, but wants more of them to look wet. */
const GOALS_PER_CELL = [1.4, 1.25, 0.9, 0.62, 0.45];
const MORE_ON_LAND = 1.7;
const MOST_STRIKES = 7;
/** Seconds between two strikes in the same place. The first one takes its time: it has to find its way to the farthest cell. */
const PAUSE: readonly [number, number] = [0.055, 0.14];
const FIRST_PAUSE: readonly [number, number] = [0.19, 0.24];
/** Seconds in which a strike loses two thirds of its light, and the light that stays until the next one. */
const COOLING = 0.055;
const EMBERS = 0.34;
/** Seconds in which the last strike breaks up. */
const BREAKING = 0.1;
/** Damage of a shot that is as strong as they get, and how much more a bolt from the sky is. */
const STRONG = 250;
const BOLT_SECONDS = 1.35;
const SMALL_SECONDS = 0.6;
/** Somebody in the way of the current, as long as it runs through him. */
export interface Victim {
    obj: any;
    /** Goal of the tree that stands for him, -1 = there was no room. */
    goal: number;
    /** Seconds after the shot at which it gets to him, and whether it has got there. */
    time: number;
    isReached: boolean;
    /** The current that he belongs to still runs. */
    isHeld: boolean;
    /** 0 to 1, how much of it runs through him. */
    force: number;
    x: number;
    z: number;
    seed: number;
}
/** One shot that runs through water or wet ground, as long as one sees it. */
export class Current {
    readonly goals = new Goals();
    readonly victims: Victim[] = [];
    path: readonly Step[] = [];
    x = 0;
    y = 0;
    z = 0;
    /** 0 to 1. */
    power = 0;
    /** It came from the sky. */
    isBolt = false;
    /** It stays in one pool and hurts nobody. */
    isSmall = false;
    age = 0;
    /** Until its last strike is over. */
    seconds = 0;
    seed = 0;
    /** Number of the strike of the moment, -1 = none yet, and seconds since it began. */
    strike = -1;
    since = 0;
    /** Age at which the first one began: when many shots go in at once some of them have to wait for a picture or two. */
    start = 0;
    /** Shots that went in here at the same moment, and how much more there is of it than of one of them. */
    private shots = 1;
    /** The level of quality wanted light in the water when it began. */
    hasGlow = false;
    private strikes = 0;
    private readonly begins = new Float32Array(MOST_STRIKES);
    private readonly forces = new Float32Array(MOST_STRIKES);
    isOver = true;
    /** Share of its light that is left to it when others run through the same water. */
    room = 1;
    begin({ source, position, power, path, hurt }: Surge, random: VfxRandom, detail: number, isSmall = false): void {
        this.path = path;
        this.x = position.x;
        this.y = position.y;
        this.z = position.z;
        this.isBolt = !source && !isSmall;
        this.isSmall = isSmall;
        this.power = this.isBolt ? 1 : Math.min(1, Math.max(0.25, power / STRONG));
        this.age = this.since = this.start = 0;
        this.strike = -1;
        this.seed = random.next();
        this.isOver = false;
        this.room = this.shots = 1;
        this.plan(getFlicker(power) * (this.isBolt ? BOLT_SECONDS : isSmall ? SMALL_SECONDS : 1), random, detail);
        this.release();
        this.seize(path, hurt, random);
    }
    /**
     * Another shot goes into the same cell at the same moment: coils that fire together are one mighty current. Side by side each of
     * them would only take light away from the others.
     * @returns False if it is too late for that, or the other one is of another kind
     */
    join({ source, power, path, hurt }: Surge, random: VfxRandom): boolean {
        const { tile: { rx, ry } } = path[0], { tile } = this.path[0] ?? path[0];
        if (this.isOver || this.strike >= 0 || this.isSmall || this.isBolt !== !source || tile.rx !== rx || tile.ry !== ry) {
            return false;
        }
        this.shots++;
        this.power = Math.min(1, Math.max(this.power, power / STRONG) + 0.1);
        this.seize(this.path, hurt.filter(({ obj }) => !this.victims.some((victim) => victim.obj === obj)), random);
        return true;
    }
    /** 1 = a single shot, up to 1.5 for many of them. */
    get size(): number {
        return Math.min(1.5, 1 + 0.12 * (this.shots - 1));
    }
    private seize(path: Surge["path"], hurt: Surge["hurt"], random: VfxRandom): void {
        for (const { obj, damage, step } of hurt) {
            const { x, z } = obj.position.worldPosition, { steps, share } = path[Math.min(step, path.length - 1)];
            this.victims.push({
                obj, goal: -1, time: steps * STEP_SECONDS, force: Math.min(1, 0.35 + 0.65 * Math.sqrt(share) + damage / STRONG),
                isReached: false, isHeld: false, x, z, seed: random.next(),
            });
        }
    }
    /** Nobody is held by it any more. */
    release(): void {
        for (const victim of this.victims) {
            victim.isHeld = false;
        }
        this.victims.length = 0;
    }
    /** @param canStrike There is time for it in this picture @returns Whether the next strike begins */
    advance(dt: number, canStrike: boolean): boolean {
        this.age += dt;
        this.since += dt;
        this.isOver = this.age >= this.seconds + BREAKING;
        const isNext = canStrike && this.strike + 1 < this.strikes && this.age >= this.begins[this.strike + 1];
        if (isNext) {
            this.strike++;
            this.since = 0;
            this.start = this.strike ? this.start : this.age;
        }
        return isNext && !this.isOver;
    }
    /** Every other strike takes the way of the one before again, the hot air still carries it. */
    get isAgain(): boolean {
        return (this.strike & 1) > 0;
    }
    /** Light of the strike of the moment, 1 = as bright as the first one begins. */
    get light(): number {
        const { strike, since } = this;
        return strike < 0 ? 0 : this.forces[strike] * (EMBERS + (1 - EMBERS) * Math.exp(-since / COOLING)) * (1 - 0.5 * this.broken);
    }
    /** 0 to 1, how much of the last strike has broken up. */
    get broken(): number {
        return Math.min(1, Math.max(0, (this.age - this.seconds) / BREAKING));
    }
    /** Chooses the places it runs to anew, so that no two strikes are the same. @param share Of the usual number of them */
    aim(random: VfxRandom, land: Wetland, share: number): void {
        const { goals, path, victims } = this;
        goals.count = 0;
        for (const victim of victims) {
            if (victim.obj.isSpawned) {
                // Ships go on, and the next strike runs to where they are now.
                ({ x: victim.x, z: victim.z } = victim.obj.position.worldPosition);
            }
            victim.goal = goals.count < goals.x.length / 3 ? goals.add(victim.x + random.spread(14), victim.z + random.spread(14)) : -1;
        }
        goals.firm = goals.count;
        for (const { tile, steps, liquid } of path) {
            const left = tile.rx * TILE, top = tile.ry * TILE;
            for (let count = random.round(GOALS_PER_CELL[Math.min(steps, 4)] * (liquid ? MORE_ON_LAND : 1) * share); count > 0; count--) {
                let bestX = 0, bestZ = 0, best = 0.12;
                for (let look = 0; look < 4 && best < 0.9; look++) {
                    const x = left + random.next() * TILE, z = top + random.next() * TILE, carried = land.carry(x, z);
                    if (carried > best) {
                        best = carried;
                        bestX = x;
                        bestZ = z;
                    }
                }
                if (best > 0.12) {
                    goals.add(bestX, bestZ);
                }
            }
        }
    }
    /** The more light there is left, the more strikes: some follow each other at once, others after a moment of dark. */
    private plan(seconds: number, random: VfxRandom, detail: number): void {
        const most = Math.max(2, Math.round(MOST_STRIKES * detail));
        let at = 0, count = 0;
        while (count < most && at < seconds) {
            this.begins[count] = at;
            this.forces[count] = count ? random.range(0.6, 0.95) * (1 - (0.35 * at) / seconds) : 1;
            at += count++ ? random.range(...PAUSE) * (seconds / 0.55) : random.range(...FIRST_PAUSE);
        }
        this.strikes = count;
        this.seconds = seconds;
    }
}
