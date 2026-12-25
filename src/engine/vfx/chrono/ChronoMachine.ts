import { Vector3 } from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { hash, strokeArc } from "../beams/arcs";
import type { LampSink } from "../core/LampLight";
import { energyHum } from "../energy/energyHum";
import type { GlowStrokes } from "../glow/GlowStrokes";
import type { AirDust } from "./airDust";
import { clamp01, smooth, type ChronoContext } from "./ChronoContext";
import type { Rift } from "./Rifts";
const BLUE = 0x74bcff;
const PALE = 0xdcf0ff;
/** Radius of the globe in the middle of the machine. */
const GLOBE = 95;
/** Seconds in which it lets go of its charge, and in which its arms cool down after that. */
const DISCHARGE = 0.5;
const COOLING = 5;
const tip = new Vector3();
const next = new Vector3();
/** What its machine is doing, as the match has it. */
export interface MachineState {
    hasPower: boolean;
    /** 0..1 */
    charge: number;
    isReady: boolean;
}
/** The building of the chronosphere: the longer it loads, the wilder the arcs between its arms and its globe, until the light bends around it. */
export class ChronoMachine {
    /** 0..1, how much energy one sees. */
    private level = 0;
    /** Seconds since it was used. */
    private fired = 99;
    private age = 0;
    private tremble = 1;
    private readonly heart = new Vector3();
    private readonly seed: number;
    private isShown = false;
    /** The last time that each arm has let go of an arc. */
    private readonly turns: number[] = [];
    readonly lens: Rift;
    constructor(private readonly ctx: ChronoContext, private readonly dust: AirDust) {
        this.seed = ctx.random.range(1, 90);
        this.lens = { x: 0, y: 0, z: 0, radius: 0, bend: 0, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0, seed: this.seed };
    }
    fire(): void {
        this.fired = 0;
        if (this.isShown) {
            const { x, y, z } = this.heart;
            this.ctx.signals.energy.emit({ x, y, z, noise: "machineFire", strength: 1 });
        }
    }
    /** One cannot see it now. */
    hide(): void {
        this.isShown = false;
        this.lens.radius = 0;
    }
    /** Moves on and draws the arcs. Its `lens` is for the one who bends the light. */
    draw(strokes: GlowStrokes, figure: Figure, { hasPower, charge, isReady }: MachineState, dt: number): void {
        const { heart, lens, seed, ctx, dust } = this, detail = Math.min(1, 0.15 + ctx.quality.tier * 0.21);
        this.age += dt;
        this.fired += dt;
        const wanted = !hasPower || this.fired < 1.4 ? 0 : isReady ? 1 : 0.1 + 0.62 * charge * charge;
        this.level += (wanted - this.level) * (1 - Math.exp(-dt * (this.fired < 1.4 ? 9 : 1.1)));
        const { age, fired, level } = this, beat = Math.floor(age * 15), blow = Math.max(0, 1 - fired / DISCHARGE);
        this.tremble = 0.78 + 0.22 * hash(beat, seed);
        this.isShown = figure.isInView && !!figure.locate("flash", heart);
        lens.radius = 0;
        if (!this.isShown) {
            return;
        }
        const { x, y, z } = heart, force = Math.max(level, blow), arms = figure.count("lightning");
        if (hasPower) {
            energyHum.add("chronoHum", x, y, z, 0.3 + 0.7 * level, 0.92 + 0.16 * level);
        }
        strokes.add(x, y, z, x, y, z, 8 * level + 60 * blow, 190 + 210 * force, BLUE, (0.16 + 0.6 * level) * this.tremble + 1.1 * blow, undefined, 0, GLOBE);
        for (let i = 0; i < arms; i++) {
            if (!figure.locate("lightning", tip, i)) {
                continue;
            }
            // Each arm sends out arcs for a few beats, and rests again.
            const turn = Math.floor((beat + i * 5) / 4), isAwake = blow > 0 || hash(turn, i + seed) < (0.1 + 0.85 * level) * (0.5 + 0.5 * detail) && level > 0.04;
            strokes.add(tip.x, tip.y, tip.z, tip.x, tip.y, tip.z, isAwake ? 5 : 0, 54 + 40 * force, BLUE, 0.2 + 0.6 * force * this.tremble);
            if (isAwake && turn !== this.turns[i]) {
                this.turns[i] = turn;
                ctx.signals.energy.emit({ x: tip.x, y: tip.y, z: tip.z, noise: "arcSnap", strength: 0.25 + 0.55 * force });
            }
            if (isAwake) {
                // To the side of the globe that looks at it, now here and now there.
                const dx = tip.x - x + (hash(turn, i + 3) - 0.5) * 240, dy = tip.y - y + (hash(turn, i + 9) - 0.5) * 200, dz = tip.z - z + (hash(turn, i + 5) - 0.5) * 240, far = GLOBE / Math.max(1, Math.hypot(dx, dy, dz));
                strokeArc(strokes, tip.x, tip.y, tip.z, x + dx * far, y + dy * far, z + dz * far, 20 + 16 * force, Math.floor((beat + i) / 2) * 7 + i, BLUE, 0.6 + 0.6 * force, 1.5 + 2.4 * blow, 44 + 40 * blow);
            }
            // From arm to arm, when it can hardly hold it any longer.
            if (level > 0.6 && hash(turn, i + 40 + seed) < (level - 0.6) * detail && figure.locate("lightning", next, (i + 1) % arms)) {
                strokeArc(strokes, tip.x, tip.y, tip.z, next.x, next.y, next.z, 30, Math.floor(beat / 2) * 11 + i, BLUE, 0.75, 1.5, 40);
            }
        }
        if (dt > 0) {
            dust.drink(x, y, z, 270, level * level, dt);
            dust.steam(x, y, z, 260, clamp01(1 - fired / COOLING) ** 2, dt);
        }
        // The air around the globe bends the light. When it is used that runs out into the world as a wave.
        const strained = smooth(0.55, 1, level);
        lens.x = x;
        lens.y = y;
        lens.z = z;
        if (blow > 0) {
            const out = 1 - blow * blow;
            Object.assign(lens, { radius: GLOBE * 1.6 + 760 * out, bend: 0.5 * blow, light: 0.45 * blow * blow, fog: 0, hull: 0.9 * blow, arcs: 0.7 * blow, whirl: 0 });
        }
        else if (level > 0.03) {
            Object.assign(lens, { radius: GLOBE * (1.55 + 0.7 * strained) + 7 * Math.sin(age * 2.3), bend: 0.34 * strained, light: 0.05 * level, fog: 0.12 * strained, hull: 0.5 * strained, arcs: 0.35 * level + 0.35 * strained, whirl: 0.12 * strained * Math.sin(age * 0.9) });
        }
    }
    shine(lamps: LampSink): void {
        if (!this.isShown) {
            return;
        }
        const { heart: { x, y, z }, level, tremble, fired } = this, blow = Math.max(0, 1 - fired / DISCHARGE);
        lamps.add(x, y + 40, z, 460 + 520 * level + 900 * blow, blow > 0 ? PALE : BLUE, (0.12 + 0.75 * level) * tremble + 1.9 * blow);
    }
}
