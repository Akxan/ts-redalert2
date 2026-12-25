import { dirtOf } from '@/engine/vfx/traffic/Dirt';
import type { Figure } from '../model/Figure';
import { yardOf } from '../model/yard';
import { hash } from './hash';
import { DRY_RUST, RUST_TIME } from './look';
import type { Moment } from './Skin';
import type { Spot, Surroundings } from './Surroundings';
/** Seconds that the things of the map have stood there when the match begins, times a number of their own from 0.5 to 1.5. */
export const OLD = 2600;
/** Seconds between two looks at the surroundings, times a number of its own. */
const LOOK_SECONDS = 1;
/** How much further it rusts, stains and greys if it is wet all the time, and the seconds in which most of that happens. */
const WET_RUST = 0.3;
const WET_SECONDS = 900;
/** Soot of others: with more of it steel would look burnt. */
const MOST_SOOT = 0.46;
/** Seconds of a cloudburst that wash most of it off, and seconds in which the wind does. */
const WASH_SECONDS = 260;
const WIND_SECONDS = 1800;
/** Dirt that heavy rain throws against the foot of a wall: on paved ground, and how much more on soft one. */
const PAVED_DIRT = 0.07;
const SOFT_DIRT = 0.4;
const MOST_DIRT = 0.55;
/** Seconds of heavy rain until the foot of a wall is covered, and seconds until dry earth has crumbled off again. */
const SPLASH_SECONDS = 75;
const CRUMBLE_SECONDS = 2400;
/** World units: what is lower lies in the dirt anyway. */
const LOW = 40;
/** World units that all of `Figure.mud` covers, and the dirt from which on it has come up over the edge of a yard. */
const MUD_HEIGHT = 46;
const OVER_THE_EDGE = 0.06;
/** Steps of dirt and of all else that nobody sees one by one. In between there is nothing to hand over to the graphics card. */
const DIRT_STEPS = 100;
const FINE_STEPS = 255;
/** Share of the rest per second with which soot and earth settle, so that they do not come from one picture to the next. */
const SETTLING = 1.6;
/** Less than this and the rest of it follows at once. */
const HARDLY = 0.013;
/**
 * What time, rain and the fights near by do to something that stays where it is, whatever it is made of: rust, stains and grey wood
 * where it is wet, soot of what burns next to it, and earth that rain and shells throw up. What is new begins without all that.
 */
export class Aging {
    private wait: number;
    private readonly pace: number;
    /** Of the years, of the rain, of others and of the ground. */
    private dry = 0;
    private wet = 0;
    private soot = 0;
    private dirt = 0;
    private sootShown = 0;
    private dirtShown = 0;
    /** What has happened before it was there. */
    private readonly soakedBefore: number;
    private sootSeen: number;
    private earthSeen: number;
    private rinsedSeen: number;
    private born?: number;
    private seenAt?: number;
    private lastHealth = 100;
    /**
     * @param age Seconds that it has stood there. Undefined if something else counts the years, see `Wear`
     * @param house Object of the match that mud may be thrown at, see `Dirt`
     */
    constructor(private readonly around: Surroundings, private readonly spot: Spot, private readonly age?: number, private readonly house?: object) {
        this.pace = LOOK_SECONDS * (0.7 + 0.6 * hash(spot.rx, spot.ry, 7));
        this.wait = 0;
        this.soakedBefore = around.soaked;
        this.sootSeen = around.sootOn(spot);
        this.earthSeen = around.earthOn(spot);
        this.rinsedSeen = around.rinsed;
    }
    /**
     * Shows it on the model, on top of what has happened to the thing itself.
     * @param health 0..100, repairs clean it
     */
    update(figure: Figure, { time, dt }: Moment, health = 100): void {
        this.wait -= dt;
        if (this.wait <= 0) {
            this.wait = this.pace;
            this.look(time, figure);
        }
        if (health > this.lastHealth) {
            this.soot *= 1 - Math.min(1, (health - this.lastHealth) / 60);
        }
        this.lastHealth = health;
        this.sootShown = settle(this.sootShown, inSteps(this.soot, FINE_STEPS), dt);
        this.dirtShown = settle(this.dirtShown, inSteps(this.dirt, DIRT_STEPS), dt);
        const isCounted = this.age === undefined;
        figure.rust = Math.min(1, (isCounted ? figure.rust : this.dry) + this.wet);
        figure.soot = isCounted ? Math.max(figure.soot, this.sootShown) : this.sootShown;
        // The walls of a building stand on its yard, and that is where the earth comes from.
        const dirt = this.house ? Math.max(this.dirtShown, dirtOf(this.house)) : this.dirtShown;
        figure.mud = dirt + (isCounted && dirt > 0 ? yardOf(figure.model) / MUD_HEIGHT * Math.min(1, dirt / OVER_THE_EDGE) : 0);
    }
    private look(time: number, figure: Figure): void {
        const { around, spot, age } = this, seconds = Math.max(0, time - (this.seenAt ?? time));
        this.seenAt = time;
        if (age !== undefined) {
            this.born ??= time - age;
            this.dry = inSteps(DRY_RUST * (1 - Math.exp(-(time - this.born) / RUST_TIME)), FINE_STEPS);
        }
        this.wet = inSteps(WET_RUST * (1 - Math.exp(-(around.soaked - this.soakedBefore) / WET_SECONDS)), FINE_STEPS);
        const fallen = around.sootOn(spot), washed = around.rinsed - this.rinsedSeen;
        this.rinsedSeen = around.rinsed;
        this.soot = (this.soot + (fallen - this.sootSeen) * (1 - this.soot / MOST_SOOT)) * Math.exp(-washed / WASH_SECONDS - seconds / WIND_SECONDS);
        this.soot = Math.min(MOST_SOOT, this.soot < 0.004 ? 0 : this.soot);
        this.sootSeen = fallen;
        this.getDirty(seconds, figure);
    }
    private getDirty(seconds: number, { built, isAfloat, model: { def: { bounds } } }: Figure): void {
        const { around, spot } = this, thrown = around.earthOn(spot);
        if (built < 1 || isAfloat || bounds[4] < LOW) {
            this.earthSeen = thrown;
            return;
        }
        let { dirt } = this;
        dirt += thrown - this.earthSeen;
        this.earthSeen = thrown;
        const goal = around.splashing > 0.02 ? around.splashing * (PAVED_DIRT + SOFT_DIRT * around.softnessAround(spot)) : 0;
        if (dirt < goal) {
            dirt = Math.min(goal, dirt + seconds * around.splashing * goal / SPLASH_SECONDS);
        }
        else if (dirt > 0) {
            dirt = Math.max(goal, dirt - seconds / CRUMBLE_SECONDS);
        }
        this.dirt = Math.min(MOST_DIRT, dirt);
    }
}
function settle(shown: number, goal: number, dt: number): number {
    const rest = goal - shown;
    return Math.abs(rest) < HARDLY ? goal : shown + rest * (1 - Math.exp(-dt * SETTLING));
}
function inSteps(share: number, steps: number): number {
    return Math.round(share * steps) / steps;
}
