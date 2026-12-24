import type { LampSink } from "../core/LampLight";
import type { VfxContext } from "../core/VfxContext";
import { energyHum } from "../energy/energyHum";
import type { GlowStrokes } from "../glow/GlowStrokes";
import type { SurfaceMarks } from "../marks/SurfaceMarks";
import type { CloudDeck } from "./CloudDeck";
import type { Downpour } from "./Downpour";
import type { Goal } from "./highest";
import { SkyStrike } from "./SkyStrike";
import type { StormDust } from "./stormDust";
/** Seconds in which the clouds gather when it breaks loose, and in which they fall apart. */
const GATHERS = 1.5;
const LEAVES = 6.5;
/** Half the height of the deck in world units, and how fast it turns, in radians per second. */
const HALF_HEIGHT = 360;
const TURN = 0.2;
const MOST_STRIKES = 40;
/** Seconds in which it comes into sight when the land below it does. */
const APPEARS = 1;
/** Seconds between two flashes that stay in the clouds. */
const FLICKER = [0.18, 0.75] as const;
interface Flicker {
    x: number;
    y: number;
    z: number;
    left: number;
    seconds: number;
    power: number;
}
/** What a tempest draws with. The parts are missing on weak devices. */
export interface TempestStage {
    readonly deck?: CloudDeck;
    readonly rain?: Downpour;
    readonly strokes: GlowStrokes;
    readonly marks?: SurfaceMarks;
    readonly dust: StormDust;
}
/** One lightning storm of the match: a deck of clouds that turns over its goal, with rain below it and bolts out of it. */
export class Tempest {
    private readonly strikes: SkyStrike[] = [];
    private readonly flickers: Flicker[] = [];
    private pause = 0.3;
    private age = 0;
    private turn: number;
    private isLeaving = false;
    /** 0..1, how much of it one may see. Below 0 = nobody has looked yet. */
    private shown = -1;
    /** 0..1, how much of the clouds is there, and how bright the bolts are right now. */
    strength = 0;
    light = 0;
    /**
     * @param x, y, z Middle of its goal on the ground
     * @param height Of its clouds above that @param radius Of the place in which it strikes
     * @param ticks Of the match until it moves away
     */
    constructor(private readonly ctx: VfxContext, readonly x: number, readonly y: number, readonly z: number, private readonly height: number, private readonly radius: number, private ticks: number) {
        this.turn = ctx.random.range(0, 6);
    }
    get deckRadius(): number {
        return this.radius + 620;
    }
    /** The clouds are gone. What they have burnt stays for a while. */
    get isGone(): boolean {
        return this.isLeaving && this.strength <= 0;
    }
    get isOver(): boolean {
        return this.isGone && !this.strikes.length;
    }
    /** A bolt will come down. @param wait Seconds until then */
    announce(goal: Goal, wait: number, isSeen: boolean): void {
        if (this.strikes.length >= MOST_STRIKES) {
            this.strikes.shift();
        }
        const strike = new SkyStrike(this.ctx, this.sourceOf(goal), goal, wait);
        strike.isSeen = isSeen;
        this.strikes.push(strike);
    }
    strike(goal: Goal, dust: StormDust | undefined, isSeen: boolean): void {
        let strike = this.strikes.find((other) => !other.isStruck && Math.hypot(other.goal.x - goal.x, other.goal.z - goal.z) < 260);
        if (!strike) {
            this.strikes.push(strike = new SkyStrike(this.ctx, this.sourceOf(goal), goal, 0));
        }
        strike.isSeen = isSeen;
        strike.strike(goal, dust);
    }
    /** @param isRevealed One knows some of the land below it */
    look(isRevealed: boolean, dt: number): void {
        const goal = isRevealed ? 1 : 0;
        this.shown = this.shown < 0 ? goal : this.shown + Math.min(dt / APPEARS, Math.max(-dt / APPEARS, goal - this.shown));
    }
    covers(x: number, z: number): boolean {
        return Math.hypot(x - this.x, z - this.z) < this.radius + 700;
    }
    update(dt: number, ticks: number): void {
        const { strikes, flickers, ctx: { random } } = this;
        this.age += dt;
        this.turn += dt * TURN;
        this.ticks -= ticks;
        this.isLeaving ||= this.ticks <= 0 && strikes.every(({ isStruck }) => isStruck);
        this.strength = this.isLeaving ? Math.max(0, this.strength - dt / LEAVES) : Math.min(1, this.strength + dt / GATHERS);
        this.light = 0;
        for (let i = strikes.length - 1; i >= 0; i--) {
            strikes[i].update(dt);
            this.light = Math.max(this.light, strikes[i].light);
            if (strikes[i].isOver) {
                strikes.splice(i, 1);
            }
        }
        for (let i = flickers.length - 1; i >= 0; i--) {
            if ((flickers[i].left -= dt) <= 0) {
                flickers.splice(i, 1);
            }
        }
        this.pause -= dt * (0.25 + this.strength);
        if (this.pause <= 0 && this.strength > 0.15) {
            this.pause = random.range(...FLICKER) * (this.isLeaving ? 3 : 1);
            const angle = random.next() * Math.PI * 2, far = this.deckRadius * 0.8 * Math.sqrt(random.next()), seconds = random.range(0.12, 0.4);
            flickers.push({ x: this.x + Math.cos(angle) * far, y: this.y + this.height + random.spread(HALF_HEIGHT * 0.5), z: this.z + Math.sin(angle) * far, left: seconds, seconds, power: random.range(0.5, 1.3) });
        }
    }
    draw({ deck, rain, strokes, marks, dust }: TempestStage, dt: number, day: number): void {
        const { ctx: { wind, view, quality }, x, y, z, height, radius, age, light } = this, strength = this.strength * Math.max(0, this.shown);
        const isSeen = view.contains(x, y, z, 420), falls = this.isLeaving ? Math.max(0, strength * 1.6 - 0.6) : Math.max(0, strength * 1.5 - 0.5);
        energyHum.add("stormCell", x, y, z, 0.35 * strength + 0.8 * falls);
        if (strength > 0) {
            deck?.show(x, y + height, z, this.deckRadius, HALF_HEIGHT, strength * strength * (3 - 2 * strength), this.turn, age, day);
            for (const strike of this.strikes) {
                const { charge, source, isSeen } = strike;
                if (isSeen && charge > 0.05) {
                    deck?.glow(source.x, source.y, source.z, charge);
                }
            }
            for (const { x: fx, y: fy, z: fz, left, seconds, power } of this.flickers) {
                const t = 1 - left / seconds;
                deck?.glow(fx, fy, fz, power * strength * (0.55 + 0.45 * Math.sin(t * 40)) * Math.sin(t * Math.PI));
            }
            rain?.show(x, y, z, radius + 420, height, age, wind.x * 0.8, wind.z * 0.8, falls, light * 0.3);
            if (isSeen && dt > 0) {
                dust.stir(x, y, z, radius + 500, this.isLeaving ? 0 : 0.35 + 0.65 * (1 - Math.min(1, age / 4)), falls * Math.min(1, quality.tier / 3), dt);
            }
        }
        for (const strike of this.strikes) {
            const { x: gx, floor, z: gz } = strike.goal;
            if (strike.isSeen && view.contains(gx, floor, gz, 260)) {
                strike.draw(strokes, marks);
                strike.smoke(dust, dt);
            }
        }
    }
    shine(lamps: LampSink): void {
        this.strikes.forEach((strike) => strike.isSeen && strike.shine(lamps));
    }
    /** A place in the clouds from which a bolt can come: not straight above, that is never so. */
    private sourceOf({ x, z }: Goal): { x: number; y: number; z: number } {
        const { random } = this.ctx, angle = random.next() * Math.PI * 2, far = random.range(90, 420);
        return { x: x + Math.cos(angle) * far, y: this.y + this.height - HALF_HEIGHT * 0.35, z: z + Math.sin(angle) * far };
    }
}
