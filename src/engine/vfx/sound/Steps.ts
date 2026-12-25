import type { Footfall, Underfoot } from "../core/Underfoot";
import { WeatherKind } from "../WeatherInfo";
import { freeze } from "./Frost";
import type { SingleName } from "./levels";
import type { SoundTools } from "./SoundTools";
/** Steps per second of a single soldier. With more of them a crowd is on its way. */
const LONE = 3.5;
/** A crowd as large as this many soldiers sounds like this power of them. If all its steps were heard, they would melt into a hiss. */
const CROWD = 0.4;
/** Seconds the ear takes to notice a crowd, and to forget the nearest soldier. */
const HABIT = 0.6;
const MEMORY = 3;
/** A squad puts its feet down in the same moment on the screen. Nobody walks like that, so it is spread over these seconds. */
const SCATTER = 0.18;
const MOST_AT_ONCE = 3;
/** The farther a soldier is behind the nearest one, the longer the others must have been silent before he is heard. */
const BACKGROUND = 12;
const MOST_WAITING = 32;
/** Pixels outside of the view. */
const REACH = 60;
/** Weights: a paw or a thin leg, and from which on it is a walking machine. */
const PAW = 0.45;
const MACHINE = 3;
/** World units per second from which on a soldier runs. */
const RUN = 420;
/** Ice on the ground that breaks under a boot, and what it does not lie on. */
const GLAZE = 0.25;
const FREE_OF_ICE: ReadonlySet<Underfoot> = new Set<Underfoot>(["water", "snow", "blood"]);
/** No two steps are equally strong. */
const EFFORT = [0.65, 1.15] as const;
const PAWS: Record<Underfoot, SingleName> = {
    earth: "pawSoft", grass: "pawSoft", sand: "pawSoft", gravel: "pawHard", paved: "pawHard", rock: "pawHard", wood: "pawHard", metal: "pawHard",
    mud: "pawMud", blood: "pawMud", puddle: "pawWater", water: "pawWater", snow: "pawSnow", slush: "pawSnow",
};
const BOOTS: Record<Underfoot, SingleName> = {
    earth: "stepEarth", grass: "stepGrass", sand: "stepSand", gravel: "stepGravel", paved: "stepPaved", rock: "stepRock", wood: "stepWood", metal: "stepMetal",
    mud: "stepMud", blood: "stepBlood", puddle: "stepPuddle", water: "stepWater", snow: "stepSnow", slush: "stepSlush",
};
const MACHINES: Record<Underfoot, SingleName> = {
    earth: "mechSoft", grass: "mechSoft", sand: "mechSoft", gravel: "mechHard", paved: "mechHard", rock: "mechHard", wood: "mechHard", metal: "mechHard",
    mud: "mechSoft", blood: "mechHard", puddle: "mechWater", water: "mechWater", snow: "mechSnow", slush: "mechSnow",
};
interface Step extends Footfall {
    nearness: number;
    /** Seconds until it is heard. */
    wait: number;
}
/** Feet on the ground they walk on. */
export class Steps {
    private steps: Step[] = [];
    private count = 0;
    /** Steps per second in the view. */
    private rate = 0;
    /** Steps that may be heard now. */
    private credit = 0;
    /** Of the steps heard lately. */
    private nearest = 0;
    constructor(private tools: SoundTools) { }
    add(step: Footfall): void {
        const { listener, ctx: { random, weather } } = this.tools;
        const nearness = listener.getNearness(step.x, step.y, step.z, REACH);
        if (nearness <= 0) {
            return;
        }
        this.count++;
        if (this.steps.length < MOST_WAITING) {
            const crowd = Math.min(1, Math.max(0, this.rate / LONE - 1));
            this.steps.push({ ...step, on: freeze(step.on, weather.ice), nearness, wait: random.next() * SCATTER * crowd });
        }
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        if (seconds <= 0) {
            return;
        }
        this.rate += (this.count / seconds - this.rate) * (1 - Math.exp(-seconds / HABIT));
        this.count = 0;
        const crowd = this.rate / LONE;
        this.credit = crowd > 1 ? Math.min(MOST_AT_ONCE, this.credit + LONE * Math.pow(crowd, CROWD) * seconds) : MOST_AT_ONCE;
        this.nearest *= Math.exp(-seconds / MEMORY);
        this.steps = this.steps.filter((step) => {
            step.wait -= seconds;
            if (step.wait <= 0) {
                this.choose(step);
            }
            return step.wait > 0;
        });
    }
    private choose(step: Step): void {
        const { nearness, weight } = step;
        this.nearest = Math.max(this.nearest, nearness);
        if (weight >= MACHINE) {
            this.play(step);
        }
        else if (this.credit >= Math.min(MOST_AT_ONCE, 1 + BACKGROUND * (1 - nearness / this.nearest))) {
            this.credit--;
            this.play(step);
        }
    }
    private getBoots(on: Underfoot): SingleName {
        const { kind, ice } = this.tools.ctx.weather;
        return ice > GLAZE && !FREE_OF_ICE.has(on) ? "iceStep" : on === "snow" && kind === WeatherKind.Aurora ? "stepFrost" : BOOTS[on];
    }
    private play(step: Step): void {
        const { voices, ctx: { random } } = this.tools;
        const { on, weight, speed } = step;
        if (weight >= MACHINE) {
            voices.play(MACHINES[on], step, 0.7 + 0.04 * weight, { pitch: 1.1 - 0.013 * weight });
            if (on === "mud") {
                voices.play("squelch", step, 0.8);
            }
        }
        else if (weight < PAW) {
            voices.play(PAWS[on], step, random.range(...EFFORT));
        }
        else {
            const isRunning = speed > RUN;
            // Somebody who crawls weighs less on each knee.
            voices.play(this.getBoots(on), step, Math.min(1, weight) * (isRunning ? 1.15 : 0.9) * random.range(...EFFORT), { pitch: isRunning ? 1.03 : 0.98 });
        }
    }
}
