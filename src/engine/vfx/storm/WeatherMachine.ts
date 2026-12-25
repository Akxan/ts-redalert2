import { Vector3 } from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { hash, strokeArc } from "../beams/arcs";
import type { LampSink } from "../core/LampLight";
import type { VfxContext } from "../core/VfxContext";
import { energyHum } from "../energy/energyHum";
import { Discharge } from "../glow/Discharge";
import type { GlowStrokes } from "../glow/GlowStrokes";
import type { CloudDeck } from "./CloudDeck";
const BLUE = 0x8ab6ff;
const PALE = 0xdceaff;
/** A thunder cloud is dark in broad daylight as well. */
const DARK = 0.35;
/** Seconds in which it throws its storm into the sky. */
const THROW = 1.6;
const PULSES = [0, 0.09, 0.2, 0.36] as const;
const tip = new Vector3();
const next = new Vector3();
/** What it is doing, as the match has it. */
export interface WeatherMachineState {
    hasPower: boolean;
    /** 0..1 */
    charge: number;
    isReady: boolean;
}
/** The building that makes storms: arcs between its claws, and a small thunder cloud above them that grows until it is let go. */
export class WeatherMachine {
    /** 0..1, how much of a storm it holds. */
    private level = 0;
    /** Seconds since it was used. */
    private fired = 99;
    private wasThrowing = false;
    private age: number;
    private light = 0;
    private isShown = false;
    private readonly top = new Vector3();
    private readonly bolt = new Discharge();
    private readonly seed: number;
    /** The last time that each claw has let go of an arc. */
    private readonly turns: number[] = [];
    constructor(private readonly ctx: VfxContext) {
        this.seed = ctx.random.range(1, 90);
        this.age = ctx.random.range(0, 20);
    }
    fire(): void {
        this.fired = 0;
        const { x, y, z } = this.top;
        if (this.isShown) {
            this.ctx.signals.energy.emit({ x, y, z, noise: "stormThrow", strength: 1 });
        }
        this.bolt.build(this.ctx.random, { x, y: y - 20, z }, { x: x + this.ctx.random.spread(260), y: y + 2100, z: z + this.ctx.random.spread(260) }, { step: 40, sway: 0.09, forks: 5, twigs: 1 });
    }
    hide(): void {
        this.isShown = false;
    }
    /** @param day Light of the sky, 0..1 */
    draw(strokes: GlowStrokes, deck: CloudDeck | undefined, figure: Figure, { hasPower, charge, isReady }: WeatherMachineState, dt: number, day: number): void {
        const { top, seed, ctx: { quality } } = this, detail = Math.min(1, 0.15 + quality.tier * 0.21);
        this.age += dt;
        this.fired += dt;
        this.isShown = figure.isInView && !!figure.locate("storm", top);
        const isThrowing = this.fired < THROW, wanted = !hasPower || isThrowing ? 0 : isReady ? 1 : 0.08 + 0.6 * charge * charge;
        if (!isThrowing) {
            // What it has thrown into the sky is gone from here.
            this.level = this.wasThrowing ? 0 : this.level + (wanted - this.level) * (1 - Math.exp(-dt * 0.8));
        }
        this.wasThrowing = isThrowing;
        if (!this.isShown) {
            return;
        }
        const { age, fired, level } = this, { x, y, z } = top, beat = Math.floor(age * 15), arms = figure.count("lightning"), blow = Math.max(0, 1 - fired / 0.5), force = Math.max(level, blow);
        this.light = 0.25 * level * (0.7 + 0.3 * hash(beat, seed));
        if (hasPower) {
            energyHum.add("stormBrew", x, y, z, 0.25 + 0.75 * level, 0.9 + 0.15 * level);
        }
        for (let i = 0; i < arms; i++) {
            if (!figure.locate("lightning", tip, i)) {
                continue;
            }
            const turn = Math.floor((beat + i * 7) / 4), chance = hash(turn, i + seed);
            if (!hasPower && force < 0.03) {
                continue;
            }
            strokes.add(tip.x, tip.y, tip.z, tip.x, tip.y, tip.z, 0, 50 + 40 * force, BLUE, 0.16 + 0.5 * force);
            if ((chance < 0.08 + 0.7 * level || blow > 0) && figure.locate("lightning", next, (i + 1 + turn % 2) % arms)) {
                strokeArc(strokes, tip.x, tip.y, tip.z, next.x, next.y, next.z, 26, Math.floor((beat + i) / 2) * 7 + i, BLUE, 0.5 + 0.45 * force, 0.8, 30);
                if (turn !== this.turns[i]) {
                    this.turns[i] = turn;
                    this.ctx.signals.energy.emit({ x: tip.x, y: tip.y, z: tip.z, noise: "arcSnap", strength: 0.3 + 0.5 * force });
                }
                this.light = Math.max(this.light, 0.4 + 0.3 * level);
            }
            // The cloud strikes back into its claws.
            if (chance > 1 - 0.55 * (level - 0.45) * detail && level > 0.45) {
                strokeArc(strokes, tip.x, tip.y, tip.z, x + (hash(turn, i + 3) - 0.5) * 210 * level, y + 80 + 50 * hash(turn, i), z + (hash(turn, i + 5) - 0.5) * 210 * level, 22, beat * 5 + i, PALE, 1, 2.2, 60);
                deck?.glow(x, y + 100, z, 0.8);
                this.light = 1;
            }
        }
        const rise = isThrowing ? fired / THROW : 0, thick = Math.min(1, Math.max(0, (level - 0.22) / 0.55)) * (1 - rise);
        if (deck && (thick > 0.02)) {
            const wide = (150 + 170 * level) * (1 + 1.9 * rise);
            deck.show(x, y + 105 + 1500 * rise * rise, z, wide, 62 + 34 * level + 60 * rise, thick * (3 - 2 * thick) * thick, age * (1 + 0.6 * level), age * 2.5, day * DARK);
            for (let i = 0; i < 2; i++) {
                const turn = Math.floor(beat / 3) + i * 31, at = (hash(turn, 5) - 0.5) * wide, flash = hash(turn, 7) < 0.22 + 0.35 * level ? hash(beat, i) : 0;
                deck.glow(x + at, y + 105 + 1500 * rise * rise, z + (hash(turn, 9) - 0.5) * wide, flash * (0.6 + 0.6 * level) + 1.5 * blow);
            }
        }
        if (isThrowing) {
            const pulse = PULSES.reduce((sum, at, i) => sum + (fired >= at ? (i % 2 ? 0.6 : 1) * Math.exp((at - fired) / 0.06) : 0), 0);
            this.light = Math.max(this.light, 1.8 * pulse);
            if (pulse > 0.02) {
                this.bolt.stroke(strokes, { color: BLUE, core: 6 + 8 * Math.min(1, pulse), power: Math.min(1.5, pulse * 1.4), reach: 380, near: 54, dust: 0.6, grown: Math.min(1, fired / 0.06) }, seed);
                strokes.add(x, y, z, x, y, z, 22 * pulse, 300, PALE, pulse);
            }
        }
    }
    shine(lamps: LampSink): void {
        if (this.isShown && this.light > 0.03) {
            const { top: { x, y, z }, light } = this;
            lamps.add(x, y - 20, z, 520 + 700 * Math.min(1.5, light), light > 1 ? PALE : BLUE, light * 1.1);
        }
    }
}
