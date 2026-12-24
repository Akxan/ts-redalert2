import { strokeArcs } from "../beams/arcs";
import type { LampSink } from "../core/LampLight";
import type { VfxContext } from "../core/VfxContext";
import { Surface } from "../core/GroundModel";
import { Discharge } from "../glow/Discharge";
import type { GlowStrokes } from "../glow/GlowStrokes";
import { MarkKind, type SurfaceMarks } from "../marks/SurfaceMarks";
import type { Goal } from "./highest";
import type { StormDust } from "./stormDust";
/** The bolt takes the same way again and again: when, how bright, and seconds until that light is gone. */
const PULSES = [[0, 1, 0.055], [0.085, 0.55, 0.04], [0.17, 0.85, 0.07], [0.33, 0.35, 0.1]] as const;
/** Seconds before the strike in which its forerunner feels its way down. */
const FORERUNNER = 0.34;
/** Seconds that it glows on, falling to pieces, and that the ground glows. */
const EMBERS = 0.75;
const HOT = 3.4;
const HOT_SAND = 7;
/** Seconds that the burnt star stays, and in which the grass takes it back. */
const STAYS = 34;
const FADES = 12;
/** Seconds in which the current runs down what it has hit, and that the tip glows. What is wider than this keeps the ground clean. */
const RUNS_DOWN = 0.55;
const TIP_GLOWS = 2.4;
const WIDE = 170;
/** Seconds that the crack glows which runs down a trunk that has held out. */
const CRACK_GLOWS = 6;
/** World units by which a tip has to move before the bolt takes another way. */
const ASTRAY = 30;
const BLUE = 0x86b4ff;
const VIOLET = 0x9a86ff;
const PALE = 0xd6e6ff;
/** Its light on the land. */
const COLD = 0xa8c6ff;
/** Units around the ground that the trunk of the channel does not hide. */
const NEARER = 40;
/** One bolt of a storm: the cloud glows, a forerunner comes down in steps, the channel flares up a few times and leaves a burnt star. */
export class SkyStrike {
    /** Seconds since it was announced, and since it struck: below 0 before that. */
    private age = 0;
    private after = -1;
    private hasGrown = false;
    private readonly channel = new Discharge();
    /** Down the trunk of a tree. */
    private crack?: Discharge;
    private readonly seed: number;
    private readonly isSand: boolean;
    private readonly isWater: boolean;
    /** One knows the land that it goes into. A bolt that stood above hidden land would tell where it is. */
    isSeen = true;
    /** 0..1 and more, how bright it is right now. */
    light = 0;
    /** @param from In the clouds @param wait Seconds until it strikes, as far as one can tell */
    constructor(private readonly ctx: VfxContext, private readonly from: { x: number; y: number; z: number }, public goal: Goal, private readonly wait: number) {
        const surface = ctx.ground.surfaceAt(goal.x, goal.z, goal.floor);
        this.seed = ctx.random.range(1, 90);
        this.isSand = surface === Surface.Sand;
        this.isWater = surface === Surface.Water;
    }
    /** It goes into open water. */
    private get isWet(): boolean {
        return this.isWater && !this.goal.girth;
    }
    get isStruck(): boolean {
        return this.after >= 0;
    }
    get isOver(): boolean {
        return this.after > (this.isWet ? EMBERS : STAYS + FADES) || this.after < 0 && this.age > this.wait + 2;
    }
    /** The match says when. @param found Where it goes, as far as that still stands */
    strike(found: Goal, dust: StormDust | undefined): void {
        const { goal: before } = this, isKilled = !!before.thing?.isDestroyed, goal = isKilled && !found.girth ? before : found, { x, y, z, floor, girth, isTree } = goal;
        this.goal = goal;
        if (!this.hasGrown || Math.hypot(before.x - x, before.y - y, before.z - z) > ASTRAY) {
            this.grow();
        }
        this.after = 0;
        if (dust) {
            const { ctx: { signals: { energy } }, isWet } = this;
            if (isTree) {
                dust.splinter(goal.footX, y, goal.footZ, floor, girth);
                this.tear(goal);
            }
            else if (girth) {
                dust.shatter(x, y, z, floor);
            }
            else {
                dust.throw(x, y, z, isWet, this.isSand);
            }
            energy.emit({ x, y, z, noise: "skyCrack", strength: 1 });
            if (isWet) {
                energy.emit({ x, y, z, noise: "steamBurst", strength: 1 });
            }
        }
    }
    update(dt: number): void {
        this.age += dt;
        if (this.after >= 0) {
            this.after += dt;
        }
        else if (!this.hasGrown && this.age > this.wait - FORERUNNER) {
            this.grow();
        }
        this.light = 0;
        for (const [at, power, seconds] of PULSES) {
            this.light += this.after >= at ? power * Math.exp((at - this.after) / seconds) : 0;
        }
    }
    draw(strokes: GlowStrokes, marks: SurfaceMarks | undefined): void {
        const { after, age, wait, light, goal: { x, y, z, floor, girth, footX, footZ }, seed } = this;
        if (after < 0) {
            const grown = (age - wait + FORERUNNER) / FORERUNNER;
            if (grown > 0) {
                // It comes down in steps, and every step lights up for a moment. It never gets there before the match says so.
                const step = Math.floor(grown * 11), fresh = 1 - (grown * 11 - step);
                this.channel.stroke(strokes, { color: VIOLET, core: 0, power: 0.32 + 0.5 * fresh, reach: 90, near: 26, grown: Math.min(0.93, (step + 1) / 12), nearer: NEARER });
            }
            return;
        }
        if (light > 0.02) {
            const power = Math.min(1.5, light * 1.35);
            this.channel.stroke(strokes, { color: BLUE, core: 9 + 9 * Math.min(1, light), power, reach: 520, near: 62, dust: 0.7, nearer: NEARER }, seed);
            // Where it meets the ground the air is as bright as the sun.
            strokes.add(x, y + 24, z, x, y + 24, z, 26 * light, 330, PALE, power * 0.9, power * 0.9, 0, 60);
        }
        const rest = after / EMBERS;
        if (rest > 0.1 && rest < 1) {
            this.channel.stroke(strokes, { color: rest < 0.4 ? BLUE : VIOLET, core: 0, power: 0.4 * (1 - rest), reach: 0, near: 30, broken: rest * 0.95, nearer: NEARER }, seed);
        }
        if (girth && after < RUNS_DOWN) {
            // The current takes the way down on the outside and jumps into the ground.
            const t = after / RUNS_DOWN, count = Math.round(Math.min(14, 3 + girth / 26) * Math.min(1, 0.25 + this.ctx.quality.tier * 0.19) * (1 - 0.5 * t));
            strokeArcs(strokes, footX, floor, footZ, y - floor, girth * 1.3, girth * 0.7, Math.max(0, 0.7 - 1.6 * t), Math.max(0.35, 1 - 0.8 * t), count, Math.floor(after * 15), seed, BLUE, 0.95 * (1 - t), 1.8, 46);
        }
        if (this.crack && after < CRACK_GLOWS) {
            const heat = 1 - after / CRACK_GLOWS;
            this.crack.stroke(strokes, { color: heat > 0.72 ? 0xffe2a4 : heat > 0.4 ? 0xff9238 : 0xe04a1c, core: heat > 0.5 ? 5 * heat : 0, power: 0.35 + 0.65 * heat, reach: 0, near: 15, broken: 0.8 * (1 - heat), nearer: girth * 0.6 + 10 }, seed);
        }
        if (girth && after < TIP_GLOWS) {
            const heat = 1 - after / TIP_GLOWS;
            strokes.add(x, y, z, x, y, z, heat > 0.5 ? 6 * heat : 0, 84, heat > 0.6 ? 0xffd890 : 0xff7a30, heat * heat, heat * heat, 0, 34);
        }
        if (marks && !this.isWater && girth < WIDE) {
            const hot = this.isSand ? HOT_SAND : HOT, amount = Math.min(1, after / 0.05) * Math.min(1, Math.max(0, (STAYS + FADES - after) / FADES));
            marks.add(MarkKind.Star, footX, floor, footZ, girth ? 150 : this.isSand ? 175 : 210, amount * (girth ? 0.75 : 1), Math.pow(Math.max(0, 1 - after / hot), 1.4) * (girth ? 0.7 : 1), seed);
        }
    }
    /** A tree that dies of it falls apart in two halves. Another one keeps a crack from the top to the roots. */
    private tear({ thing, x, y, z, floor, girth, footX, footZ }: Goal): void {
        const { ctx: { random, signals } } = this;
        if (thing!.isDestroyed) {
            signals.cleave.emit({ tree: thing!, x: footX, z: footZ });
        }
        else {
            this.crack = new Discharge();
            this.crack.build(random, { x, y, z }, { x: footX + random.spread(girth * 0.3), y: floor + 6, z: footZ + random.spread(girth * 0.3) }, { step: 26, sway: 0.07, forks: 3, lean: -0.6 });
        }
    }
    /** What it has hit smokes as long as it is hot. */
    smoke(dust: StormDust, dt: number): void {
        const { after, goal: { x, y, z, girth }, isWater } = this, heat = 1 - after / (girth ? TIP_GLOWS * 1.6 : this.isSand ? HOT_SAND : HOT * 1.5);
        if (after > 0.12 && heat > 0 && (girth || !isWater)) {
            dust.smoke(x, y, z, heat, dt);
        }
    }
    shine(lamps: LampSink): void {
        const { goal: { x, y, z, floor, girth }, from, light, after } = this;
        if (light > 0.03) {
            const power = Math.min(1.4, light);
            lamps.add(x, y + 170, z, 2300, COLD, 2 * power);
            lamps.add((x + from.x) / 2, y + (from.y - y) * 0.45, (z + from.z) / 2, 3300, BLUE, 0.9 * power);
        }
        const heat = after < 0 || this.isWet ? 0 : 1 - after / (this.isSand ? HOT_SAND : HOT);
        if (heat > 0) {
            lamps.add(x, (girth ? y : floor) + 30, z, 300, 0xff9a40, 0.9 * heat * heat);
        }
    }
    /** Light in the cloud that it comes from. */
    get charge(): number {
        const { after, age, wait, light, seed } = this;
        if (after >= 0) {
            return light * 2.1;
        }
        const ready = Math.min(1, age / Math.max(0.1, wait)), beat = Math.floor(age * 15);
        return ready * ready * (0.25 + 0.85 * Math.abs(Math.sin(beat * 2.7 + seed) * Math.sin(beat * 1.3 + seed * 2)));
    }
    get source(): { x: number; y: number; z: number } {
        return this.from;
    }
    private grow(): void {
        const { ctx: { random, quality }, from, goal: { x, y, z } } = this, detail = Math.min(1, 0.25 + quality.tier * 0.19);
        this.hasGrown = true;
        this.channel.build(random, from, { x, y, z }, { step: 38, sway: 0.13, forks: Math.round(9 * detail), twigs: detail > 0.6 ? 2 : 1, lean: -0.25 });
    }
}
